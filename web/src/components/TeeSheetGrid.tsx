"use client";

import { useActionState, useEffect, useState } from "react";
import {
  bookPlayerCell,
  adminClearPlayerCell,
  finishBookingNotify,
} from "@/actions/booking";
import { FormMessage } from "@/components/ActionForm";
import { ShareWhatsAppButton } from "@/components/ShareWhatsAppButton";
import { bookingShareMessage } from "@/lib/public-url";
import { formatClubTime } from "@/lib/slots";

const NOTIFY_FLASH_KEY = "bbgk-last-sheet-notify";

function rememberNotifyFlash(message: string) {
  try {
    sessionStorage.setItem(
      NOTIFY_FLASH_KEY,
      JSON.stringify({ message, at: Date.now() }),
    );
  } catch {
    /* ignore */
  }
}

function readNotifyFlash(): string | null {
  try {
    const raw = sessionStorage.getItem(NOTIFY_FLASH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { message?: string; at?: number };
    if (!parsed.message) return null;
    // Keep for 10 minutes
    if (parsed.at && Date.now() - parsed.at > 10 * 60 * 1000) {
      sessionStorage.removeItem(NOTIFY_FLASH_KEY);
      return null;
    }
    return parsed.message;
  } catch {
    return null;
  }
}

type Place = {
  id: string;
  position: number;
  playerName: string;
};

type SlotRow = {
  id: string;
  startsAt: Date | string;
  teeNumber: number;
  capacity: number;
  places: Place[];
};

export function TeeSheetGrid({
  dayId,
  dayTitle,
  dateLabel,
  sponsor,
  formatLabel,
  notes,
  showTeeColumn,
  slots,
  canBook,
  isAdmin,
  defaultPlayerName,
  viewOnlyReason,
}: {
  dayId: string;
  dayTitle: string;
  dateLabel: string;
  sponsor: string | null;
  formatLabel: string | null;
  notes?: string | null;
  showTeeColumn: boolean;
  slots: SlotRow[];
  canBook: boolean;
  isAdmin: boolean;
  /** Prefill for empty-cell book; leave blank so any name can be entered. */
  defaultPlayerName?: string;
  viewOnlyReason?: string | null;
}) {
  const playerCount = slots.reduce((sum, s) => sum + s.places.length, 0);
  const capacity = slots.reduce((sum, s) => sum + s.capacity, 0);
  const notesText = notes?.trim() || "";

  return (
    <div className="card-stack">
      <div>
        <h1 className="font-display text-3xl text-emerald-950 sm:text-4xl">
          {dateLabel}
        </h1>
        <p className="mt-1 text-sm text-emerald-950/70">
          <span className="font-semibold text-emerald-950">{dayTitle}</span>
          {formatLabel ? (
            <>
              {" · "}
              <span>Format of play: {formatLabel}</span>
            </>
          ) : null}
          {notesText ? (
            <>
              {" · "}
              <span>Notes: {notesText}</span>
            </>
          ) : null}
        </p>
      </div>

      <div className="teesheet-sponsor-bar">
        <span>
          <strong>Sponsor</strong>
          {sponsor ? `: ${sponsor}` : ""}
        </span>
        <span>
          <strong>Players</strong>: {playerCount}/{capacity}
        </span>
      </div>

      {viewOnlyReason && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {viewOnlyReason}
        </p>
      )}

      {(canBook || isAdmin) && (
        <SendSheetBar dayId={dayId} />
      )}

      {/* Mobile: card list — desktop keeps table */}
      <div className="teesheet-cards md:hidden">
        {slots.map((slot) => {
          const startsAt =
            typeof slot.startsAt === "string"
              ? new Date(slot.startsAt)
              : slot.startsAt;
          const time = formatClubTime(startsAt);
          const openSpots = Math.max(0, slot.capacity - slot.places.length);
          const firstOpen = [1, 2, 3, 4].find(
            (pos) => !slot.places.some((p) => p.position === pos),
          );
          return (
            <article key={slot.id} className="teesheet-card">
              <div className="teesheet-card-top">
                <div>
                  <p className="teesheet-card-time">{time}</p>
                  <p className="teesheet-card-meta">
                    {showTeeColumn ? `Tee ${slot.teeNumber}` : "Course"}
                    {" · "}
                    {openSpots} open
                  </p>
                </div>
                {canBook && firstOpen ? (
                  <EmptyCellBook
                    dayId={dayId}
                    slotId={slot.id}
                    position={firstOpen}
                    defaultName={defaultPlayerName ?? ""}
                    dateLabel={dateLabel}
                    timeLabel={time}
                    teeLabel={showTeeColumn ? `Tee ${slot.teeNumber}` : undefined}
                    compact
                  />
                ) : !canBook ? (
                  <span className="text-sm text-emerald-950/50">View only</span>
                ) : (
                  <span className="text-sm font-semibold text-emerald-900">
                    Full
                  </span>
                )}
              </div>
              <ul className="teesheet-card-players">
                {[1, 2, 3, 4].map((pos) => {
                  const place = slot.places.find((p) => p.position === pos);
                  return (
                    <li key={pos}>
                      <span className="text-emerald-900/50">P{pos}</span>{" "}
                      {place ? (
                        <>
                          {place.playerName}
                          {isAdmin ? (
                            <>
                              {" "}
                              <ClearButton placeId={place.id} />
                            </>
                          ) : null}
                        </>
                      ) : canBook ? (
                        <EmptyCellBook
                          dayId={dayId}
                          slotId={slot.id}
                          position={pos}
                          defaultName={defaultPlayerName ?? ""}
                          dateLabel={dateLabel}
                          timeLabel={time}
                          teeLabel={
                            showTeeColumn ? `Tee ${slot.teeNumber}` : undefined
                          }
                          inline
                        />
                      ) : (
                        <span className="teesheet-empty">Open</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </article>
          );
        })}
      </div>

      <div className="teesheet-wrap hidden md:block">
        <table className="teesheet-table">
          <thead>
            <tr>
              <th>TIME</th>
              {showTeeColumn && <th>TEE</th>}
              <th>Player 1</th>
              <th>Player 2</th>
              <th>Player 3</th>
              <th>Player 4</th>
            </tr>
          </thead>
          <tbody>
            {slots.map((slot) => {
              const startsAt =
                typeof slot.startsAt === "string"
                  ? new Date(slot.startsAt)
                  : slot.startsAt;
              const time = formatClubTime(startsAt);
              return (
              <tr key={slot.id}>
                <td className="teesheet-time">{time}</td>
                {showTeeColumn && (
                  <td className="teesheet-tee">{slot.teeNumber}</td>
                )}
                {Array.from({ length: 4 }, (_, i) => {
                  const pos = i + 1;
                  const place = slot.places.find((p) => p.position === pos);
                  return (
                    <td key={pos} className="teesheet-cell">
                      {place ? (
                        <FilledCell
                          name={place.playerName}
                          placeId={place.id}
                          isAdmin={isAdmin}
                        />
                      ) : canBook ? (
                        <EmptyCellBook
                          dayId={dayId}
                          slotId={slot.id}
                          position={pos}
                          defaultName={defaultPlayerName ?? ""}
                          dateLabel={dateLabel}
                          timeLabel={time}
                          teeLabel={
                            showTeeColumn ? `Tee ${slot.teeNumber}` : undefined
                          }
                        />
                      ) : (
                        <span className="teesheet-empty">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Sheet-level resend + lasting notify status (survives cell remount). */
function SendSheetBar({ dayId }: { dayId: string }) {
  const [state, action, pending] = useActionState(finishBookingNotify, null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    setFlash(readNotifyFlash());
  }, []);

  useEffect(() => {
    if (state?.ok && state.message) {
      rememberNotifyFlash(state.message);
      setFlash(state.message);
    } else if (state && !state.ok) {
      rememberNotifyFlash(state.error);
      setFlash(state.error);
    }
  }, [state]);

  return (
    <div className="grid gap-2 rounded-lg border border-emerald-900/10 bg-white/80 px-3 py-2 text-sm">
      <form action={action} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="dayId" value={dayId} />
        <button type="submit" className="btn btn-secondary" disabled={pending}>
          {pending ? "Sending…" : "Finished — email / WhatsApp me this sheet"}
        </button>
      </form>
      <FormMessage result={state} />
      {!state && flash ? (
        <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {flash}
        </p>
      ) : null}
    </div>
  );
}

function FilledCell({
  name,
  placeId,
  isAdmin,
}: {
  name: string;
  placeId: string;
  isAdmin: boolean;
}) {
  return (
    <div className="teesheet-filled">
      <span>{name}</span>
      {isAdmin ? <ClearButton placeId={placeId} /> : null}
    </div>
  );
}

function ClearButton({ placeId }: { placeId: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="teesheet-clear"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setError(null);
          const res = await adminClearPlayerCell(placeId);
          setPending(false);
          if (!res.ok) setError(res.error);
          else window.location.reload();
        }}
      >
        clear
      </button>
      {error && <span className="block text-xs text-red-700">{error}</span>}
    </>
  );
}

function EmptyCellBook({
  dayId,
  slotId,
  position,
  defaultName,
  dateLabel,
  timeLabel,
  teeLabel,
  compact,
  inline,
}: {
  dayId: string;
  slotId: string;
  position: number;
  defaultName: string;
  dateLabel?: string;
  timeLabel?: string;
  teeLabel?: string;
  /** Large Book button for card header */
  compact?: boolean;
  /** Inline “Book” text for a seat row */
  inline?: boolean;
}) {
  // Hooks must run unconditionally (no early returns above this block).
  const [open, setOpen] = useState(false);
  const [bookState, bookAction, booking] = useActionState(bookPlayerCell, null);
  const [finishState, finishAction, finishing] = useActionState(
    finishBookingNotify,
    null,
  );

  useEffect(() => {
    if (bookState?.ok && bookState.message) {
      rememberNotifyFlash(bookState.message);
    }
  }, [bookState]);

  const booked = Boolean(bookState && bookState.ok);
  const finished = Boolean(finishState && finishState.ok);
  const shareText =
    booked && dateLabel && timeLabel
      ? bookingShareMessage({
          dateLabel,
          timeLabel,
          teeLabel,
          players: `Player ${position} booked`,
        })
      : null;

  if (!open) {
    if (inline) {
      return (
        <button
          type="button"
          className="teesheet-book-inline"
          onClick={() => setOpen(true)}
        >
          Book
        </button>
      );
    }
    return (
      <button
        type="button"
        className={compact ? "btn tap-target teesheet-card-book" : "teesheet-book"}
        onClick={() => setOpen(true)}
      >
        Book
      </button>
    );
  }

  return (
    <div className={`teesheet-book-form ${compact || inline ? "teesheet-book-form-wide" : ""}`}>
      {!booked ? (
        <form action={bookAction}>
          <input type="hidden" name="slotId" value={slotId} />
          <input type="hidden" name="position" value={position} />
          <FormMessage result={bookState} />
          <input
            name="playerName"
            defaultValue={defaultName}
            placeholder="Any player name"
            required
            aria-label={`Player ${position} name`}
          />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn tap-target" disabled={booking}>
              {booking ? "…" : "OK"}
            </button>
            <button
              type="button"
              className="btn btn-secondary tap-target"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="grid gap-2">
          <FormMessage result={bookState} />
          <FormMessage result={finishState} />
          {shareText ? (
            <ShareWhatsAppButton
              text={shareText}
              label="Share booking on WhatsApp"
              className="btn tap-target w-full"
            />
          ) : null}
          <p className="text-xs text-emerald-950/70">
            Notify status is also kept above the sheet (Finished bar).
          </p>
          {!finished ? (
            <form action={finishAction}>
              <input type="hidden" name="dayId" value={dayId} />
              <button type="submit" className="btn tap-target" disabled={finishing}>
                {finishing ? "Sending…" : "Finished"}
              </button>
            </form>
          ) : null}
          <button
            type="button"
            className="btn btn-secondary tap-target"
            onClick={() => window.location.reload()}
          >
            Refresh sheet
          </button>
        </div>
      )}
    </div>
  );
}
