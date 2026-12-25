import { redirect } from "next/navigation";
import { safeAuth } from "@/lib/safe-auth";
import { prisma } from "@/lib/prisma";
import { maskIdLastFour } from "@/lib/sa-id";
import { playingNameFormDefault } from "@/lib/player-name";
import {
  isBoggomsbaaiHomeClub,
  isListedClubMemberName,
  loadClubMemberDirectory,
} from "@/lib/club-members";
import { OnboardingDetailsForm } from "@/components/OnboardingDetailsForm";
import Link from "next/link";

export default async function MyDetailsPage() {
  const session = await safeAuth();
  if (!session?.user) redirect("/login");
  if (session.user.role === "ADMIN") redirect("/admin");

  const existing =
    session.user.provisional || session.user.id === "provisional-viewer"
      ? null
      : await prisma.user.findUnique({ where: { id: session.user.id } });
  const members = await loadClubMemberDirectory();
  const memberNames = members.map((member) => member.name);
  const defaultName = playingNameFormDefault(
    existing?.name || session.user.name || "",
  );
  const defaultClubMember =
    existing?.profileComplete &&
    (isListedClubMemberName(defaultName, memberNames) ||
      isBoggomsbaaiHomeClub(existing.homeClub))
      ? "yes"
      : existing?.profileComplete
        ? "no"
        : "";
  const defaultOtherClub =
    defaultClubMember !== "no"
      ? ""
      : existing?.nonHandicapped
        ? "no"
        : existing?.homeClub && !isBoggomsbaaiHomeClub(existing.homeClub)
          ? "yes"
          : "";

  return (
    <div className="mx-auto max-w-lg card-stack">
      <h1 className="font-display text-3xl text-emerald-950">My Details</h1>
      <p className="text-sm text-emerald-950/70">
        First say whether you are a member at Boggomsbaai Golf Club. Members
        choose their name from the club list. If you are not a member, say
        whether you belong to another club. Other-club members enter a home club
        and HNA number. If you are not a member anywhere, you play as a
        non-handicapped visitor. Your ID is stored as a hash only — the UI shows
        the last four digits. After saving, your password becomes those last four
        digits.
      </p>
      {existing?.profileComplete && (
        <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Profile complete. ID on file: {maskIdLastFour(existing.idLastFour)}.
          You can update details below (re-enter full ID to change password).
        </p>
      )}
      <OnboardingDetailsForm
        members={members}
        defaultName={defaultName}
        defaultEmail={existing?.email || session.user.email || ""}
        defaultWhatsapp={existing?.whatsapp || existing?.phone || ""}
        defaultHna={existing?.hnaMembershipNumber || ""}
        defaultHomeClub={
          existing?.homeClub && !isBoggomsbaaiHomeClub(existing.homeClub)
            ? existing.homeClub
            : ""
        }
        defaultClubMember={defaultClubMember}
        defaultOtherClub={defaultOtherClub}
      />
      <p className="text-sm text-emerald-950/70">
        Already registered?{" "}
        <Link href="/login" className="text-emerald-800 underline">
          Sign in
        </Link>{" "}
        with your existing account.
      </p>
      <Link href="/days" className="text-sm text-emerald-800 underline">
        Back to tee sheets (view only until saved)
      </Link>
    </div>
  );
}
