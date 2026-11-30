"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";
export function InPageTabs({ tabs }: { tabs: { key: string; label: string; count?: number; content: React.ReactNode }[] }) {
  const [a, setA] = useState(tabs[0]?.key);
  return (
    <div className="card min-w-0 overflow-hidden">
      <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-slate-100 px-3 pt-2">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setA(t.key)} className={cn("relative shrink-0 px-3 py-2.5 text-sm font-semibold transition", a === t.key ? "text-brand-700" : "text-slate-500 hover:text-navy")}>
            {t.label}{t.count != null && <span className={cn("ml-1.5 rounded-md px-1.5 py-0.5 text-[11px]", a === t.key ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-500")}>{t.count}</span>}
            {a === t.key && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand-600" />}
          </button>))}
      </div>
      <div>{tabs.find((t) => t.key === a)?.content}</div>
    </div>
  );
}
