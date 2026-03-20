import SyncClient from "@/app/quest/sync/SyncClient";
import { getDemoContext } from "@/lib/demo";

export const dynamic = "force-dynamic";

export default async function DemoASync() {
  const demo = await getDemoContext("a");
  return <SyncClient pairId={demo.pairId} userId={demo.userId} />;
}

