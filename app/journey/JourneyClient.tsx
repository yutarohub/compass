"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarCheck2, Sparkles } from "lucide-react";

type ChapterSummary = {
  chapterNumber: number;
  totalQuestions: number;
  ownAnsweredCount: number;
  partnerAnsweredCount: number;
  ownAnsweredPct: number;
  partnerAnsweredPct: number;
};

type RecentMismatch = {
  questionId: string;
  chapterNumber: number;
  category: string;
  questionText: string;
  gottmanChip: string;
  vetoAny: boolean;
};

type UnansweredQuestion = {
  questionId: string;
  chapterNumber: number;
  category: string;
  questionText: string;
  gottmanChip: string;
  vetoAny: boolean;
};

type OurCompassRule = {
  questionId: string;
  chapterNumber: number | null;
  category: string | null;
  text: string;
  updatedAt: string;
};

type SummaryResponse = {
  pairId: string;
  userId: string;
  partnerUserId: string;
  totalQuestions: number;
  isBothCompleted: boolean;
  chapters: ChapterSummary[];
  recentMismatches: RecentMismatch[];
  unansweredQuestions: UnansweredQuestion[];
  ourCompass: OurCompassRule[];
};

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function ProgressRing({
  value,
  label,
}: {
  value: number;
  label: string;
}) {
  const pct = clamp(Math.round(value), 0, 100);
  const size = 64;
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct / 100);

  return (
    <div className="flex items-center justify-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke="hsl(var(--border))"
            strokeWidth={stroke}
            fill="none"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke="hsl(var(--primary))"
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <div className="text-sm font-semibold">{pct}%</div>
          <div className="text-[10px] text-muted-foreground">{label}</div>
        </div>
      </div>
    </div>
  );
}

function formatChapterLabel(chapterNumber: number) {
  return `第${chapterNumber}章`;
}

