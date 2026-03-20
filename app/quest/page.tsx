import QuestClient from "./QuestClient";

export default async function QuestPage({ searchParams }: any) {
  const sp = await searchParams;
  return (
    <QuestClient
      pairId={sp?.pairId ?? ""}
      userId={sp?.userId ?? ""}
      startQuestionId={sp?.startQuestionId ?? undefined}
    />
  );
}

