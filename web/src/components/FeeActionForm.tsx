"use client";

import { useActionState } from "react";
import type { ActionResult } from "@/actions/auth";

export function FeeActionForm({
  action,
  children,
  className,
  id,
}: {
  action: (
    prev: ActionResult | null,
    formData: FormData,
  ) => Promise<ActionResult>;
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form id={id} action={formAction} className={className}>
      {children}
      {state && !state.ok ? (
        <p className="text-sm text-red-800">{state.error}</p>
      ) : null}
      {state?.ok && state.message ? (
        <p className="text-sm text-emerald-800">{state.message}</p>
      ) : null}
      {pending ? <p className="text-xs text-emerald-900/60">Saving…</p> : null}
    </form>
  );
}
