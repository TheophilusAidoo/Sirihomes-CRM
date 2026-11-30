import Link from "next/link";
export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center text-center">
      <p className="text-6xl font-extrabold text-brand-600">404</p>
      <h2 className="mt-2 text-lg font-bold">Page not found</h2>
      <p className="mt-1 text-sm text-slate-500">The record may have been deleted or you may not have access to it.</p>
      <Link href="/dashboard" className="mt-5 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white">Go to dashboard</Link>
    </div>
  );
}
