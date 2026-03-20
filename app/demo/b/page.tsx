import JourneyClient from "@/app/journey/JourneyClient";
import { getDemoContext } from "@/lib/demo";

export const dynamic = "force-dynamic";

export default async function DemoB() {
  const demo = await getDemoContext("b");
  return <JourneyClient pairId={demo.pairId} userId={demo.userId} />;
}