export default function JourneyClient({ pairId, userId }: { pairId: string; userId: string }) {
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dialogRule, setDialogRule] = useState<OurCompassRule | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        if (!pairId || !userId) {
          setLoading(false);
          setSummary(null);
          return;
        }
        const res = await fetch(`/api/journey/summary?pairId=${encodeURIComponent(pairId)}&userId=${encodeURIComponent(userId)}`);
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          throw new Error(data?.error ?? "Failed to load journey summary");
        }
        const data = (await res.json()) as SummaryResponse;
        if (!cancelled) setSummary(data);
      } catch (e: any) {
        if (!cancelled) setError(e?.message ?? "Failed to load journey summary");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [pairId, userId]);

  const chapters = summary?.chapters ?? [];
  const recentMismatches = summary?.recentMismatches ?? [];
  const unansweredQuestions = summary?.unansweredQuestions ?? [];
  const ourCompass = summary?.ourCompass ?? [];
  const isBothCompleted = summary?.isBothCompleted ?? false;

  const hasQuickCards = recentMismatches.length > 0 || unansweredQuestions.length > 0;

  const headerPairLabel = useMemo(() => {
    if (!pairId || !userId) return null;
    return "パートナーと一緒に進捗を同期しています";
  }, [pairId, userId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="rounded border bg-card p-6 text-sm text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="rounded border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Journey</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            二人の対話が、自然に前へ進む設計です。
          </p>
          {headerPairLabel ? <div className="mt-2 text-xs text-muted-foreground">{headerPairLabel}</div> : null}
        </div>
        <div className="rounded border bg-card px-4 py-3 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <span>今日のおすすめ</span>
          </div>
          <div className="mt-1">
            {unansweredQuestions.length > 0
              ? `${unansweredQuestions.length}問の未回答があります`
              : "全体はかなり良いペースです"}
          </div>
        </div>
      </div>

      {!summary ? (
        <div className="rounded border bg-card p-6">
          <div className="text-sm text-muted-foreground">
            `pairId` と `userId` をクエリで渡してください。
          </div>
          <div className="mt-2 text-xs text-muted-foreground">
            例: `/ ?pairId=...&userId=...`（この環境では認証未実装のため）
          </div>
        </div>
      ) : (
        <>
          {/* Chapter map */}
          <div className="mb-6 rounded border bg-card p-4 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium">8章の進捗マップ</div>
                <div className="mt-1 text-xs text-muted-foreground">ベージュ背景×くすみブルーで、見やすく。</div>
              </div>
              <div className="text-xs text-muted-foreground">
                全体: {summary.totalQuestions}問（1〜8章）
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
              {Array.from({ length: 8 }).map((_, idx) => {
                const cn = idx + 1;
                const ch = chapters.find((c) => c.chapterNumber === cn);
                const ownPct = ch?.ownAnsweredPct ?? 0;
                const partnerPct = ch?.partnerAnsweredPct ?? 0;

                return (
                  <div
                    key={cn}
                    className="rounded border bg-background/40 p-2.5"
                  >
                    <div className="mb-1 text-center text-xs font-medium text-muted-foreground">
                      {formatChapterLabel(cn)}
                    </div>
                    <div className="scale-95">
                      <ProgressRing value={ownPct} label="あなた" />
                    </div>
                    <div className="mt-2 text-center text-[10px] text-muted-foreground">
                      相手: {partnerPct}%
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick access */}
          {hasQuickCards ? (
            <div className="mb-6 grid gap-4 lg:grid-cols-2">
              <div className="rounded border bg-card p-4 sm:p-6">
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-sm font-medium">最近のズレ</div>
                  {recentMismatches.length > 0 ? (
                    <div className="text-xs text-muted-foreground">{recentMismatches.length}件</div>
                  ) : null}
                </div>
                <div className="space-y-3">
                  {recentMismatches.length === 0 ? (
                    <div className="text-sm text-muted-foreground">ズレはまだ少なめです。</div>
                  ) : (
                    recentMismatches.slice(0, 4).map((m) => (
                      <div key={m.questionId} className="rounded border bg-background/60 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-medium text-muted-foreground">
                              {formatChapterLabel(m.chapterNumber)} / {m.category}
                            </div>
                            <div className="mt-1 text-sm font-medium">
                              {m.questionText.length > 60 ? `${m.questionText.slice(0, 60)}...` : m.questionText}
                            </div>
                          </div>
                          {m.vetoAny ? (
                            <span className="inline-flex items-center gap-1 rounded border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-[11px] text-destructive">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              優先
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-3 flex justify-end">
                          {isBothCompleted ? (
                            <Link
                              className="inline-flex items-center rounded border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
                              href={`/quest/sync?pairId=${encodeURIComponent(pairId)}&userId=${encodeURIComponent(userId)}`}
                            >
                              Sync詳細へ
                            </Link>
                          ) : (
                            <Link
                              className="inline-flex items-center rounded bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:opacity-90"
                              href={
                                unansweredQuestions[0]
                                  ? `/quest?pairId=${encodeURIComponent(pairId)}&userId=${encodeURIComponent(userId)}&startQuestionId=${encodeURIComponent(unansweredQuestions[0].questionId)}`
                                  : `/quest?pairId=${encodeURIComponent(pairId)}&userId=${encodeURIComponent(userId)}`
                              }
                            >
                              未回答を埋める
                            </Link>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded border bg-card p-4 sm:p-6">
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-sm font-medium">未回答の質問</div>
                  {unansweredQuestions.length > 0 ? (
                    <div className="text-xs text-muted-foreground">{unansweredQuestions.length}件</div>
                  ) : null}
                </div>
                <div className="space-y-3">
                  {unansweredQuestions.length === 0 ? (
                    <div className="text-sm text-muted-foreground">今は未回答がありません。</div>
                  ) : (
                    unansweredQuestions.slice(0, 4).map((q) => (
                      <div key={q.questionId} className="rounded border bg-background/60 p-3">
                        <div className="text-xs font-medium text-muted-foreground">
                          {formatChapterLabel(q.chapterNumber)} / {q.category}
                        </div>
                        <div className="mt-1 text-sm font-medium">
                          {q.questionText.length > 60 ? `${q.questionText.slice(0, 60)}...` : q.questionText}
                        </div>
                        <div className="mt-3 flex justify-end">
                          <Link
                            className="inline-flex items-center rounded bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:opacity-90"
                            href={`/quest?pairId=${encodeURIComponent(pairId)}&userId=${encodeURIComponent(userId)}&startQuestionId=${encodeURIComponent(q.questionId)}`}
                          >
                            回答を始める
                          </Link>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {/* Our Compass */}
          <div className="rounded border bg-card p-4 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium">Our Compass（合意済みのルール）</div>
                <div className="mt-1 text-xs text-muted-foreground">二人で決めた「約束」を、いつでも見返せます。</div>
              </div>
              <div className="text-xs text-muted-foreground">{ourCompass.length}件</div>
            </div>

            {ourCompass.length === 0 ? (
              <div className="rounded border bg-background/60 p-4 text-sm text-muted-foreground">
                まだ合意事項がありません。Sync詳細で「二人の合意事項」を入力してみてください。
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {ourCompass.slice(0, 6).map((rule) => (
                  <button
                    key={`${rule.questionId}:${rule.updatedAt}`}
                    type="button"
                    className="text-left rounded border bg-background/60 p-4 hover:bg-muted"
                    onClick={() => setDialogRule(rule)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="text-xs text-muted-foreground">
                        {rule.chapterNumber ? formatChapterLabel(rule.chapterNumber) : "章未設定"}
                        {rule.category ? ` / ${rule.category}` : ""}
                      </div>
                      <CalendarCheck2 className="h-4 w-4 text-primary" />
                    </div>
                    <div className="mt-2 text-sm font-medium">
                      {rule.text.length > 120 ? `${rule.text.slice(0, 120)}...` : rule.text}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Dialog */}
      {dialogRule ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setDialogRule(null)}
          />
          <div className="relative w-full max-w-xl rounded border bg-card p-4 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-medium">Our Compass</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {dialogRule.chapterNumber ? formatChapterLabel(dialogRule.chapterNumber) : "章未設定"}
                  {dialogRule.category ? ` / ${dialogRule.category}` : ""}
                </div>
              </div>
              <button
                type="button"
                className="rounded border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
                onClick={() => setDialogRule(null)}
              >
                閉じる
              </button>
            </div>
            <div className="mt-4 whitespace-pre-wrap text-sm">{dialogRule.text}</div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                className="rounded bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:opacity-90"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(dialogRule.text);
                  } catch {
                    // ignore
                  }
                }}
              >
                コピー
              </button>
              <button type="button" className="rounded border bg-background px-3 py-2 text-xs font-medium hover:bg-muted" onClick={() => setDialogRule(null)}>
                OK
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

