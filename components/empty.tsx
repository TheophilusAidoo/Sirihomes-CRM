import { Inbox } from "lucide-react";

/** Server-safe (no client directive) so server pages can pass icon components. */
export function EmptyState({ title = "Nothing here yet", message, action, icon: Icon = Inbox }: { title?: string; message?: string; action?: React.ReactNode; icon?: React.ComponentType<{ className?: string }> }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><Icon className="h-7 w-7" /></div>
      <p className="font-semibold text-navy">{title}</p>
      {message && <p className="mt-1 max-w-sm text-sm text-slate-500">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
