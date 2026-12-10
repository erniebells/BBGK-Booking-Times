import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  formatAuditMetaLine,
  formatAuditPlayerSummary,
  parseAuditMetadata,
} from "@/lib/audit-format";
import { formatClubDateTime } from "@/lib/slots";

export default async function AdminAuditPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") redirect("/login");

  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 150,
    include: { actor: { select: { name: true, email: true } } },
  });

  return (
    <div className="card-stack">
      <Link href="/admin" className="text-sm text-emerald-800 underline">
        Admin home
      </Link>
      <h1 className="font-display text-3xl text-emerald-950">Audit history</h1>
      <p className="text-sm text-emerald-950/70">
        Who / when / what for tee-sheet books, clears, cancels, edits, and admin
        actions. Player names are stored in metadata when available.
      </p>
      <ul className="grid gap-2 text-sm">
        {logs.map((l) => {
          const meta = parseAuditMetadata(l.metadata);
          const players = formatAuditPlayerSummary(meta);
          const detail = formatAuditMetaLine(meta);
          return (
            <li
              key={l.id}
              className="rounded-lg border border-emerald-900/10 bg-white/80 px-3 py-2"
            >
              <div className="font-semibold text-emerald-950">{l.action}</div>
              <div className="text-emerald-950/65">
                {formatClubDateTime(l.createdAt)} · {l.actor?.name ?? "system"}
                {l.actor?.email ? ` (${l.actor.email})` : ""} · {l.entityType}
                {l.entityId ? ` ${l.entityId}` : ""}
              </div>
              {players ? (
                <div className="mt-1 font-medium text-emerald-950">
                  Player(s): {players}
                </div>
              ) : null}
              {detail && !players ? (
                <div className="mt-1 text-emerald-950/75">{detail}</div>
              ) : null}
              {detail && players ? (
                <div className="mt-0.5 text-xs text-emerald-950/60">{detail}</div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
