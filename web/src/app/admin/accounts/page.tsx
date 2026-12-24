import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdminAccountMemberRow } from "@/components/AdminAccountMemberRow";

export default async function AdminAccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") redirect("/login");
  const { q = "" } = await searchParams;
  const query = q.trim();

  const users = await prisma.user.findMany({
    where: query
      ? {
          OR: [
            { name: { contains: query } },
            { email: { contains: query } },
          ],
        }
      : undefined,
    orderBy: { name: "asc" },
    take: 50,
  });

  return (
    <div className="card-stack">
      <Link href="/admin" className="text-sm text-emerald-800 underline">
        Admin home
      </Link>
      <h1 className="font-display text-3xl text-emerald-950">Accounts</h1>
      <p className="text-sm text-emerald-950/70">
        Each member row has <strong>Edit</strong>, <strong>Ban</strong> /
        <strong> Unban</strong>, and <strong>Reset to club password</strong>.
        Edit opens name, email, WhatsApp, optional SA ID, optional HNA
        membership number, and optional visitor home club. A player with no
        home club may not have a Handicap Index (Handicap Index stays
        optional). Ban blocks sign-in, registration, and placing that
        playing name on any tee sheet.
      </p>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search name or email" />
        <button className="btn" type="submit">
          Search
        </button>
      </form>
      <ul className="grid gap-3 text-sm">
        {users.map((u) =>
          u.role === "ADMIN" ? (
            <li
              key={u.id}
              className="rounded-lg border border-emerald-900/10 bg-white/80 px-3 py-3"
            >
              <span className="font-semibold text-emerald-950">{u.name}</span> ·{" "}
              {u.role} · {u.status}
              <span className="block text-xs text-emerald-900/55">{u.email}</span>
            </li>
          ) : (
            <AdminAccountMemberRow
              key={u.id}
              user={{
                id: u.id,
                name: u.name,
                email: u.email,
                role: u.role,
                status: u.status,
                profileComplete: u.profileComplete,
                idLastFour: u.idLastFour,
                whatsapp: u.whatsapp,
                phone: u.phone,
                hnaMembershipNumber: u.hnaMembershipNumber,
                homeClub: u.homeClub,
              }}
            />
          ),
        )}
      </ul>
    </div>
  );
}
