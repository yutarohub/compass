import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getMockJourneySummary } from "@/lib/mock";

type ChapterProgress = {
  chapterNumber: number;
  totalQuestions: number;
  ownAnsweredCount: number;
  partnerAnsweredCount: number;
};

type JourneyQuestionPreview = {
  questionId: string;
  chapterNumber: number;
  category: string;
  questionText: string;
  gottmanChip: string;
  vetoAny: boolean;
};

type AgreementPreview = {
  questionId: string;
  chapterNumber: number | null;
  category: string | null;
  text: string;
  updatedAt: string;
};

function uniqSorted(nums: number[]) {
  return Array.from(new Set(nums)).sort((a, b) => a - b);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const pairId = url.searchParams.get("pairId");
  const userId = url.searchParams.get("userId");

  if (!prisma) {
    return NextResponse.json(getMockJourneySummary());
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

  // 今回は要件の「8章」に合わせて 1..8 を集計対象にする
  const chapterNumbers = [1, 2, 3, 4, 5, 6, 7, 8];

  const questions = await prisma.question.findMany({
    where: { chapterNumber: { in: chapterNumbers } },
    select: { id: true, chapterNumber: true, category: true, questionText: true, gottmanChip: true },
  });

  const totalQuestionsAll = await prisma.question.count();
  const [ownAnsweredAll, partnerAnsweredAll] = await Promise.all([
    prisma.answer.count({ where: { pairId, userId } }),
    prisma.answer.count({ where: { pairId, userId: partnerUserId } }),
  ]);

  const isBothCompleted = totalQuestionsAll > 0 && ownAnsweredAll === totalQuestionsAll && partnerAnsweredAll === totalQuestionsAll;

  const totalQuestions = questions.length;
  const questionById = new Map<string, (typeof questions)[number]>();
  for (const q of questions) questionById.set(q.id, q);

  const questionIds = questions.map((q) => q.id);

  const [ownAnswers, partnerAnswers] = await Promise.all([
    questionIds.length === 0
      ? Promise.resolve([])
      : prisma.answer.findMany({
          where: { pairId, userId, questionId: { in: questionIds } },
          select: { questionId: true, choice: true, memo: true, veto: true, updatedAt: true },
        }),
    questionIds.length === 0
      ? Promise.resolve([])
      : prisma.answer.findMany({
          where: { pairId, userId: partnerUserId, questionId: { in: questionIds } },
          select: { questionId: true, choice: true, memo: true, veto: true, updatedAt: true },
        }),
  ]);

  const ownAnswerByQ = new Map<string, (typeof ownAnswers)[number]>();
  for (const a of ownAnswers) ownAnswerByQ.set(a.questionId, a);
  const partnerAnswerByQ = new Map<string, (typeof partnerAnswers)[number]>();
  for (const a of partnerAnswers) partnerAnswerByQ.set(a.questionId, a);

  // 章ごとの進捗
  const chapters: ChapterProgress[] = uniqSorted(chapterNumbers).map((cn) => {
    const chapterQuestions = questions.filter((q) => q.chapterNumber === cn);
    const chapterQuestionIds = chapterQuestions.map((q) => q.id);
    const ownAnsweredCount = chapterQuestionIds.filter((qid) => ownAnswerByQ.has(qid)).length;
    const partnerAnsweredCount = chapterQuestionIds.filter((qid) => partnerAnswerByQ.has(qid)).length;
    return {
      chapterNumber: cn,
      totalQuestions: chapterQuestions.length,
      ownAnsweredCount,
      partnerAnsweredCount,
    };
  });

  // 最近のズレ（両者回答済み、Choice または veto が異なる）
  const mismatchCandidates: JourneyQuestionPreview[] = [];

  for (const q of questions) {
    const own = ownAnswerByQ.get(q.id);
    const partner = partnerAnswerByQ.get(q.id);
    if (!own || !partner) continue;

    const choiceMismatch = own.choice !== partner.choice;
    const vetoMismatch = Boolean(own.veto) !== Boolean(partner.veto);
    if (!choiceMismatch && !vetoMismatch) continue;

    mismatchCandidates.push({
      questionId: q.id,
      chapterNumber: q.chapterNumber,
      category: q.category,
      questionText: q.questionText,
      gottmanChip: q.gottmanChip,
      vetoAny: Boolean(own.veto || partner.veto),
    });
  }

  // 並び順: 両者の updatedAt が新しいもの順
  mismatchCandidates.sort((a, b) => {
    const ownA = ownAnswerByQ.get(a.questionId);
    const partnerA = partnerAnswerByQ.get(a.questionId);
    const ownB = ownAnswerByQ.get(b.questionId);
    const partnerB = partnerAnswerByQ.get(b.questionId);

    const latestA = Math.max(new Date(ownA?.updatedAt ?? 0).getTime(), new Date(partnerA?.updatedAt ?? 0).getTime());
    const latestB = Math.max(new Date(ownB?.updatedAt ?? 0).getTime(), new Date(partnerB?.updatedAt ?? 0).getTime());
    return latestB - latestA;
  });

  const recentMismatches = mismatchCandidates.slice(0, 5);

  // 未回答質問（自分が未回答のもの）
  const unansweredQuestions = questions
    .filter((q) => !ownAnswerByQ.has(q.id))
    .sort((a, b) => a.chapterNumber - b.chapterNumber || a.category.localeCompare(b.category) || a.questionText.localeCompare(b.questionText))
    .slice(0, 5)
    .map((q) => ({
      questionId: q.id,
      chapterNumber: q.chapterNumber,
      category: q.category,
      questionText: q.questionText,
      gottmanChip: q.gottmanChip,
      vetoAny: false,
    }));

  // Our Compass（合意済みルール）
  const agreements = await prisma.agreement.findMany({
    where: {
      pairId,
      text: { not: null },
    },
    select: { questionId: true, text: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
    take: 10,
  });

  const ourCompass: AgreementPreview[] = agreements
    .map((ag) => {
      const q = questionById.get(ag.questionId);
      return {
        questionId: ag.questionId,
        chapterNumber: q ? q.chapterNumber : null,
        category: q ? q.category : null,
        text: ag.text ?? "",
        updatedAt: ag.updatedAt.toISOString(),
      };
    })
    .filter((x) => x.text.trim().length > 0);

  // chapterNumbers に存在しない質問が混ざる可能性があるため、念のため 1..8 のみ返す
  return NextResponse.json({
    pairId,
    userId,
    partnerUserId,
    totalQuestions,
    isBothCompleted,
    chapters: chapters.map((c) => ({
      ...c,
      // 可視化用に null を避ける
      ownAnsweredPct: c.totalQuestions > 0 ? Math.round((100 * c.ownAnsweredCount) / c.totalQuestions) : 0,
      partnerAnsweredPct: c.totalQuestions > 0 ? Math.round((100 * c.partnerAnsweredCount) / c.totalQuestions) : 0,
    })),
    recentMismatches,
    unansweredQuestions,
    ourCompass,
  });
}

