"use client";
import { ICONS } from "./icons";
import { useLeadActions, type LeadRef } from "./lead-actions";
import { cn } from "@/lib/utils";

/** Opens a quick-action modal from server-rendered pages. */
export function ActionButton({ kind, lead, extra, label, icon, variant = "outline", className, title }: {
  kind: "call" | "remark" | "followup" | "meeting" | "status" | "assign" | "sale" | "fu_update" | "mt_update";
  lead: LeadRef; extra?: any; label?: string; icon?: string; variant?: "outline" | "primary" | "ghost" | "icon" | "success"; className?: string; title?: string;
}) {
  const open = useLeadActions();
  const Icon = icon ? ICONS[icon] : null;
  return (
    <button type="button" title={title ?? label} onClick={() => open({ kind, leads: [lead], extra })}
      className={cn("inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition active:scale-[.97]", {
        outline: "h-8 border border-slate-200 bg-white px-3 text-slate-700 hover:border-brand-300 hover:text-brand-700",
        primary: "h-9 bg-brand-600 px-3.5 text-white shadow-sm shadow-brand-600/25 hover:bg-brand-700",
        success: "h-9 bg-emerald-600 px-3.5 text-white hover:bg-emerald-700",
        ghost: "h-8 px-2 text-slate-600 hover:bg-slate-100",
        icon: "h-8 w-8 text-slate-500 hover:bg-brand-50 hover:text-brand-700",
      }[variant], className)}>
      {Icon && <Icon className="h-4 w-4" />}{label && variant !== "icon" && <span>{label}</span>}
    </button>
  );
}
