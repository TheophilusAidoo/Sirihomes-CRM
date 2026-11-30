"use client";
import { useState } from "react";
import { Fingerprint, LogIn, LogOut, CheckCircle2 } from "lucide-react";
import { checkInAction, checkOutAction } from "@/app/actions/attendance";
import { useAction } from "./use-action";
import { cn } from "@/lib/utils";

export function AttendanceWidget({ initial }: { initial: { checkIn: string | null; checkOut: string | null } | null }) {
  const [st, setSt] = useState(initial ?? { checkIn: null, checkOut: null });
  const inA = useAction(checkInAction, { onSuccess: (d) => setSt((s) => ({ ...s, checkIn: d.checkIn })) });
  const outA = useAction(checkOutAction, { onSuccess: (d) => setSt((s) => ({ ...s, checkOut: d.checkOut })) });
  const t = (d: string) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (st.checkOut) return <span className="hidden items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-500 md:inline-flex"><CheckCircle2 className="h-4 w-4 text-emerald-600" />Day complete</span>;
  const isIn = !!st.checkIn;
  return (
    <button onClick={() => (isIn ? outA.exec() : inA.exec())} disabled={inA.pending || outA.pending}
      className={cn("inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition disabled:opacity-60 sm:h-10 sm:px-3",
        isIn ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200 hover:bg-amber-100" : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100")}
      title={isIn ? `Checked in at ${t(st.checkIn!)}` : "Record your attendance"}>
      {isIn ? <LogOut className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
      <span className="hidden sm:inline">{isIn ? `Check out · in ${t(st.checkIn!)}` : "Check in"}</span>
      <Fingerprint className="h-4 w-4 sm:hidden" />
    </button>
  );
}
