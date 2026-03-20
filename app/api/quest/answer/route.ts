import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { setMockQuestAnswer } from "@/lib/mockStore";

type Choice = "YES" | "NO" | "NEUTRAL";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as
    | {
        pairId?: string;
        userId?: string;
        questionId?: string;
        choice?: Choice | string;
        memo?: string | null;
        veto?: boolean;
      }
    | null;

  if (
    !body ||
    !body.pairId ||
    !body.userId ||
    !body.questionId ||
    !body.choice ||
    typeof body.veto !== "boolean"
  ) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const pairId = body.pairId;
  const userId = body.userId;
  const questionId = body.questionId;
  const memo = typeof body.memo === "string" && body.memo.trim().length > 0 ? body.memo : null;
  const veto = body.veto;

  const choice = body.choice.toString().toUpperCase() as Choice;
  if (!["YES", "NO", "NEUTRAL"].includes(choice)) {
    return NextResponse.json({ error: "Invalid choice" }, { status: 400 });
  }

  if (!prisma) {
    setMockQuestAnswer({
      pairId: body.pairId,
      userId: body.userId,
      questionId: body.questionId,
      choice,
      memo,
      veto,
    });
    return NextResponse.json({ ok: true });
  }

  const pair = await prisma.pair.findUnique({
    where: { id: pairId },
    select: { user1Id: true, user2Id: true },
  });
  if (!pair) return NextResponse.json({ error: "Pair not found" }, { status: 404 });

  const partnerUserId =
    pair.user1Id === userId ? pair.user2Id : pair.user2Id === userId ? pair.user1Id : null;
  if (!partnerUserId) return NextResponse.json({ error: "Invalid user for this pair" }, { status: 403 });

  // Veto を最大3件に制限（設定時にサーバーで厳格チェック）
  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.answer.findUnique({
        where: { pairId_questionId_userId: { pairId, questionId, userId } },
        select: { veto: true },
      });

      const currentVeto = existing?.veto ?? false;

      if (veto && !currentVeto) {
        const vetoCount = await tx.answer.count({ where: { pairId, userId, veto: true } });
        if (vetoCount >= 3) {
          throw new Error("Veto limit exceeded");
        }
      }

      // upsert: 同一キーの回答を更新
      await tx.answer.upsert({
        where: { pairId_questionId_userId: { pairId, questionId, userId } },
        create: {
          pairId,
          userId,
          questionId,
          choice: choice as any,
          memo,
          veto,
        },
        update: {
          choice: choice as any,
          memo,
          veto,
        },
      });
    });
  } catch (e: any) {
    if (e?.message === "Veto limit exceeded") {
      return NextResponse.json({ error: "Veto can be set to up to 3 questions." }, { status: 409 });
    }
    return NextResponse.json({ error: "Failed to save answer" }, { status: 500 });
  }

  const totalQuestions = await prisma.question.count();
  const [ownAnsweredCount, partnerAnsweredCount, ownVetoCount] = await Promise.all([
    prisma.answer.count({ where: { pairId, userId } }),
    prisma.answer.count({ where: { pairId, userId: partnerUserId } }),
    prisma.answer.count({ where: { pairId, userId, veto: true } }),
  ]);

  const isBothCompleted =
    totalQuestions > 0 &&
    ownAnsweredCount === totalQuestions &&
    partnerAnsweredCount === totalQuestions;

  const question = await prisma.question.findUnique({
    where: { id: questionId },
    select: { id: true, chapterNumber: true, category: true, questionText: true, gottmanChip: true },
  });

  const ownAnswer = await prisma.answer.findUnique({
    where: { pairId_questionId_userId: { pairId, questionId, userId } },
    select: { choice: true, memo: true, veto: true },
  });

  const partnerAnswer = await prisma.answer.findUnique({
    where: { pairId_questionId_userId: { pairId, questionId, userId: partnerUserId } },
    select: { choice: true, memo: true, veto: true },
  });

  return NextResponse.json({
    pairId,
    userId,
    question,
    ownAnswer: ownAnswer ? { choice: ownAnswer.choice, memo: ownAnswer.memo, veto: ownAnswer.veto } : null,
    totalQuestions,
    ownAnsweredCount,
    partnerAnsweredCount,
    ownVetoCount,
    isBothCompleted,
    partnerAnswerMasked: isBothCompleted
      ? partnerAnswer
        ? { choice: partnerAnswer.choice, memo: partnerAnswer.memo, veto: partnerAnswer.veto }
        : null
      : { choice: null, memo: null, veto: null },
  });
}

