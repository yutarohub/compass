import { PrismaClient } from "@prisma/client";

// Next.js (dev) の再起動で PrismaClient を無駄に増やさない
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// UI確認などDB未設定の状態でも Next サーバが落ちないようにする
const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);

export const prisma = hasDatabaseUrl
  ? globalForPrisma.prisma ??
    new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    })
  : null;

if (hasDatabaseUrl && process.env.NODE_ENV !== "production" && prisma) globalForPrisma.prisma = prisma;

