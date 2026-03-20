import { getMockAgreementText, getMockQuestAnswer } from "@/lib/mockStore";

type Choice = "YES" | "NO" | "NEUTRAL";

export function mockChapterFromIndex(i: number) {
  // i: 0..99
  const sizes = [13, 13, 13, 13, 12, 12, 12, 12]; // sum=100
  let acc = 0;
  for (let chapter = 1; chapter <= 8; chapter++) {
    const size = sizes[chapter - 1];
    if (i >= acc && i < acc + size) return chapter;
    acc += size;
  }
  return 8;
}

export function mockQuestionId(i: number) {
  return `mock-q-${i + 1}`;
}

export function mockChoiceForAnswers(i: number) {
  // mismatch window: 30..39 (1-based 31..40). keep deterministic
  const inMismatch = i >= 30 && i < 40; // 0-based 31..40
  if (inMismatch) {
    return { a: "YES" as Choice, b: "NO" as Choice };
  }

  // mostly neutral to keep the UI calm
  if (i < 80) {
    return { a: "NEUTRAL" as Choice, b: "NEUTRAL" as Choice };
  }

  return { a: "NO" as Choice, b: "NO" as Choice };
}

export function mockVetoForAnswers(i: number) {
  // A veto: 31..33, B veto: 38..39 (max 3 each)
  const vetoA = i >= 30 && i < 33; // 0-based => 31..33
  const vetoB = i >= 37 && i < 39; // => 38..39
  return { vetoA, vetoB };
}

export function getMockJourneySummary() {
  const chapters = Array.from({ length: 8 }).map((_, idx) => {
    const cn = idx + 1;
    const ownAnsweredPct = [100, 85, 100, 72, 96, 100, 82, 100][idx] ?? 100;
    const partnerAnsweredPct = [100, 78, 100, 80, 90, 100, 88, 100][idx] ?? 100;
    return {
      chapterNumber: cn,
      totalQuestions: 13,
      ownAnsweredCount: Math.round((ownAnsweredPct / 100) * 13),
      partnerAnsweredCount: Math.round((partnerAnsweredPct / 100) * 13),
      ownAnsweredPct,
      partnerAnsweredPct,
    };
  });

  const recentMismatches = [30, 34, 38].map((i) => {
    const chapterNumber = mockChapterFromIndex(i);
    return {
      questionId: mockQuestionId(i),
      chapterNumber,
      category: `カテゴリ${chapterNumber}`,
      questionText: `Question ${i + 1}（デモ）`,
      gottmanChip: `Gottman tip for Q${i + 1}（デモ）`,
      vetoAny: i === 30 || i === 38,
    };
  });

  const unansweredQuestions: any[] = [];

  const ourCompass = [
    {
      questionId: mockQuestionId(30),
      chapterNumber: mockChapterFromIndex(30),
      category: `カテゴリ${mockChapterFromIndex(30)}`,
      text: "まず事実を揃えてから、結論を出す",
      updatedAt: new Date().toISOString(),
    },
    {
      questionId: mockQuestionId(55),
      chapterNumber: mockChapterFromIndex(55),
      category: `カテゴリ${mockChapterFromIndex(55)}`,
      text: "ズレたら「新しい発見」を確認する",
      updatedAt: new Date(Date.now() - 1000 * 60 * 10).toISOString(),
    },
  ];

  return {
    pairId: "mock-pair",
    userId: "mock-user-a",
    partnerUserId: "mock-user-b",
    totalQuestions: 100,
    isBothCompleted: true,
    chapters,
    recentMismatches,
    unansweredQuestions,
    ourCompass,
  };
}

export function getMockQuestOverview() {
  const questions = Array.from({ length: 100 }).map((_, i) => {
    const chapterNumber = mockChapterFromIndex(i);
    return {
      id: mockQuestionId(i),
      chapterNumber,
      category: `カテゴリ${chapterNumber}`,
      questionText: `Question ${i + 1}（デモ）`,
      gottmanChip: `Gottman tip for Q${i + 1}（デモ）`,
    };
  });

  return {
    pairId: "mock-pair",
    userId: "mock-user-a",
    partnerUserId: "mock-user-b",
    totalQuestions: 100,
    ownAnsweredCount: 100,
    partnerAnsweredCount: 100,
    isBothCompleted: true,
    ownVetoCount: 3,
    questions,
  };
}

export function getMockQuestQuestion(questionId: string) {
  const i = Number(questionId.replace("mock-q-", "")) - 1;
  const { a, b } = mockChoiceForAnswers(i);
  const { vetoA, vetoB } = mockVetoForAnswers(i);

  // デモは「自分＝A」前提
  const stored = getMockQuestAnswer("mock-pair", "mock-user-a", questionId);

  const ownChoice: Choice = stored?.choice ?? a;
  const ownMemo = stored?.memo ?? `あなたのメモ（Q${i + 1}）`;
  const ownVeto = stored?.veto ?? vetoA;

  const partnerChoice: Choice = b;
  const partnerMemo = `相手のメモ（Q${i + 1}）`;
  const partnerVeto = vetoB;

  return {
    pairId: "mock-pair",
    userId: "mock-user-a",
    question: {
      id: questionId,
      chapterNumber: mockChapterFromIndex(i),
      category: `カテゴリ${mockChapterFromIndex(i)}`,
      questionText: `Question ${i + 1}（デモ）`,
      gottmanChip: `Gottman tip for Q${i + 1}（デモ）`,
    },
    ownAnswer: { choice: ownChoice, memo: ownMemo, veto: ownVeto },
    partnerHasAnswered: true,
    partnerAnswerRevealed: true,
    partnerAnswerMasked: {
      choice: partnerChoice,
      memo: partnerMemo,
      veto: partnerVeto,
    },
    isBothCompleted: true,
  };
}

export function getMockSync() {
  const items = Array.from({ length: 100 }).map((_, i) => {
    const qid = mockQuestionId(i);
    const cn = mockChapterFromIndex(i);
    const { a, b } = mockChoiceForAnswers(i);
    const { vetoA, vetoB } = mockVetoForAnswers(i);
    const isMatch = a === b && !Boolean(vetoA || vetoB);

    const vetoAny = Boolean(vetoA || vetoB);

    return {
      questionId: qid,
      chapterNumber: cn,
      category: `カテゴリ${cn}`,
      questionText: `Question ${i + 1}（デモ）`,
      gottmanChip: `Gottman tip for Q${i + 1}（デモ）`,
      ownAnswer: { choice: a, memo: `あなたのメモ（Q${i + 1}）`, veto: vetoA },
      partnerAnswer: { choice: b, memo: `相手のメモ（Q${i + 1}）`, veto: vetoB },
      vetoAny,
      isMatch: Boolean(a === b),
      agreementText:
        getMockAgreementText("mock-pair", qid) ??
        (i === 30
          ? "まず事実を揃えてから、結論を出す"
          : i === 55
            ? "ズレたら「新しい発見」を確認する"
            : null),
    };
  });

  return {
    pairId: "mock-pair",
    userId: "mock-user-a",
    partnerUserId: "mock-user-b",
    totalQuestions: 100,
    ownAnsweredCount: 100,
    partnerAnsweredCount: 100,
    isBothCompleted: true,
    items,
  };
}

