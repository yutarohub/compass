import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getMockQuestQuestion } from "@/lib/mock";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const pairId = url.searchParams.get("pairId");
  const userId = url.searchParams.get("userId");
  const questionId = url.searchParams.get("questionId");

  if (!prisma) {
    if (!questionId) return NextResponse.json({ error: "questionId is required" }, { status: 400 });
    return NextResponse.json(getMockQuestQuestion(questionId));
  }

  if (!pairId || !userId || !questionId) {
    return NextResponse.json(
      { error: "pairId, userId, questionId are required" },
      { status: 400 }
    );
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
    totalQuestions > 0 &&
    ownAnsweredCount === totalQuestions &&
    partnerAnsweredCount === totalQuestions;

  const question = await prisma.question.findUnique({
    where: { id: questionId },
    select: {
      id: true,
      chapterNumber: true,
      category: true,
      questionText: true,
      gottmanChip: true,
    },
  });
  if (!question) return NextResponse.json({ error: "Question not found" }, { status: 404 });

  const ownAnswer = await prisma.answer.findUnique({
    where: { pairId_questionId_userId: { pairId, questionId, userId } },
    select: { choice: true, memo: true, veto: true, updatedAt: true },
  });

  const partnerAnswer = await prisma.answer.findUnique({
    where: { pairId_questionId_userId: { pairId, questionId, userId: partnerUserId } },
    select: { choice: true, memo: true, veto: true },
  });

  return NextResponse.json({
    pairId,
    userId,
    question,
    ownAnswer: ownAnswer
      ? { choice: ownAnswer.choice, memo: ownAnswer.memo, veto: ownAnswer.veto }
      : null,
    partnerHasAnswered: Boolean(partnerAnswer),
    partnerAnswerRevealed: isBothCompleted,
    partnerAnswerMasked: isBothCompleted
      ? partnerAnswer
        ? { choice: partnerAnswer.choice, memo: partnerAnswer.memo, veto: partnerAnswer.veto }
        : null
      : {
          choice: null,
          memo: null,
          veto: null,
        },
    isBothCompleted,
  });
}

