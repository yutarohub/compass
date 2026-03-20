import JourneyClient from "./journey/JourneyClient";
import { getDemoContext } from "@/lib/demo";

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }: any) {
  // Next.js 15: searchParams は Promise として渡されることがある
  const sp = await searchParams;
  const pairId = sp?.pairId ?? "";
  const userId = sp?.userId ?? "";

  // クエリがない場合はデモ表示（最短でUI確認するため）
  if (!pairId || !userId) {
    const demo = await getDemoContext("a");
    return <JourneyClient pairId={demo.pairId} userId={demo.userId} />;
  }

  return <JourneyClient pairId={pairId} userId={userId} />;
}

