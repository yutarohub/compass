import Link from "next/link";

export default function DemoIndexPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">Demo</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        DBのデモデータを使って、URLだけでUI確認できます。
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Link className="rounded border bg-card px-4 py-3 text-sm hover:bg-muted" href="/demo/a">
          Demo A（あなた）
        </Link>
        <Link className="rounded border bg-card px-4 py-3 text-sm hover:bg-muted" href="/demo/b">
          Demo B（相手）
        </Link>
      </div>
    </main>
  );
}

