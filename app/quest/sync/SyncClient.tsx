"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, CircleX, Save, Sparkles } from "lucide-react";

type Choice = "YES" | "NO" | "NEUTRAL";

type SyncItem = {
  questionId: string;
  chapterNumber: number;
  category: string;
  questionText: string;
  gottmanChip: string;
  ownAnswer: { choice: Choice | null; memo: string | null; veto: boolean };
  partnerAnswer: { choice: Choice | null; memo: string | null; veto: boolean };
  vetoAny: boolean;
  isMatch: boolean;
  agreementText: string | null;
};

export default function SyncClient({ pairId, userId }: { pairId: string; userId: string }) {
  const [items, setItems] = useState<SyncItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [agreementDrafts, setAgreementDrafts] = useState<Record<string, string>>({});
  const [savingById, setSavingById] = useState<Record<string, boolean>>({});

  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const mismatchItems = useMemo(() => {
    return (items ?? []).filter((i) => !i.isMatch);
  }, [items]);

  const vetoItems = useMemo(() => {
    return (items ?? []).filter((i) => i.vetoAny);
  }, [items]);

  const mismatchCount = mismatchItems.length;
  const hasAnyMismatch = mismatchCount > 0;

  const choiceToLabel = useMemo(() => {
    return { YES: "Yes", NO: "No", NEUTRAL: "Neutral" } as const;
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setError(null);
      setLoading(true);
      try {
        if (!pairId || !userId) {
          setError("pairId と userId をクエリパラメータで指定してください。例: /quest?pairId=...&userId=...");
          return;
        }
        const res = await fetch(
          `/api/quest/sync?pairId=${encodeURIComponent(pairId)}&userId=${encodeURIComponent(userId)}`
        );
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          throw new Error(data?.error ?? "Failed to load sync details");
        }
        const data = await res.json();
        if (cancelled) return;
        const nextItems = data.items as SyncItem[];
        setItems(nextItems);

        const drafts: Record<string, string> = {};
        for (const it of nextItems) drafts[it.questionId] = it.agreementText ?? "";
        setAgreementDrafts(drafts);
      } catch (e: any) {
        if (!cancelled) setError(e?.message ?? "Failed to load sync details");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [pairId, userId]);

  async function saveAgreement(questionId: string) {
    if (!pairId || !userId) return;
    if (savingById[questionId]) return;

    const text = (agreementDrafts[questionId] ?? "").trim();

    setSavingById((m) => ({ ...m, [questionId]: true }));
    try {
      const res = await fetch("/api/quest/sync/agreement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pairId, userId, questionId, text }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Failed to save agreement");
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed to save agreement");
      return;
    } finally {
      setSavingById((m) => ({ ...m, [questionId]: false }));
    }
  }

  function scrollToQuestion(questionId: string) {
    const el = cardRefs.current[questionId];
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="rounded border bg-card p-6 text-sm text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="rounded border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>
      </div>
    );
  }

  if (!items) {
    return null;
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Sync詳細</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          二人の回答を比較して、話し合いの次の一歩につなげます。
        </p>
        {hasAnyMismatch ? (
          <div className="mt-4 rounded border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              <span className="font-medium">新しい発見のチャンスです。</span>
            </div>
            <div className="mt-1">ズレている項目（{mismatchCount}件）にはGottman Tipを強調表示します。</div>
          </div>
        ) : (
          <div className="mt-4 rounded border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              <span className="font-medium">一致しています。対話は深掘りモードへ。</span>
            </div>
          </div>
        )}
      </div>

      {(mismatchItems.length > 0 || vetoItems.length > 0) ? (
        <div className="mb-6 rounded border bg-card p-4">
          <div className="mb-2 text-sm font-medium">ゴットマン・ナビゲーション</div>
          <div className="flex flex-wrap gap-2">
            {vetoItems.slice(0, 10).map((it) => (
              <button
                key={`v-${it.questionId}`}
                type="button"
                className="inline-flex items-center gap-2 rounded border border-destructive/30 bg-destructive/10 px-3 py-1 text-xs text-destructive hover:bg-destructive/15"
                onClick={() => scrollToQuestion(it.questionId)}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                最優先（第{it.chapterNumber}章）
              </button>
            ))}
            {mismatchItems.slice(0, 12).map((it) => (
              <button
                key={`m-${it.questionId}`}
                type="button"
                className="inline-flex items-center gap-2 rounded border border-orange-200 bg-orange-50 px-3 py-1 text-xs text-orange-900 hover:bg-orange-100"
                onClick={() => scrollToQuestion(it.questionId)}
              >
                <CircleX className="h-3.5 w-3.5" />
                ズレ（第{it.chapterNumber}章）
              </button>
            ))}
          </div>
          {(mismatchItems.length > 12 || vetoItems.length > 10) ? (
            <div className="mt-2 text-xs text-muted-foreground">表示は一部です（スクロールで残りを確認できます）。</div>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-4">
        {items.map((it, idx) => {
          const cardClass = it.isMatch
            ? "border-blue-200 bg-blue-50"
            : "border-orange-200 bg-orange-50";

          const borderClass = it.isMatch ? "border-blue-300" : "border-orange-300";

          return (
            <div
              key={it.questionId}
              ref={(el) => {
                cardRefs.current[it.questionId] = el;
              }}
              className={`rounded border p-4 ${cardClass}`}
            >
              <div className="mb-2 flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-muted-foreground">
                    No.{idx + 1} / Chapter {it.chapterNumber} - {it.category}
                  </div>
                  <div className="mt-1 text-base font-semibold text-foreground">{it.questionText}</div>
                </div>

                {it.vetoAny ? (
                  <span className="inline-flex items-center gap-2 rounded border border-destructive/30 bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    最優先協議事項
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className={`rounded border ${borderClass} bg-background/60 p-3`}>
                  <div className="text-xs text-muted-foreground">あなた</div>
                  <div className="mt-1 flex items-center gap-2 text-sm font-medium">
                    {it.ownAnswer.choice ? choiceToLabel[it.ownAnswer.choice] : "未回答"}
                    {it.ownAnswer.veto ? (
                      <span className="inline-flex items-center gap-1 rounded border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-[11px] text-destructive">
                        <AlertTriangle className="h-3 w-3" />
                        Veto
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className={`rounded border ${borderClass} bg-background/60 p-3`}>
                  <div className="text-xs text-muted-foreground">相手</div>
                  <div className="mt-1 flex items-center gap-2 text-sm font-medium">
                    {it.partnerAnswer.choice ? choiceToLabel[it.partnerAnswer.choice] : "未回答"}
                    {it.partnerAnswer.veto ? (
                      <span className="inline-flex items-center gap-1 rounded border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-[11px] text-destructive">
                        <AlertTriangle className="h-3 w-3" />
                        Veto
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              {!it.isMatch ? (
                <div className="mt-3 rounded border border-orange-300 bg-orange-50 p-3">
                  <div className="text-xs font-medium text-orange-900">ズレのポイント（Gottman Tip）</div>
                  <div className="mt-1 text-sm text-orange-900">{it.gottmanChip}</div>
                </div>
              ) : null}

              <div className="mt-3">
                <label className="mb-2 block text-sm font-medium">二人の合意事項</label>
                <textarea
                  className="min-h-[90px] w-full resize-y rounded border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                  placeholder="例: 次回はまず原因を確認してから決めよう。"
                  value={agreementDrafts[it.questionId] ?? ""}
                  onChange={(e) =>
                    setAgreementDrafts((m) => ({
                      ...m,
                      [it.questionId]: e.target.value,
                    }))
                  }
                />
                <div className="mt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={Boolean(savingById[it.questionId])}
                    onClick={() => saveAgreement(it.questionId)}
                  >
                    <Save className="h-4 w-4" />
                    {savingById[it.questionId] ? "保存中..." : "保存"}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

