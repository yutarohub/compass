import { prisma } from "@/lib/prisma";

const DEMO_INVITE_CODE = "DEMO-PAIR-CODE";
const DEMO_USERS = {
  a: "demo1@example.com",
  b: "demo2@example.com",
} as const;

export async function getDemoContext(role: keyof typeof DEMO_USERS) {
  // DB未設定でも UI確認できるように、モックで返す
  if (!prisma) {
    return {
      pairId: "mock-pair",
      userId: role === "a" ? "mock-user-a" : "mock-user-b",
    };
  }

  const userEmail = DEMO_USERS[role];

  const [pair, user] = await Promise.all([
    prisma.pair.findUnique({
      where: { inviteCode: DEMO_INVITE_CODE },
      select: { id: true },
    }),
    prisma.user.findUnique({
      where: { email: userEmail },
      select: { id: true },
    }),
  ]);

  if (!pair || !user) {
    throw new Error(
      "Demo data not found. Run `npm run db:seed` (and ensure DATABASE_URL is set)."
    );
  }

  return { pairId: pair.id, userId: user.id };
}

