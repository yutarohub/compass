import JourneyClient from "@/app/journey/JourneyClient";
import { getDemoContext } from "@/lib/demo";

export const dynamic = "force-dynamic";

export default async function DemoA() {
  const demo = await getDemoContext("a");
  return <JourneyClient pairId={demo.pairId} userId={demo.userId} />;
}

