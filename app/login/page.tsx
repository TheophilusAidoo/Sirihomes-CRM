import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/db";
import { LoginForm } from "./form";
import { Building2 } from "lucide-react";

export const metadata = { title: "Sign in" };
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getSession()) redirect("/dashboard");
  const { next } = await searchParams;
  const c = (await getSettings()).company;
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200/80 bg-white p-8 shadow-sm">
        <div className="mb-8 flex items-center gap-3">
          {c.logo_url && c.logo_only ? (
            <img src={c.logo_url} alt={c.name} className="h-12 max-w-[220px] object-contain" />
          ) : (
            <>
              {c.logo_url ? (
                <img src={c.logo_url} alt={c.name} className="h-11 w-11 rounded-xl border border-slate-200 bg-white object-contain p-1" />
              ) : (
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white"><Building2 className="h-6 w-6" /></span>
              )}
              <div>
                <p className="font-extrabold tracking-wide text-slate-900">{c.name}</p>
                {c.product && <p className="text-xs text-slate-500">{c.product}</p>}
              </div>
            </>
          )}
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Welcome back</h2>
        <p className="mt-1 text-sm text-slate-500">Sign in with your work account to continue.</p>
        <LoginForm next={next} />
      </div>
      <p className="mt-6 text-xs text-slate-400">© {new Date().getFullYear()} {c.name}. All rights reserved.</p>
    </div>
  );
}
