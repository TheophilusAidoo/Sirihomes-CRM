"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type React from "react";
import { toast } from "sonner";

type Res = { ok: true; data?: any; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** Wraps a server action: pending state, toasts, field errors, router refresh. */
export function useAction<A extends any[]>(action: (...a: A) => Promise<Res>, opts: { onSuccess?: (data: any) => void; refresh?: boolean; silent?: boolean } = {}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const exec = (...args: A) =>
    new Promise<Res>((resolve) => {
      start(async () => {
        try {
          const r = await action(...args);
          if (r.ok) {
            setErrors({});
            if (!opts.silent) toast.success(r.message ?? "Saved successfully");
            if (opts.refresh !== false) router.refresh();
            opts.onSuccess?.(r.data);
          } else {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error);
          }
          resolve(r);
        } catch (e) {
          toast.error("Network error — please check your connection and try again.");
          resolve({ ok: false, error: "network" });
        }
      });
    });
  return { exec, pending, errors, setErrors };
}

/** onSubmit handler that keeps form values on error (unlike form `action`, which resets) */
export const submit = (fn: (fd: FormData) => unknown) => (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); fn(new FormData(e.currentTarget)); };
