import QuestClient from "@/app/quest/QuestClient";
import { getDemoContext } from "@/lib/demo";

export const dynamic = "force-dynamic";

export default async function DemoBQuest() {
  const demo = await getDemoContext("b");
  return <QuestClient pairId={demo.pairId} userId={demo.userId} />;
}

