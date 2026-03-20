import { AnswerChoice, PrismaClient } from "@prisma/client";
import fs from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();

async function main() {
  const jsonPath = path.join(process.cwd(), "prisma", "seed", "questions.json");
  const raw = await fs.readFile(jsonPath, "utf-8");
  const questions: Array<{
    chapterNumber: number;
    category: string;
    questionText: string;
    gottmanChip: string;
  }> = JSON.parse(raw);

  // 開発・雛形投入用途。既存の質問を置き換える（質問は100件固定想定）
  // Agreement/Answer が参照している前提なので先に削除してから Question を消します。
  await prisma.answer.deleteMany();
  await prisma.agreement.deleteMany();
  await prisma.question.deleteMany();

  if (questions.length === 0) return;

  await prisma.question.createMany({
    data: questions.map((q) => ({
      chapterNumber: q.chapterNumber,
      category: q.category,
      questionText: q.questionText,
      gottmanChip: q.gottmanChip,
    })),
  });

  // UI検証用の最低データ（User x2 + Pair x1 + Our Compass 1件）を自動作成
  // ※本番では使わない運用想定
  const user1 = await prisma.user.upsert({
    where: { email: "demo1@example.com" },
    update: { displayName: "Demo A" },
    create: { email: "demo1@example.com", displayName: "Demo A" },
  });
  const user2 = await prisma.user.upsert({
    where: { email: "demo2@example.com" },
    update: { displayName: "Demo B" },
    create: { email: "demo2@example.com", displayName: "Demo B" },
  });

  const pair = await prisma.pair.upsert({
    where: { inviteCode: "DEMO-PAIR-CODE" },
    update: { user1Id: user1.id, user2Id: user2.id },
    create: { inviteCode: "DEMO-PAIR-CODE", user1Id: user1.id, user2Id: user2.id },
  });

  const firstQuestion = await prisma.question.findFirst({
    where: { chapterNumber: 1 },
    orderBy: { questionText: "asc" },
    select: { id: true },
  });

  if (firstQuestion) {
    await prisma.agreement.upsert({
      where: { pairId_questionId: { pairId: pair.id, questionId: firstQuestion.id } },
      update: { text: "まずは事実を揃えてから話す（Our Compass）" },
      create: { pairId: pair.id, questionId: firstQuestion.id, text: "まずは事実を揃えてから話す（Our Compass）" },
    });
  }

  // Sync画面の検証も最短にする（両者100問完了 + 一部ズレ + veto）
  const syncDemo = process.env.SEED_SYNC_DEMO === "1";
  if (syncDemo) {
    const orderedQuestions = await prisma.question.findMany({
      orderBy: [{ chapterNumber: "asc" }, { category: "asc" }, { questionText: "asc" }],
      select: { id: true },
    });

    const total = orderedQuestions.length;

    // mismatch range: 30..39（10問）
    const mismatchStart = 30;
    const mismatchEndExclusive = 40;

    for (let i = 0; i < total; i++) {
      const qid = orderedQuestions[i]?.id;
      if (!qid) continue;

      const inMismatchRange = i >= mismatchStart && i < mismatchEndExclusive;

      let user1Choice: AnswerChoice;
      let user2Choice: AnswerChoice;

      if (inMismatchRange) {
        user1Choice = AnswerChoice.YES;
        user2Choice = AnswerChoice.NO;
      } else if (i < 80) {
        user1Choice = AnswerChoice.NEUTRAL;
        user2Choice = AnswerChoice.NEUTRAL;
      } else {
        user1Choice = AnswerChoice.NO;
        user2Choice = AnswerChoice.NO;
      }

      // veto はユーザーごとに最大3件相当になるよう付与
      const user1Veto =
        inMismatchRange && i >= mismatchStart && i < mismatchStart + 3; // 3件
      const user2Veto = inMismatchRange && (i === mismatchEndExclusive - 2 || i === mismatchEndExclusive - 1); // 2件

      await prisma.answer.upsert({
        where: { pairId_questionId_userId: { pairId: pair.id, questionId: qid, userId: user1.id } },
        create: {
          pairId: pair.id,
          questionId: qid,
          userId: user1.id,
          choice: user1Choice,
          memo: `あなたの視点（${i + 1}/${total}）`,
          veto: Boolean(user1Veto),
        },
        update: {
          choice: user1Choice,
          memo: `あなたの視点（${i + 1}/${total}）`,
          veto: Boolean(user1Veto),
        },
      });

      await prisma.answer.upsert({
        where: { pairId_questionId_userId: { pairId: pair.id, questionId: qid, userId: user2.id } },
        create: {
          pairId: pair.id,
          questionId: qid,
          userId: user2.id,
          choice: user2Choice,
          memo: `相手の視点（${i + 1}/${total}）`,
          veto: Boolean(user2Veto),
        },
        update: {
          choice: user2Choice,
          memo: `相手の視点（${i + 1}/${total}）`,
          veto: Boolean(user2Veto),
        },
      });
    }
  }

  console.log("[seed-demo] pairId:", pair.id);
  console.log("[seed-demo] userId (A):", user1.id);
  console.log("[seed-demo] userId (B):", user2.id);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

