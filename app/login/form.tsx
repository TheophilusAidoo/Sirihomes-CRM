"use client";
import { useActionState, useState } from "react";
import { Eye, EyeOff, Lock, Mail, AlertCircle } from "lucide-react";
import { loginAction } from "@/app/actions/auth";
import { Button } from "@/components/ui";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(loginAction, {});
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="mt-8 space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      {state?.error && <div className="flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700"><AlertCircle className="h-4 w-4 shrink-0" />{state.error}</div>}
      <div><label className="label">Email address</label>
        <div className="relative"><Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input name="email" type="email" required autoComplete="email" className="input h-11 pl-9" placeholder="you@company.com" /></div></div>
      <div><label className="label">Password</label>
        <div className="relative"><Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input name="password" type={show ? "text" : "password"} required autoComplete="current-password" className="input h-11 pl-9 pr-10" placeholder="••••••••" />
          <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label="Toggle password">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></div>
      <Button type="submit" size="lg" loading={pending} className="w-full">Sign in</Button>
      <p className="text-center text-xs text-slate-400">Forgot your password? Ask an administrator to reset it.</p>
    </form>
  );
}
