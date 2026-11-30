"use client";
import * as React from "react";
import { createPortal } from "react-dom";
import { X, Loader2, AlertTriangle } from "lucide-react";
import { cn, initials } from "@/lib/utils";

/* ---------------- Button ---------------- */
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" | "success" | "outline"; size?: "sm" | "md" | "lg" | "icon"; loading?: boolean };
export const Button = React.forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = "primary", size = "md", loading, className, children, disabled, ...p }, ref) {
  return (
    <button ref={ref} disabled={disabled || loading} className={cn(
      "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-60 active:scale-[.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-100 whitespace-nowrap",
      { primary: "bg-brand-600 text-white shadow-sm shadow-brand-600/25 hover:bg-brand-700", secondary: "bg-brand-50 text-brand-700 hover:bg-brand-100",
        ghost: "text-slate-600 hover:bg-slate-100 hover:text-navy", danger: "bg-red-600 text-white hover:bg-red-700", success: "bg-emerald-600 text-white hover:bg-emerald-700",
        outline: "border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50" }[variant],
      { sm: "h-8 px-3 text-xs", md: "h-10 px-4 text-sm", lg: "h-11 px-5 text-sm", icon: "h-9 w-9" }[size], className)} {...p}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}{children}
    </button>
  );
});

/* ---------------- Form fields ---------------- */
export function Field({ label, error, required, hint, className, children }: { label?: string; error?: string; required?: boolean; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      {label && <label className="label">{label}{required && <span className="text-red-500"> *</span>}</label>}
      {children}
      {error ? <p className="mt-1 text-xs font-medium text-red-600">{error}</p> : hint ? <p className="mt-1 text-xs text-slate-400">{hint}</p> : null}
    </div>
  );
}
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input({ className, invalid, ...p }, ref) {
  return <input ref={ref} className={cn("input", invalid && "border-red-400 focus:border-red-500 focus:ring-red-100", className)} {...p} />;
});
export function Textarea({ className, invalid, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea rows={3} className={cn("input resize-y", invalid && "border-red-400", className)} {...p} />;
}
export function Select({ options, placeholder, className, invalid, ...p }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string | number; label: string }[]; placeholder?: string; invalid?: boolean }) {
  return (
    <select className={cn("input appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%2364748b%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[right_.75rem_center] bg-no-repeat pr-8", invalid && "border-red-400", className)} {...p}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

/* ---------------- Badges / avatar ---------------- */
export function Badge({ color = "#64748b", children, className, dot = true }: { color?: string; children: React.ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", className)} style={{ color, backgroundColor: color + "16", boxShadow: `inset 0 0 0 1px ${color}30` }}>
      {dot && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />}{children}
    </span>
  );
}
const AV = ["#0638C9", "#7c3aed", "#0d9488", "#db2777", "#ea580c", "#16a34a", "#4f46e5", "#0891b2"];
export function Avatar({ name, src, size = 36, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  const c = AV[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % AV.length];
  return src
    ? <img src={src} alt={name} width={size} height={size} className={cn("shrink-0 rounded-full object-cover ring-2 ring-white", className)} style={{ width: size, height: size }} />
    : <span className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-2 ring-white", className)} style={{ width: size, height: size, background: c, fontSize: size * 0.36 }}>{initials(name)}</span>;
}

/* ---------------- Modal & Drawer ---------------- */
function useEsc(open: boolean, onClose: () => void) {
  React.useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", h); document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", h); document.body.style.overflow = ""; };
  }, [open, onClose]);
}
export function Modal({ open, onClose, title, description, children, size = "md", footer }: { open: boolean; onClose: () => void; title: string; description?: string; children: React.ReactNode; size?: "sm" | "md" | "lg" | "xl"; footer?: React.ReactNode }) {
  useEsc(open, onClose);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4">
      <div className="anim-fade absolute inset-0 bg-navy/40 backdrop-blur-[2px]" onClick={onClose} />
      <div role="dialog" aria-modal className={cn("anim-pop relative flex max-h-[90dvh] w-full flex-col rounded-t-3xl bg-white shadow-[var(--shadow-pop)] sm:rounded-2xl", { sm: "sm:max-w-md", md: "sm:max-w-xl", lg: "sm:max-w-3xl", xl: "sm:max-w-5xl" }[size])} style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0"><h2 className="text-base font-bold text-navy">{title}</h2>{description && <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{description}</p>}</div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-navy" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-4 py-3.5 sm:px-6 sm:py-4">{footer}</div>}
      </div>
    </div>, document.body);
}
export function Drawer({ open, onClose, title, children, width = 520 }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; width?: number }) {
  useEsc(open, onClose);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[60]">
      <div className="anim-fade absolute inset-0 bg-navy/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="anim-slide absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-[var(--shadow-pop)]" style={{ maxWidth: width }}>
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-base font-bold">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>, document.body);
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = "Delete", loading, tone = "danger" }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; message: string; confirmLabel?: string; loading?: boolean; tone?: "danger" | "primary" }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant={tone} loading={loading} onClick={onConfirm}>{confirmLabel}</Button></>}>
      <div className="flex gap-3"><div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", tone === "danger" ? "bg-red-50 text-red-600" : "bg-brand-50 text-brand-600")}><AlertTriangle className="h-5 w-5" /></div><p className="text-sm leading-6 text-slate-600">{message}</p></div>
    </Modal>
  );
}

/* ---------------- Misc ---------------- */
export const Spinner = ({ className }: { className?: string }) => <Loader2 className={cn("h-5 w-5 animate-spin text-brand-600", className)} />;
export function Skeleton({ className }: { className?: string }) { return <div className={cn("animate-pulse rounded-xl bg-slate-200/70", className)} />; }

export { EmptyState } from "../empty";
