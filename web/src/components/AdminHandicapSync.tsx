"use client";

import { useActionState } from "react";
import { refreshDotGolfHandicaps } from "@/actions/handicaps";
import { FormMessage } from "@/components/ActionForm";

export function AdminHandicapSync({
  lastSyncLabel,
}: {
  lastSyncLabel: string | null;
}) {
  const [state, action, pending] = useActionState(
    async () => refreshDotGolfHandicaps(),
    null as Awaited<ReturnType<typeof refreshDotGolfHandicaps>> | null,
  );

  return (
    <section className="card-stack rounded-lg border border-emerald-900/10 bg-white/80 px-3 py-3">
      <h2 className="font-display text-xl text-emerald-950">Handicap indexes</h2>
      <p className="text-sm text-emerald-950/70">
        Friday 18:00 the club listing is pulled from DotGolf and matched to
        bookings. Yellow and red playing handicaps are then recalculated.
        {lastSyncLabel ? ` Last refresh: ${lastSyncLabel}.` : ""}
      </p>
      <form action={action}>
        <button type="submit" className="btn btn-secondary" disabled={pending}>
          {pending ? "Refreshing…" : "Refresh handicaps now"}
        </button>
      </form>
      <FormMessage result={state} />
    </section>
  );
}
