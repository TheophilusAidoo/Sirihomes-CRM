"use client";
import { AlertTriangle } from "lucide-react";
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600"><AlertTriangle className="h-7 w-7" /></div>
      <h2 className="text-lg font-bold">Something went wrong</h2>
      <p className="mt-1 text-sm text-slate-500">We couldn&apos;t load this page. {error.digest && <span className="font-mono text-xs">Ref: {error.digest}</span>}</p>
      <button onClick={reset} className="mt-5 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">Try again</button>
    </div>
  );
}
