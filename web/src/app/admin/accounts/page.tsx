import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  adminBanPlayerAction,
  adminResetPlayerProfileAction,
  adminUnbanPlayerAction,
  adminUpdatePlayerProfileAction,
} from "@/actions/auth";
import { ActionForm } from "@/components/ActionForm";
import { maskIdLastFour } from "@/lib/sa-id";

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
        Edit My Details fields (name, email, WhatsApp; optional SA ID). Ban
        blocks sign-in, registration, and placing that playing name on any tee
        sheet. Reset clears the profile back to the club password.
      </p>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search name or email" />
        <button className="btn" type="submit">
          Search
        </button>
      </form>
      <ul className="grid gap-3 text-sm">
        {users.map((u) => {
          const banned = u.status === "DISABLED";
          return (
            <li
              key={u.id}
              className="rounded-lg border border-emerald-900/10 bg-white/80 px-3 py-3"
            >
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="font-semibold text-emerald-950">{u.name}</span>{" "}
                  · {u.role} · {u.status}
                  {banned && (
                    <span className="ml-2 text-xs font-semibold text-red-800">
                      Banned
                    </span>
                  )}
                  {u.role !== "ADMIN" && (
                    <span className="block text-xs text-emerald-900/55">
                      Profile {u.profileComplete ? "complete" : "incomplete"}
                      {u.idLastFour
                        ? ` · ID ${maskIdLastFour(u.idLastFour)}`
                        : ""}
                    </span>
                  )}
                </div>
              </div>
              {u.role === "ADMIN" ? (
                <p className="text-xs text-emerald-900/55">{u.email}</p>
              ) : (
                <div className="grid gap-3">
                  <ActionForm
                    action={adminUpdatePlayerProfileAction}
                    className="grid gap-2 sm:grid-cols-2"
                  >
                    <input type="hidden" name="userId" value={u.id} />
                    <label className="block text-xs text-emerald-950/70">
                      Playing name
                      <input
                        name="name"
                        required
                        defaultValue={u.name}
                        className="mt-0.5 w-full"
                      />
                    </label>
                    <label className="block text-xs text-emerald-950/70">
                      Email
                      <input
                        name="email"
                        type="email"
                        required
                        defaultValue={u.email}
                        className="mt-0.5 w-full"
                      />
                    </label>
                    <label className="block text-xs text-emerald-950/70 sm:col-span-2">
                      WhatsApp (international)
                      <input
                        name="whatsapp"
                        required
                        inputMode="tel"
                        placeholder="+27821234567"
                        defaultValue={u.whatsapp || u.phone || ""}
                        className="mt-0.5 w-full"
                      />
                      <span className="mt-1 block font-normal text-emerald-900/55">
                        Must start with + and country code (e.g. +27821234567).
                      </span>
                    </label>
                    <label className="block text-xs text-emerald-950/70 sm:col-span-2">
                      SA ID number (optional)
                      <input
                        name="idNumber"
                        inputMode="numeric"
                        pattern="\d{13}"
                        autoComplete="off"
                        placeholder={
                          u.idLastFour
                            ? `Leave blank to keep ····${u.idLastFour}`
                            : "13 digits to set ID + password"
                        }
                        className="mt-0.5 w-full"
                      />
                      <span className="mt-1 block font-normal text-emerald-900/55">
                        Blank keeps current ID/password. New 13 digits set
                        password to last 4 (does not unban).
                      </span>
                    </label>
                    <div className="sm:col-span-2">
                      <button type="submit" className="btn text-xs">
                        Save details
                      </button>
                    </div>
                  </ActionForm>
                  <div className="flex flex-wrap items-start gap-3 border-t border-emerald-900/10 pt-2">
                    {banned ? (
                      <ActionForm
                        action={adminUnbanPlayerAction}
                        className="flex flex-col gap-1"
                      >
                        <input type="hidden" name="userId" value={u.id} />
                        <button type="submit" className="btn text-xs">
                          Unban
                        </button>
                      </ActionForm>
                    ) : (
                      <ActionForm
                        action={adminBanPlayerAction}
                        className="flex flex-col gap-1"
                      >
                        <input type="hidden" name="userId" value={u.id} />
                        <button
                          type="submit"
                          className="btn btn-secondary text-xs"
                        >
                          Ban
                        </button>
                      </ActionForm>
                    )}
                    <ActionForm
                      action={adminResetPlayerProfileAction}
                      className="flex flex-col gap-1"
                    >
                      <input type="hidden" name="userId" value={u.id} />
                      <button
                        type="submit"
                        className="btn btn-secondary text-xs"
                      >
                        Reset to club password
                      </button>
                    </ActionForm>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
