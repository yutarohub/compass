import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getMockQuestOverview } from "@/lib/mock";

function getSearchParam(url: string, key: string) {
  const v = new URL(url).searchParams.get(key);
  return v ?? null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const pairId = url.searchParams.get("pairId");
  const userId = url.searchParams.get("userId");

  if (!prisma) {
    return NextResponse.json(getMockQuestOverview());
  }

  if (!pairId || !userId) {
    return NextResponse.json({ error: "pairId and userId are required" }, { status: 400 });
  }

  const pair = await prisma.pair.findUnique({
    where: { id: pairId },
    select: { user1Id: true, user2Id: true },
  });

  if (!pair) {
    return NextResponse.json({ error: "Pair not found" }, { status: 404 });
  }

  const partnerUserId =
    pair.user1Id === userId ? pair.user2Id : pair.user2Id === userId ? pair.user1Id : null;

  if (!partnerUserId) {
    return NextResponse.json({ error: "Invalid user for this pair" }, { status: 403 });
  }

  const totalQuestions = await prisma.question.count();
  const ownAnsweredCount = await prisma.answer.count({ where: { pairId, userId } });
  const partnerAnsweredCount = await prisma.answer.count({
    where: { pairId, userId: partnerUserId },
  });
  const isBothCompleted = totalQuestions > 0 && ownAnsweredCount === totalQuestions && partnerAnsweredCount === totalQuestions;

  const ownVetoCount = await prisma.answer.count({ where: { pairId, userId, veto: true } });

  // 質問の表示順（固定順）。chapterNumber -> category -> questionText で安定化する。
  const questions = await prisma.question.findMany({
    orderBy: [{ chapterNumber: "asc" }, { category: "asc" }, { questionText: "asc" }],
    select: {
      id: true,
      chapterNumber: true,
      category: true,
      questionText: true,
      gottmanChip: true,
    },
  });

  // クライアントは 1問ずつ表示するため、まず質問配列とカウンタだけ返す
  return NextResponse.json({
    pairId,
    userId,
    partnerUserId,
    totalQuestions,
    ownAnsweredCount,
    partnerAnsweredCount,
    isBothCompleted,
    ownVetoCount,
    questions,
  });
}

