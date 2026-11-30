import Link from "next/link";
import { ShieldAlert } from "lucide-react";
export default function Forbidden() {
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><ShieldAlert className="h-7 w-7" /></div>
      <h2 className="text-lg font-bold">Access restricted</h2>
      <p className="mt-1 text-sm text-slate-500">Your role doesn&apos;t have permission to view this page. Contact an administrator if you need access.</p>
      <Link href="/dashboard" className="mt-5 inline-block rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white">Back to dashboard</Link>
    </div>
  );
}
