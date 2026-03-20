"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Minus, SkipBack, SkipForward, X } from "lucide-react";

type Choice = "YES" | "NO" | "NEUTRAL";

type OverviewResponse = {
  pairId: string;
  userId: string;
  partnerUserId: string;
  totalQuestions: number;
  ownAnsweredCount: number;
  partnerAnsweredCount: number;
  isBothCompleted: boolean;
  ownVetoCount: number;
  questions: Array<{
    id: string;
    chapterNumber: number;
    category: string;
    questionText: string;
    gottmanChip: string;
  }>;
};

type QuestionResponse = {
  pairId: string;
  userId: string;
  question: {
    id: string;
    chapterNumber: number;
    category: string;
    questionText: string;
    gottmanChip: string;
  };
  ownAnswer: null | { choice: Choice; memo: string | null; veto: boolean };
  partnerHasAnswered: boolean;
  partnerAnswerRevealed: boolean;
  partnerAnswerMasked:
    | null
    | {
        choice: Choice | null;
        memo: string | null;
        veto: boolean | null;
      };
  isBothCompleted: boolean;
};

function choiceToLabel(choice: Choice) {
  if (choice === "YES") return "Yes";
  if (choice === "NO") return "No";
  return "Neutral";
}

export default function QuestClient({
  pairId,
  userId,
  startQuestionId,
}: {
  pairId: string;
  userId: string;
  startQuestionId?: string;
}) {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [questionData, setQuestionData] = useState<QuestionResponse | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  const [choice, setChoice] = useState<Choice | null>(null);
  const [memo, setMemo] = useState("");
  const [veto, setVeto] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentQuestionId = useMemo(() => overview?.questions[currentIndex]?.id ?? null, [overview, currentIndex]);

  async function fetchOverview() {
    if (!pairId || !userId) return;
    const res = await fetch(
      `/api/quest/overview?pairId=${encodeURIComponent(pairId)}&userId=${encodeURIComponent(userId)}`
    );
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(data?.error ?? "Failed to load overview");
    }
    const data = (await res.json()) as OverviewResponse;
    setOverview(data);
    return data;
  }

  async function fetchQuestion(questionId: string) {
    const res = await fetch(
      `/api/quest/question?pairId=${encodeURIComponent(pairId)}&userId=${encodeURIComponent(userId)}&questionId=${encodeURIComponent(questionId)}`
    );
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(data?.error ?? "Failed to load question");
    }
    const data = (await res.json()) as QuestionResponse;
    setQuestionData(data);

    // 編集用のローカル状態を同期
    if (data.ownAnswer) {
      setChoice(data.ownAnswer.choice);
      setMemo(data.ownAnswer.memo ?? "");
      setVeto(data.ownAnswer.veto);
    } else {
      setChoice(null);
      setMemo("");
      setVeto(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function init() {
      setError(null);
      try {
        if (!pairId || !userId) {
          setError(
            "pairId と userId をクエリパラメータで指定してください。例: /quest?pairId=...&userId=..."
          );
          return;
        }

        const data = await fetchOverview();
        if (!cancelled && data) {
          const startId = startQuestionId;
          const nextIndex = startId ? data.questions.findIndex((q) => q.id === startId) : -1;
          const idx = nextIndex >= 0 ? nextIndex : 0;
          setCurrentIndex(idx);
          const targetId = data.questions[idx]?.id;
          if (targetId) await fetchQuestion(targetId);
        }
      } catch (e: any) {
        if (!cancelled) setError(e?.message ?? "Initialization failed");
      }
    }

    init();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairId, userId]);

  // Sync（相手の開示条件：両者100問完了までマスク解除）
  useEffect(() => {
    if (!overview || overview.isBothCompleted) return;

    const id = window.setInterval(async () => {
      try {
        const next = await fetchOverview();
        if (next?.isBothCompleted && currentQuestionId) {
          await fetchQuestion(currentQuestionId);
        }
      } catch {
        // polling failure: no-op (next tick will retry)
      }
    }, 4000);

    return () => window.clearInterval(id);
  }, [overview?.isBothCompleted, currentQuestionId]);

  // 質問遷移時に再取得
  useEffect(() => {
    if (!currentQuestionId) return;
    fetchQuestion(currentQuestionId).catch((e) => setError(e?.message ?? "Failed to load question"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentQuestionId]);

  async function onSave() {
    if (!pairId || !userId || !currentQuestionId) return;
    if (!choice) {
      setError("Yes/No/Neutral のいずれかを選択してください。");
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/quest/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pairId,
          userId,
          questionId: currentQuestionId,
          choice,
          memo,
          veto,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error ?? "Failed to save answer");
      }

      // UI反映（進捗・veto残数・開示条件）
      await fetchOverview();
      if (currentQuestionId) {
        await fetchQuestion(currentQuestionId);
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  const total = overview?.totalQuestions ?? 0;
  const ownPct = total > 0 ? Math.round((100 * (overview?.ownAnsweredCount ?? 0)) / total) : 0;

  const currentPartnerMasked = questionData?.partnerAnswerMasked ?? null;

  const vetoToggleDisabled =
    !veto &&
    Boolean(overview) &&
    (overview?.ownVetoCount ?? 0) >= 3 &&
    !(questionData?.ownAnswer?.veto ?? false);

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Quest</h1>
          <p className="text-sm text-muted-foreground">質問に答え、両者が完了したら相手の回答が開示されます</p>
        </div>
        <div className="text-sm text-muted-foreground">
          {overview ? (
            <>
              あなた {overview.ownAnsweredCount}/{overview.totalQuestions} / 相手 {overview.partnerAnsweredCount}/{overview.totalQuestions}
            </>
          ) : (
            "読み込み中..."
          )}
        </div>
      </div>

      <div className="mb-6">
        <div className="h-2 w-full overflow-hidden rounded bg-muted">
          <div className="h-full rounded bg-primary transition-all" style={{ width: `${ownPct}%` }} />
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted-foreground">
          <span>進捗: {ownPct}%</span>
          <span>{overview?.isBothCompleted ? "開示条件達成" : "開示待ち"}</span>
        </div>
      </div>

      {error ? (
        <div className="mb-4 rounded border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      {!overview || !questionData || !currentQuestionId ? (
        <div className="rounded border bg-card p-6 text-sm text-muted-foreground">Loading...</div>
      ) : (
        <div className="space-y-5">
          <div className="rounded border bg-card p-5">
            <div className="mb-2 text-xs text-muted-foreground">
              Chapter {questionData.question.chapterNumber} / {questionData.question.category}
            </div>
            <div className="mb-3 text-lg font-semibold leading-snug">{questionData.question.questionText}</div>
            <div className="mb-5 rounded bg-muted/50 p-3 text-sm text-muted-foreground">
              <div className="font-medium text-foreground">Gottman tip</div>
              <div>{questionData.question.gottmanChip}</div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                className={`flex items-center justify-center gap-2 rounded border px-3 py-2 text-sm transition ${
                  choice === "YES" ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"
                }`}
                onClick={() => setChoice("YES")}
              >
                <Check className="h-4 w-4" />
                Yes
              </button>
              <button
                type="button"
                className={`flex items-center justify-center gap-2 rounded border px-3 py-2 text-sm transition ${
                  choice === "NO" ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"
                }`}
                onClick={() => setChoice("NO")}
              >
                <X className="h-4 w-4" />
                No
              </button>
              <button
                type="button"
                className={`flex items-center justify-center gap-2 rounded border px-3 py-2 text-sm transition ${
                  choice === "NEUTRAL" ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"
                }`}
                onClick={() => setChoice("NEUTRAL")}
              >
                <Minus className="h-4 w-4" />
                Neutral
              </button>
            </div>

            <div className="mt-4">
              <label className="mb-2 block text-sm font-medium">なぜそう思うか（メモ）</label>
              <textarea
                className="min-h-[100px] w-full resize-y rounded border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                placeholder="例: こういう経験があるから..."
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
              />
            </div>

            <div className="mt-4 flex items-center justify-between">
              <button
                type="button"
                className={`inline-flex items-center gap-2 rounded border px-3 py-2 text-sm transition ${
                  veto ? "border-destructive bg-destructive/10 text-destructive" : "hover:bg-muted"
                } ${vetoToggleDisabled ? "cursor-not-allowed opacity-50" : ""}`}
                onClick={() => {
                  if (vetoToggleDisabled) {
                    setError("Vetoは最大3つまでです。");
                    return;
                  }
                  setVeto((v) => !v);
                }}
                disabled={vetoToggleDisabled && !veto}
              >
                <AlertTriangle className="h-4 w-4" />
                Veto（譲れない）
              </button>
              <div className="text-xs text-muted-foreground">あなたのVeto残数: {Math.max(0, 3 - (overview?.ownVetoCount ?? 0))}</div>
            </div>

            <div className="mt-4 flex items-center justify-end gap-3">
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded border px-3 py-2 text-sm hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                disabled={currentIndex === 0}
              >
                <SkipBack className="h-4 w-4" />
                前へ
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded border px-3 py-2 text-sm hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => setCurrentIndex((i) => Math.min((overview?.questions.length ?? 1) - 1, i + 1))}
                disabled={currentIndex >= (overview?.questions.length ?? 1) - 1}
              >
                次へ
                <SkipForward className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <div className="text-xs text-muted-foreground">{questionData.ownAnswer ? "この質問は保存済み" : "まだ保存していません"}</div>
              <button
                type="button"
                className="inline-flex items-center justify-center gap-2 rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                onClick={onSave}
                disabled={saving}
              >
                {saving ? "保存中..." : "回答を保存"}
              </button>
            </div>
          </div>

          <div className="rounded border bg-card p-5">
            <div className="mb-2 text-sm font-medium">相手の回答（Sync）</div>
            <div className="text-sm text-muted-foreground">
              {overview.isBothCompleted ? (
                <span>両者が100問完了したので開示されます。</span>
              ) : (
                <span>
                  {questionData.partnerHasAnswered ? "相手はこの質問に回答済み" : "相手は未回答です"}。ただし両者100問完了まで非表示です。
                </span>
              )}
            </div>

            <div className="mt-4 space-y-3 rounded bg-muted/30 p-4">
              <div className="text-xs text-muted-foreground">Choice</div>
              <div className="flex items-center gap-2">
                {overview.isBothCompleted && currentPartnerMasked ? (
                  <>
                    {currentPartnerMasked.choice ? (
                      <span className="font-medium">{choiceToLabel(currentPartnerMasked.choice)}</span>
                    ) : (
                      <span className="text-sm text-muted-foreground">（回答なし）</span>
                    )}
                    {currentPartnerMasked.veto ? (
                      <span className="inline-flex items-center gap-1 rounded border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Veto
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">非表示</span>
                )}
              </div>

              <div className="text-xs text-muted-foreground">Memo</div>
              <div className="text-sm">
                {overview.isBothCompleted && currentPartnerMasked ? (
                  currentPartnerMasked.memo ? (
                    <span className="whitespace-pre-wrap">{currentPartnerMasked.memo}</span>
                  ) : (
                    <span className="text-muted-foreground">（メモなし）</span>
                  )
                ) : (
                  <span className="text-muted-foreground">非表示</span>
                )}
              </div>
            </div>
          </div>

          {overview.isBothCompleted ? (
            <div className="rounded border bg-card p-4">
              <div className="mb-3 text-sm font-medium">次のステップ</div>
              <a
                className="inline-flex items-center gap-2 rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
                href={`/quest/sync?pairId=${encodeURIComponent(pairId)}&userId=${encodeURIComponent(userId)}`}
              >
                Sync詳細を開く
              </a>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

