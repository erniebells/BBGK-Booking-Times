import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { completeProfileAction } from "@/actions/auth";
import { safeAuth } from "@/lib/safe-auth";
import { prisma } from "@/lib/prisma";
import { maskIdLastFour } from "@/lib/sa-id";
import {
  NO_HOME_CLUB_HANDICAP_NOTE,
  playerHasNoHomeClub,
} from "@/lib/home-club";
import Link from "next/link";

export default async function MyDetailsPage() {
  const session = await safeAuth();
  if (!session?.user) redirect("/login");
  if (session.user.role === "ADMIN") redirect("/admin");

  const existing =
    session.user.provisional || session.user.id === "provisional-viewer"
      ? null
      : await prisma.user.findUnique({ where: { id: session.user.id } });

  return (
    <div className="mx-auto max-w-lg card-stack">
      <h1 className="font-display text-3xl text-emerald-950">My Details</h1>
      <p className="text-sm text-emerald-950/70">
        Enter your playing name, email, WhatsApp (international +27…), and
        13-digit SA ID. HNA membership number is optional. Visitors should
        enter a home club, or tick that they have none. Your ID is stored as
        a hash only — the UI shows the last four digits. After saving, your
        password becomes those last four digits. Booking confirmations go to
        this email and WhatsApp.
      </p>
      {existing?.profileComplete && (
        <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Profile complete. ID on file: {maskIdLastFour(existing.idLastFour)}.
          You can update details below (re-enter full ID to change password).
        </p>
      )}
      <ActionForm action={completeProfileAction} className="card-stack">
        <label>
          Playing name
          <input
            name="name"
            required
            defaultValue={existing?.name || session.user.name || ""}
          />
        </label>
        <label>
          Email
          <input
            name="email"
            type="email"
            required
            defaultValue={existing?.email || session.user.email || ""}
          />
        </label>
        <label>
          WhatsApp (international)
          <input
            name="whatsapp"
            required
            inputMode="tel"
            placeholder="+27821234567"
            defaultValue={existing?.whatsapp || existing?.phone || ""}
          />
          <span className="mt-1 block text-xs font-normal text-emerald-950/55">
            Must start with + and country code (e.g. +27821234567). Local 082…
            numbers are not accepted.
          </span>
        </label>
        <label>
          SA ID number (13 digits)
          <input
            name="idNumber"
            required
            inputMode="numeric"
            pattern="\d{13}"
            autoComplete="off"
            placeholder="•••••••••••••"
          />
          <span className="mt-1 block text-xs font-normal text-emerald-950/55">
            Exactly 13 digits; checksum is validated.
          </span>
        </label>
        <label>
          (HNA) membership number
          <input
            name="hnaMembershipNumber"
            autoComplete="off"
            placeholder="Optional"
            defaultValue={existing?.hnaMembershipNumber || ""}
          />
          <span className="mt-1 block text-xs font-normal text-emerald-950/55">
            Optional — leave blank if you do not have one.
          </span>
        </label>
        <label>
          Home club
          <input
            name="homeClub"
            autoComplete="organization"
            placeholder="Visitor home club (optional)"
            defaultValue={existing?.homeClub || ""}
          />
          <span className="mt-1 block text-xs font-normal text-emerald-950/55">
            Visitors: enter your home club. Leave blank if you have none.
            Boggomsbaai members can enter Boggomsbaai Golf Club.
          </span>
        </label>
        <label className="flex items-center gap-2 font-medium">
          <input
            type="checkbox"
            name="noHomeClub"
            className="w-auto"
            defaultChecked={
              Boolean(existing?.profileComplete) &&
              playerHasNoHomeClub(existing?.homeClub)
            }
          />
          I have no home club
        </label>
        {(!existing || playerHasNoHomeClub(existing.homeClub)) && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950">
            {NO_HOME_CLUB_HANDICAP_NOTE}
          </p>
        )}
        <button type="submit" className="btn">
          Save and unlock booking
        </button>
      </ActionForm>
      <Link href="/days" className="text-sm text-emerald-800 underline">
        Back to tee sheets (view only until saved)
      </Link>
    </div>
  );
}
