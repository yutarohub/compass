import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getMockSync } from "@/lib/mock";

type Choice = "YES" | "NO" | "NEUTRAL";

function choiceLabel(choice: Choice) {
  if (choice === "YES") return "Yes";
  if (choice === "NO") return "No";
  return "Neutral";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const pairId = url.searchParams.get("pairId");
  const userId = url.searchParams.get("userId");

  if (!prisma) {
    return NextResponse.json(getMockSync());
  }

  if (!pairId || !userId) {
    return NextResponse.json({ error: "pairId and userId are required" }, { status: 400 });
  }

  const pair = await prisma.pair.findUnique({
    where: { id: pairId },
    select: { user1Id: true, user2Id: true },
  });
  if (!pair) return NextResponse.json({ error: "Pair not found" }, { status: 404 });

  const partnerUserId =
    pair.user1Id === userId ? pair.user2Id : pair.user2Id === userId ? pair.user1Id : null;
  if (!partnerUserId) return NextResponse.json({ error: "Invalid user for this pair" }, { status: 403 });

  const totalQuestions = await prisma.question.count();
  const [ownAnsweredCount, partnerAnsweredCount] = await Promise.all([
    prisma.answer.count({ where: { pairId, userId } }),
    prisma.answer.count({ where: { pairId, userId: partnerUserId } }),
  ]);

  const isBothCompleted =
    totalQuestions > 0 && ownAnsweredCount === totalQuestions && partnerAnsweredCount === totalQuestions;

  if (!isBothCompleted) {
    return NextResponse.json(
      { error: "Both users must complete all questions to view sync details." },
      { status: 409 }
    );
  }

  const agreements = await prisma.agreement.findMany({
    where: { pairId },
    select: { questionId: true, text: true },
  });
  const agreementMap = new Map<string, string | null>(agreements.map((a) => [a.questionId, a.text ?? null]));

  const questions = await prisma.question.findMany({
    orderBy: [{ chapterNumber: "asc" }, { category: "asc" }, { questionText: "asc" }],
    select: {
      id: true,
      chapterNumber: true,
      category: true,
      questionText: true,
      gottmanChip: true,
      answers: {
        where: { pairId, userId: { in: [userId, partnerUserId] } },
        select: { userId: true, choice: true, memo: true, veto: true },
      },
    },
  });

  const items = questions.map((q) => {
    const own = q.answers.find((a) => a.userId === userId) ?? null;
    const partner = q.answers.find((a) => a.userId === partnerUserId) ?? null;

    const ownChoice = (own?.choice ?? null) as Choice | null;
    const partnerChoice = (partner?.choice ?? null) as Choice | null;

    const isMatch = Boolean(ownChoice && partnerChoice && ownChoice === partnerChoice);
    const vetoAny = Boolean(own?.veto || partner?.veto);

    return {
      questionId: q.id,
      chapterNumber: q.chapterNumber,
      category: q.category,
      questionText: q.questionText,
      gottmanChip: q.gottmanChip,
      ownAnswer: own
        ? { choice: ownChoice, memo: own.memo, veto: Boolean(own.veto) }
        : { choice: null as Choice | null, memo: null as string | null, veto: false },
      partnerAnswer: partner
        ? { choice: partnerChoice, memo: partner.memo, veto: Boolean(partner.veto) }
        : { choice: null as Choice | null, memo: null as string | null, veto: false },
      vetoAny,
      isMatch,
      agreementText: agreementMap.get(q.id) ?? null,
    };
  });

  return NextResponse.json({
    pairId,
    userId,
    partnerUserId,
    totalQuestions,
    ownAnsweredCount,
    partnerAnsweredCount,
    isBothCompleted,
    items,
    // 画面用に人間が読める labels も返す
    choiceToLabel: { YES: choiceLabel("YES"), NO: choiceLabel("NO"), NEUTRAL: choiceLabel("NEUTRAL") },
  });
}

