import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { completeProfileAction } from "@/actions/auth";
import { safeAuth } from "@/lib/safe-auth";
import { prisma } from "@/lib/prisma";
import { maskIdLastFour } from "@/lib/sa-id";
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
        13-digit SA ID. HNA membership number is optional. Your ID is stored as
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
