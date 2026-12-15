"use client";

import { useState } from "react";
import {
  adminBanPlayerAction,
  adminResetPlayerProfileAction,
  adminUnbanPlayerAction,
  adminUpdatePlayerProfileAction,
} from "@/actions/auth";
import { ActionForm } from "@/components/ActionForm";
import { maskIdLastFour } from "@/lib/sa-id";

export type AdminAccountMember = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  profileComplete: boolean;
  idLastFour: string | null;
  whatsapp: string | null;
  phone: string | null;
  hnaMembershipNumber: string | null;
};

export function AdminAccountMemberRow({ user }: { user: AdminAccountMember }) {
  const [editing, setEditing] = useState(false);
  const banned = user.status === "DISABLED";

  return (
    <li className="rounded-lg border border-emerald-900/10 bg-white/80 px-3 py-3">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="font-semibold text-emerald-950">{user.name}</span>{" "}
          · {user.role} · {user.status}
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
        </div>
      </div>

      {editing && (
        <ActionForm
          action={adminUpdatePlayerProfileAction}
          className="mt-2 grid gap-2 border-t border-emerald-900/10 pt-3 sm:grid-cols-2"
        >
          <input type="hidden" name="userId" value={user.id} />
          <label className="block text-xs text-emerald-950/70">
            Playing name
            <input
              name="name"
              required
              defaultValue={user.name}
              className="mt-0.5 w-full"
            />
          </label>
          <label className="block text-xs text-emerald-950/70">
            Email
            <input
              name="email"
              type="email"
              required
              defaultValue={user.email}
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
              defaultValue={user.whatsapp || user.phone || ""}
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
            (HNA) membership number
            <input
              name="hnaMembershipNumber"
              autoComplete="off"
              placeholder="Optional"
              defaultValue={user.hnaMembershipNumber || ""}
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
