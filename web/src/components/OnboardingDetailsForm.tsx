"use client";

import { useMemo, useState } from "react";
import { completeProfileAction } from "@/actions/auth";
import { ActionForm } from "@/components/ActionForm";
import type { ClubMemberChoice } from "@/lib/club-members";
import { normalizePlayerNameKey } from "@/lib/player-name";

export function OnboardingDetailsForm({
  members,
  defaultName,
  defaultEmail,
  defaultWhatsapp,
  defaultHna,
  defaultHomeClub,
  defaultClubMember,
  defaultOtherClub,
}: {
  members: ClubMemberChoice[];
  defaultName: string;
  defaultEmail: string;
  defaultWhatsapp: string;
  defaultHna: string;
  defaultHomeClub: string;
  defaultClubMember: "yes" | "no" | "";
  defaultOtherClub: "yes" | "no" | "";
}) {
  const memberNames = members.map((member) => member.name);
  const foundDefault =
    members.find(
      (member) =>
        normalizePlayerNameKey(member.name) ===
        normalizePlayerNameKey(defaultName),
    ) ?? null;
  const [clubMember, setClubMember] = useState<"yes" | "no" | "">(
    defaultClubMember,
  );
  const [otherClub, setOtherClub] = useState<"yes" | "no" | "">(
    defaultOtherClub,
  );
  const [memberFilter, setMemberFilter] = useState("");
  const [memberName, setMemberName] = useState(foundDefault?.name ?? "");
  const [hnaMembershipNumber, setHnaMembershipNumber] = useState(
    defaultHna || foundDefault?.membershipNumber || "",
  );
  const filteredMembers = useMemo(() => {
    const q = memberFilter.trim().toLowerCase();
    const matches = q
      ? memberNames.filter((name) => name.toLowerCase().includes(q))
      : memberNames;
    if (memberName && !matches.includes(memberName)) {
      return [memberName, ...matches];
    }
    return matches;
  }, [memberFilter, memberName, memberNames]);

  function applyClubMember(nextName: string) {
    setMemberName(nextName);
    const member = members.find((row) => row.name === nextName);
    setHnaMembershipNumber(member?.membershipNumber ?? "");
  }

  return (
    <ActionForm action={completeProfileAction} className="card-stack">
      <fieldset className="card-stack">
        <legend className="font-semibold text-emerald-950">
          Are you a member at Boggomsbaai Golf Club?
        </legend>
        <label className="flex items-center gap-2 font-medium">
          <input
            type="radio"
            name="clubMember"
            value="yes"
            required
            checked={clubMember === "yes"}
            onChange={() => setClubMember("yes")}
            className="w-auto"
          />
          Yes
        </label>
        <label className="flex items-center gap-2 font-medium">
          <input
            type="radio"
            name="clubMember"
            value="no"
            required
            checked={clubMember === "no"}
            onChange={() => setClubMember("no")}
            className="w-auto"
          />
          No
        </label>
      </fieldset>

      {clubMember === "yes" ? (
        <div className="card-stack">
          <label>
            Club member
            <input
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              placeholder="Type to find your name"
              autoComplete="off"
            />
          </label>
          <label>
            Choose your name
            <select
              name="memberName"
              required
              value={memberName}
              onChange={(e) => applyClubMember(e.target.value)}
              size={8}
            >
              <option value="">Select your name</option>
              {filteredMembers.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <input type="hidden" name="name" value={memberName} />
        </div>
      ) : null}

      {clubMember === "no" ? (
        <div className="card-stack">
          <label>
            Playing name
            <input
              name="name"
              required
              autoComplete="name"
              placeholder="Nickname or John Smith"
              title="Enter a playing name. A nickname is fine."
              defaultValue={defaultName}
            />
          </label>
          <fieldset className="card-stack">
            <legend className="font-semibold text-emerald-950">
              Are you a member of another golf club?
            </legend>
            <label className="flex items-center gap-2 font-medium">
              <input
                type="radio"
                name="otherClub"
                value="yes"
                required
                checked={otherClub === "yes"}
                onChange={() => setOtherClub("yes")}
                className="w-auto"
              />
              Yes
            </label>
            <label className="flex items-center gap-2 font-medium">
              <input
                type="radio"
                name="otherClub"
                value="no"
                required
                checked={otherClub === "no"}
                onChange={() => setOtherClub("no")}
                className="w-auto"
              />
              No, I am not a member anywhere
            </label>
          </fieldset>
          {otherClub === "yes" ? (
            <>
              <label>
                Home club
                <input
                  name="homeClub"
                  required
                  placeholder="Mossel Bay Golf Club"
                  defaultValue={defaultHomeClub}
                />
                <span className="mt-1 block text-xs font-normal text-emerald-950/55">
                  Required. If you do not have an HNA number, we still need your
                  home club.
                </span>
              </label>
              <label>
                HNA number
                <input
                  name="hnaMembershipNumber"
                  autoComplete="off"
                  placeholder="Optional"
                  defaultValue={defaultHna}
                />
                <span className="mt-1 block text-xs font-normal text-emerald-950/55">
                  Handicap Network Africa number. Leave blank if you do not have
                  one.
                </span>
              </label>
            </>
          ) : null}
          {otherClub === "no" ? (
            <p className="text-sm text-emerald-950/70">
              You will play as a non-handicapped visitor. The tee sheet will show
              HI 10, without yellow or red playing handicaps.
            </p>
          ) : null}
        </div>
      ) : null}

      <label>
        Email
        <input
          name="email"
          type="email"
          required
          defaultValue={defaultEmail}
        />
      </label>
      <label>
        WhatsApp (international)
        <input
          name="whatsapp"
          required
          inputMode="tel"
          placeholder="+27821234567"
          defaultValue={defaultWhatsapp}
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
      {clubMember === "yes" ? (
        <label>
          (HNA) membership number
          <input
            name="hnaMembershipNumber"
            autoComplete="off"
            placeholder="Optional"
            value={hnaMembershipNumber}
            onChange={(e) => setHnaMembershipNumber(e.target.value)}
          />
        </label>
      ) : null}
      <button
        type="submit"
        className="btn"
        disabled={!clubMember || (clubMember === "no" && !otherClub)}
      >
        Save and unlock booking
      </button>
    </ActionForm>
  );
}
