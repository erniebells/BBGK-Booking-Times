"use client";

import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  bookPlayerCell,
  clearPlayerCell,
  finishBookingNotify,
  updatePlayerCell,
} from "@/actions/booking";
import { FormMessage } from "@/components/ActionForm";
import { ShareWhatsAppButton } from "@/components/ShareWhatsAppButton";
import { useTeeSheetLiveRefresh } from "@/hooks/useTeeSheetLiveRefresh";
import { bookingShareMessage } from "@/lib/public-url";
import {
  findDuplicatePlayerNameKeys,
  normalizePlayerNameKey,
} from "@/lib/player-name";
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
  /** Booking owner — members may edit/clear only their own. */
  ownerId?: string;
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
  clubName,
  dateLabel,
  sponsor,
  formatLabel,
  notes,
  showTeeColumn,
  slots,
  canBook,
  isAdmin,
  currentUserId,
  defaultPlayerName,
  viewOnlyReason,
  memberChangesOpen = true,
}: {
  dayId: string;
  /** Sheet name (admin label); not shown in the public header stack. */
  dayTitle: string;
  clubName: string;
  dateLabel: string;
  sponsor: string | null;
  formatLabel: string | null;
  notes?: string | null;
  showTeeColumn: boolean;
  slots: SlotRow[];
  canBook: boolean;
  isAdmin: boolean;
  /** Signed-in user — used to show edit/clear only on own bookings. */
  currentUserId?: string | null;
  /** Prefill for empty-cell book; leave blank so any name can be entered. */
  defaultPlayerName?: string;
  viewOnlyReason?: string | null;
  /**
   * Server-computed: members may still change/delete own names
   * (before 17:00 the day before this sheet's date). Admin ignores this.
   */
  memberChangesOpen?: boolean;
}) {
  const [pauseRefresh, setPauseRefresh] = useState(false);
  const pauseCountRef = useRef(0);
  const setBookFormPaused = useCallback((paused: boolean) => {
    pauseCountRef.current = Math.max(
      0,
      pauseCountRef.current + (paused ? 1 : -1),
    );
    setPauseRefresh(pauseCountRef.current > 0);
  }, []);
  // Soft-refresh so other phones/tabs see new bookings without a full reload.
  useTeeSheetLiveRefresh({ paused: pauseRefresh });

  const playerCount = slots.reduce((sum, s) => sum + s.places.length, 0);
  const capacity = slots.reduce((sum, s) => sum + s.capacity, 0);
  const sponsorText = sponsor?.trim() || "";
  const formatText = formatLabel?.trim() || "";
  const notesText = notes?.trim() || "";
  const allPlaces = slots.flatMap((s) => s.places);
  const duplicateNames = findDuplicatePlayerNameKeys(allPlaces);

  return (
    <div className="card-stack">
      {/* v5 share/print: logo left of date; Sponsored by; bare format/notes */}
      <header className="teesheet-day-header" aria-label={dayTitle}>
        <div className="teesheet-day-date-row">
          <ClubLogoMark clubName={clubName} />
          <h1 className="teesheet-day-date">{dateLabel}</h1>
        </div>
        {sponsorText ? (
          <p className="teesheet-day-sponsor">Sponsored by: {sponsorText}</p>
        ) : null}
        {formatText ? (
          <p className="teesheet-day-detail">{formatText}</p>
        ) : null}
        {notesText ? (
          <p className="teesheet-day-detail">{notesText}</p>
        ) : null}
      </header>

      <div className="teesheet-sponsor-bar">
        <span>
          <strong>Players</strong>: {playerCount}/{capacity}
        </span>
      </div>

      {viewOnlyReason && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {viewOnlyReason}
        </p>
      )}

      {!isAdmin ? (
        <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
          You may book up to 8 players on this day. You can change or delete
          names you booked until 17:00 the day before this tee sheet. You cannot
          change anyone else&apos;s names or anything else on the sheet.
        </p>
      ) : null}

      {duplicateNames.size > 0 ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          Duplicate: the same player name appears more than once on this sheet
          (highlighted in red). Members cannot book a duplicate name; existing
          duplicates stay marked until cleared.
        </p>
      ) : null}

      {(canBook || isAdmin) && (
        <SendSheetBar dayId={dayId} />
      )}

      {/* Yellow TIME/TEE/Player table; phones swipe this wrap (overflow-x). */}
      <p className="teesheet-scroll-hint md:hidden">
        Swipe sideways to see all player columns.
      </p>
      <div className="teesheet-wrap" data-teesheet-scroll>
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
                    const isDouble = place
                      ? duplicateNames.has(
                          normalizePlayerNameKey(place.playerName),
                        )
                      : false;
                    return (
                      <td
                        key={pos}
                        className={`teesheet-cell${isDouble ? " teesheet-cell-double" : ""}`}
                      >
                        {place ? (
                          <FilledCell
                            name={place.playerName}
                            placeId={place.id}
                            canManage={
                              isAdmin ||
                              (memberChangesOpen &&
                                !!currentUserId &&
                                place.ownerId === currentUserId)
                            }
                            doubleBooked={isDouble}
                            onBookFormPaused={setBookFormPaused}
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
                            onBookFormPaused={setBookFormPaused}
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

/** Club crest from /public/logo.png — hidden if the asset is missing. */
function ClubLogoMark({ clubName }: { clubName: string }) {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static public asset with onError fallback
    <img
      src="/logo.png"
      alt={`${clubName} logo`}
      width={56}
      height={56}
      className="teesheet-day-logo"
      onError={() => setVisible(false)}
    />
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
  canManage,
  doubleBooked,
  onBookFormPaused,
}: {
  name: string;
  placeId: string;
  canManage: boolean;
  doubleBooked?: boolean;
  onBookFormPaused?: (paused: boolean) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) return;
    onBookFormPaused?.(true);
    return () => onBookFormPaused?.(false);
  }, [editing, onBookFormPaused]);

  if (editing && canManage) {
    return (
      <div className="teesheet-book-form">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label="Edit player name"
          disabled={pending}
        />
        {error ? (
          <span className="block text-xs text-red-700">{error}</span>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn tap-target"
            disabled={pending}
            onClick={async () => {
              setPending(true);
              setError(null);
              const res = await updatePlayerCell(placeId, draft);
              setPending(false);
              if (!res.ok) setError(res.error);
              else window.location.reload();
            }}
          >
            {pending ? "…" : "Save"}
          </button>
          <button
            type="button"
            className="btn btn-secondary tap-target"
            disabled={pending}
            onClick={() => {
              setEditing(false);
              setDraft(name);
              setError(null);
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`teesheet-filled${doubleBooked ? " teesheet-filled-double" : ""}`}
      title={
        doubleBooked
          ? "Duplicate — same name appears more than once on this sheet"
          : undefined
      }
    >
      <span>{name}</span>
      {doubleBooked ? (
        <span className="teesheet-double-badge" aria-label="Duplicate">
          duplicate
        </span>
      ) : null}
      {canManage ? (
        <>
          <button
            type="button"
            className="teesheet-clear"
            disabled={pending}
            onClick={() => {
              setDraft(name);
              setEditing(true);
              setError(null);
            }}
          >
            edit
          </button>
          <ClearButton placeId={placeId} />
        </>
      ) : null}
      {error ? (
        <span className="block text-xs text-red-700">{error}</span>
      ) : null}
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
          const res = await clearPlayerCell(placeId);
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
  onBookFormPaused,
}: {
  dayId: string;
  slotId: string;
  position: number;
  defaultName: string;
  dateLabel?: string;
  timeLabel?: string;
  teeLabel?: string;
  /** Pause live refresh while typing a name so the form is not remounted mid-entry. */
  onBookFormPaused?: (paused: boolean) => void;
}) {
  // Hooks must run unconditionally (no early returns above this block).
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [bookState, bookAction, booking] = useActionState(bookPlayerCell, null);
  const [finishState, finishAction, finishing] = useActionState(
    finishBookingNotify,
    null,
  );

  const booked = Boolean(bookState && bookState.ok);
  const finished = Boolean(finishState && finishState.ok);

  useEffect(() => {
    if (bookState?.ok && bookState.message) {
      rememberNotifyFlash(bookState.message);
      // Pull filled cells (and other clients' updates) without a hard reload.
      router.refresh();
    }
  }, [bookState, router]);

  // Pause polling only while the name form is open (not after success UI).
  useEffect(() => {
    if (!(open && !booked)) return;
    onBookFormPaused?.(true);
    return () => onBookFormPaused?.(false);
  }, [open, booked, onBookFormPaused]);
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
    return (
      <button
        type="button"
        className="teesheet-book"
        onClick={() => setOpen(true)}
      >
        Book
      </button>
    );
  }

  return (
    <div className="teesheet-book-form">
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
