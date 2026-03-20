import QuestClient from "@/app/quest/QuestClient";
import { getDemoContext } from "@/lib/demo";

export const dynamic = "force-dynamic";

export default async function DemoAQuest() {
  const demo = await getDemoContext("a");
  return <QuestClient pairId={demo.pairId} userId={demo.userId} />;
}

