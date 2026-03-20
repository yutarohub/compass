import SyncClient from "./SyncClient";

export default async function SyncPage({ searchParams }: any) {
  const sp = await searchParams;
  return <SyncClient pairId={sp?.pairId ?? ""} userId={sp?.userId ?? ""} />;
}

