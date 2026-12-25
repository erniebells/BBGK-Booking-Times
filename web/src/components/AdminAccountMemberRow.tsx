"use client";

import { useMemo, useState } from "react";
import {
  adminBanPlayerAction,
  adminDeletePlayerAction,
  adminResetPlayerProfileAction,
  adminUnbanPlayerAction,
  adminUpdatePlayerProfileAction,
} from "@/actions/auth";
import { ActionForm } from "@/components/ActionForm";
import { CLUB_DISPLAY_NAME } from "@/lib/club";
import type { ClubMemberChoice } from "@/lib/club-members";
import { formatHandicapIndex } from "@/lib/handicap";
import { normalizePlayerNameKey } from "@/lib/player-name";
import { maskIdLastFour } from "@/lib/sa-id";

export type AdminAccountMember = {
  id: string;
  name: string;
  email: string;
  role: string;
  headingRole?: string;
  status: string;
  profileComplete: boolean;
  idLastFour: string | null;
  whatsapp: string | null;
  phone: string | null;
  hnaMembershipNumber: string | null;
  homeClub: string | null;
  nonHandicapped: boolean;
  handicapIndex: number | null;
};

export function AdminAccountMemberRow({
  user,
  members,
}: {
  user: AdminAccountMember;
  members: ClubMemberChoice[];
}) {
  const [editing, setEditing] = useState(false);
  const banned = user.status === "DISABLED";
  const foundMember =
    members.find(
      (member) =>
        normalizePlayerNameKey(member.name) ===
        normalizePlayerNameKey(user.name),
    ) ?? null;
  const listedName = foundMember?.name ?? "";
  const [memberFilter, setMemberFilter] = useState("");
  const [memberName, setMemberName] = useState(listedName);
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [whatsapp, setWhatsapp] = useState(user.whatsapp || user.phone || "");
  const [homeClub, setHomeClub] = useState(user.homeClub || "");
  const [nonHandicapped, setNonHandicapped] = useState(user.nonHandicapped);
  const [accountKind, setAccountKind] = useState<"member" | "visitor">(
    user.headingRole === "VISITOR" || user.role === "GUEST"
      ? "visitor"
      : "member",
  );
  const [hnaMembershipNumber, setHnaMembershipNumber] = useState(
    user.hnaMembershipNumber || foundMember?.membershipNumber || "",
  );
  const [handicapIndex, setHandicapIndex] = useState(
    user.handicapIndex == null ? "" : formatHandicapIndex(user.handicapIndex),
  );
  const filteredMembers = useMemo(() => {
    const q = memberFilter.trim().toLowerCase();
    const matches = q
      ? members.filter((member) => member.name.toLowerCase().includes(q))
      : members;
    if (memberName && !matches.some((member) => member.name === memberName)) {
      const selected = members.find((member) => member.name === memberName);
      return selected ? [selected, ...matches] : matches;
    }
    return matches;
  }, [memberFilter, memberName, members]);

  function applyClubMember(nextName: string) {
    setMemberName(nextName);
    const member = members.find((row) => row.name === nextName);
    if (!member) return;
    setName(member.name);
    setHandicapIndex(
      member.handicapIndex == null
        ? ""
        : formatHandicapIndex(member.handicapIndex),
    );
    setHomeClub(CLUB_DISPLAY_NAME);
    setNonHandicapped(false);
    setAccountKind("member");
    setHnaMembershipNumber(member.membershipNumber ?? "");
  }

  function applyAccountKind(next: "member" | "visitor") {
    setAccountKind(next);
    if (next === "member") {
      setNonHandicapped(false);
      if (homeClub.trim() && homeClub.trim() !== CLUB_DISPLAY_NAME) {
        setHomeClub(CLUB_DISPLAY_NAME);
      }
    }
  }

  return (
    <li className="rounded-lg border border-emerald-900/10 bg-white/80 px-3 py-3">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="font-semibold text-emerald-950">{user.name}</span>{" "}
          · {user.headingRole ?? user.role} · {user.status}
          {banned && (
            <span className="ml-2 text-xs font-semibold text-red-800">
              Banned
            </span>
          )}
          <span className="block text-xs text-emerald-900/55">
            {user.email}
            {" · "}
            Profile {user.profileComplete ? "complete" : "incomplete"}
            {user.idLastFour
              ? ` · ID ${maskIdLastFour(user.idLastFour)}`
              : ""}
            {user.handicapIndex != null
              ? ` · HI ${formatHandicapIndex(user.handicapIndex)}`
              : ""}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn text-xs"
            onClick={() => setEditing((open) => !open)}
            aria-expanded={editing}
          >
            {editing ? "Close edit" : "Edit"}
          </button>
          {banned ? (
            <ActionForm
              action={adminUnbanPlayerAction}
              className="inline-flex flex-col gap-1"
            >
              <input type="hidden" name="userId" value={user.id} />
              <button type="submit" className="btn text-xs">
                Unban
              </button>
            </ActionForm>
          ) : (
            <ActionForm
              action={adminBanPlayerAction}
              className="inline-flex flex-col gap-1"
            >
              <input type="hidden" name="userId" value={user.id} />
              <button type="submit" className="btn btn-secondary text-xs">
                Ban
              </button>
            </ActionForm>
          )}
          <ActionForm
            action={adminResetPlayerProfileAction}
            className="inline-flex flex-col gap-1"
          >
            <input type="hidden" name="userId" value={user.id} />
            <button type="submit" className="btn btn-secondary text-xs">
              Reset to club password
            </button>
          </ActionForm>
          <ActionForm
            action={adminDeletePlayerAction}
            className="inline-flex flex-col gap-1"
          >
            <input type="hidden" name="userId" value={user.id} />
            <button
              type="submit"
              className="btn btn-secondary text-xs"
              onClick={(e) => {
                if (
                  !confirm(
                    `Delete ${user.name} permanently? Their name stays on existing tee sheets.`,
                  )
                ) {
                  e.preventDefault();
                }
              }}
            >
              Delete
            </button>
          </ActionForm>
        </div>
      </div>

      {editing && (
        <ActionForm
          action={adminUpdatePlayerProfileAction}
          className="mt-2 grid gap-2 border-t border-emerald-900/10 pt-3 sm:grid-cols-2"
        >
          <input type="hidden" name="userId" value={user.id} />
          <fieldset className="sm:col-span-2">
            <legend className="text-xs font-semibold text-emerald-950">
              This person is a
            </legend>
            <div className="mt-1 flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-xs text-emerald-950/70">
                <input
                  type="radio"
                  name="accountKind"
                  value="member"
                  checked={accountKind === "member"}
                  onChange={() => applyAccountKind("member")}
                  className="w-auto"
                />
                Club member
              </label>
              <label className="flex items-center gap-2 text-xs text-emerald-950/70">
                <input
                  type="radio"
                  name="accountKind"
                  value="visitor"
                  checked={accountKind === "visitor"}
                  onChange={() => applyAccountKind("visitor")}
                  className="w-auto"
                />
                Visitor
              </label>
            </div>
          </fieldset>
          <label className="block text-xs text-emerald-950/70 sm:col-span-2">
            Boggomsbaai member
            <input
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              placeholder="Type to find a member"
              autoComplete="off"
              className="mt-0.5 w-full"
            />
          </label>
          <label className="block text-xs text-emerald-950/70 sm:col-span-2">
            Choose from the club list
            <select
              value={memberName}
              onChange={(e) => applyClubMember(e.target.value)}
              className="mt-0.5 w-full"
            >
              <option value="">
                Select a member to fill name, handicap, and HNA number
              </option>
              {filteredMembers.map((member) => (
                <option key={member.name} value={member.name}>
                  {member.handicapIndex == null
                    ? member.name
                    : `${member.name} · HI ${formatHandicapIndex(member.handicapIndex)}`}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs text-emerald-950/70">
            Playing name
            <input
              name="name"
              required
              placeholder="Nickname or John Smith"
              title="Enter a playing name. A nickname is fine."
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-0.5 w-full"
            />
          </label>
          <label className="block text-xs text-emerald-950/70">
            Email
            <input
              name="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              className="mt-0.5 w-full"
            />
            <span className="mt-1 block font-normal text-emerald-900/55">
              Must start with + and country code (e.g. +27821234567).
            </span>
          </label>
          <label className="block text-xs text-emerald-950/70">
            Handicap index
            <input
              name="handicapIndex"
              autoComplete="off"
              inputMode="decimal"
              placeholder="Optional"
              value={handicapIndex}
              onChange={(e) => setHandicapIndex(e.target.value)}
              className="mt-0.5 w-full"
            />
          </label>
          <label className="block text-xs text-emerald-950/70 sm:col-span-2">
            SA ID number (optional)
            <input
              name="idNumber"
              inputMode="numeric"
              pattern="\d{13}"
              autoComplete="off"
              placeholder={
                user.idLastFour
                  ? `Leave blank to keep ····${user.idLastFour}`
                  : "13 digits to set ID + password"
              }
              className="mt-0.5 w-full"
            />
            <span className="mt-1 block font-normal text-emerald-900/55">
              Blank keeps current ID/password. New 13 digits set password to last
              4 (does not unban).
            </span>
          </label>
          <label className="block text-xs text-emerald-950/70 sm:col-span-2">
            Home club
            <input
              name="homeClub"
              autoComplete="off"
              placeholder="Mossel Bay Golf Club"
              value={homeClub}
              onChange={(e) => setHomeClub(e.target.value)}
              className="mt-0.5 w-full"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-emerald-950/70 sm:col-span-2">
            <input
              type="checkbox"
              name="nonHandicapped"
              value="yes"
              checked={nonHandicapped}
              onChange={(e) => setNonHandicapped(e.target.checked)}
              className="w-auto"
            />
            Non-handicapped visitor (not a member anywhere)
          </label>
          <label className="block text-xs text-emerald-950/70 sm:col-span-2">
            (HNA) membership number
            <input
              name="hnaMembershipNumber"
              autoComplete="off"
              placeholder="Optional"
              value={hnaMembershipNumber}
              onChange={(e) => setHnaMembershipNumber(e.target.value)}
              className="mt-0.5 w-full"
            />
            <span className="mt-1 block font-normal text-emerald-900/55">
              Optional — blank clears the stored number.
            </span>
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" className="btn text-xs">
              Save details
            </button>
            <button
              type="button"
              className="btn btn-secondary text-xs"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
          </div>
        </ActionForm>
      )}
    </li>
  );
}
