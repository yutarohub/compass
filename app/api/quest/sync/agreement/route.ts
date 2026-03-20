import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { setMockAgreementText } from "@/lib/mockStore";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | { pairId?: string; userId?: string; questionId?: string; text?: string | null }
    | null;

  if (!body?.pairId || !body?.userId || !body?.questionId) {
    return NextResponse.json({ error: "pairId, userId, questionId are required" }, { status: 400 });
  }

  const pairId = body.pairId;
  const userId = body.userId;
  const questionId = body.questionId;
  const text = typeof body.text === "string" ? body.text.trim() : null;
  const agreementText = text && text.length > 0 ? text : null;

  if (!prisma) {
    setMockAgreementText(pairId, questionId, agreementText);
    return NextResponse.json({ ok: true });
  }

  const pair = await prisma.pair.findUnique({
    where: { id: pairId },
    select: { user1Id: true, user2Id: true },
  });
  if (!pair) return NextResponse.json({ error: "Pair not found" }, { status: 404 });

  const isMember = pair.user1Id === userId || pair.user2Id === userId;
  if (!isMember) return NextResponse.json({ error: "Invalid user for this pair" }, { status: 403 });

  try {
    await prisma.agreement.upsert({
      where: { pairId_questionId: { pairId, questionId } },
      create: { pairId, questionId, text: agreementText },
      update: { text: agreementText },
    });
  } catch {
    return NextResponse.json({ error: "Failed to save agreement" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

