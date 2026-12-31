"use client";

import {
  useActionState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  bookPlayerCell,
  clearPlayerCell,
  finishBookingNotify,
  updatePlayerCell,
} from "@/actions/booking";
import { updatePlaceHandicapIndex } from "@/actions/handicaps";
import { formatHandicapIndex, formatPhLabel } from "@/lib/handicap";
import { displayHandicapForSheet } from "@/lib/non-handicapped";
import { FormMessage } from "@/components/ActionForm";
import { PlayerNameCombobox } from "@/components/PlayerNameCombobox";
import type { TeeSheetNameChoice } from "@/lib/player-directory";
import { ShareWhatsAppButton } from "@/components/ShareWhatsAppButton";
import { useTeeSheetLiveRefresh } from "@/hooks/useTeeSheetLiveRefresh";
import { bookingShareMessage } from "@/lib/public-url";
import {
  findDuplicatePlayerNameKeys,
  normalizePlayerNameKey,
} from "@/lib/player-name";
import { formatClubTime } from "@/lib/slots";
import {
  sheetNameIsCustom,
  sheetShowsPlayingHandicaps,
} from "@/lib/playing-day-settings";
import {
  guestBookingFeeOptions,
  needsGuestFeeDropdown,
  type BookingFeeCatalog,
} from "@/lib/booking-fee-category";
import {
  SNAPSCAN_PAY_URL,
  bookingPayableAmountCents,
  playerPayableFeeRand,
  sheetFeeNote,
  sheetShowsBookerPayment,
  snapscanAmountCents,
  snapscanPayUrl,
  teeSheetBookedPaymentLabel,
} from "@/lib/booker-payment";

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
  /** Server-computed: this viewer may correct the name in the block. */
  canRename?: boolean;
  /** Server-computed: this viewer may clear this single place. */
  canClear?: boolean;
  handicapIndex?: number | null;
  playingHandicapYellow?: number | null;
  playingHandicapRed?: number | null;
  isVisitor?: boolean;
  nonHandicapped?: boolean;
  canFlagVisitor?: boolean;
  visitorFromOtherClub?: boolean;
  payCover?: string | null;
  payMethod?: string | null;
  payFeeNote?: string | null;
  paidAt?: Date | string | null;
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
  nameChoices = [],
  viewOnlyReason,
  entryFee = 0,
  paymentRequired = false,
  showPlayingHandicaps = true,
  teamPlayers = 4,
  handicapAllowance = 100,
  handicapAllowances = [100, 100, 100, 100],
  memberChangesOpen = true,
  bookingFeeCatalog = null,
  sheetClosed = false,
}: {
  dayId: string;
  /** Sheet name; shown as the larger heading when it differs from the date. */
  dayTitle: string;
  entryFee?: number;
  paymentRequired?: boolean;
  showPlayingHandicaps?: boolean;
  teamPlayers?: number;
  handicapAllowance?: number;
  handicapAllowances?: number[];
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
  nameChoices?: TeeSheetNameChoice[];
  viewOnlyReason?: string | null;
  /**
   * Server-computed: members may still change/delete own names
   * (before 17:00 the day before this sheet's date). Admin ignores this.
   */
  memberChangesOpen?: boolean;
  bookingFeeCatalog?: BookingFeeCatalog | null;
  /** Closed or cancelled sheets show empty cells as Closed. */
  sheetClosed?: boolean;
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
  const namedSheet = sheetNameIsCustom(dayTitle, dateLabel);
  const paymentOn = sheetShowsBookerPayment(paymentRequired);
  const playingHandicapsOn = sheetShowsPlayingHandicaps(showPlayingHandicaps);
  const feeNote = sheetFeeNote(sponsor, entryFee);
  const bookedPartyNames = currentUserId
    ? allPlaces
        .filter((place) => place.ownerId === currentUserId)
        .map((place) => place.playerName)
    : [];
  const openPlaces = Math.max(0, capacity - playerCount);
  const allowanceText =
    teamPlayers === 4
      ? handicapAllowances.map((n) => `${n}%`).join(" / ")
      : `${handicapAllowance}%`;

  return (
    <div className="card-stack">
      {/* Sheet name (when filled) and date on one line; then sponsor / format / notes */}
      <header className="teesheet-day-header" aria-label={dayTitle}>
        {namedSheet ? (
          <div className="teesheet-day-header-row">
            <h2 className="teesheet-day-sheet-name">{dayTitle}</h2>
            <div className="teesheet-day-date-row">
              <ClubLogoMark clubName={clubName} />
              <h3 className="teesheet-day-date teesheet-day-date-compact">
                {dateLabel}
              </h3>
            </div>
          </div>
        ) : (
          <div className="teesheet-day-date-row">
            <ClubLogoMark clubName={clubName} />
            <h1 className="teesheet-day-date">{dateLabel}</h1>
          </div>
        )}
        {sponsorText ? (
          <p className="teesheet-day-sponsor">Sponsored by: {sponsorText}</p>
        ) : null}
        {formatText ? (
          <p className="teesheet-day-detail">{formatText}</p>
        ) : null}
        {notesText ? (
          <p className="teesheet-day-detail">{notesText}</p>
        ) : null}
        <p className="teesheet-day-detail">
          SnapScan: {paymentRequired ? "Yes" : "No"}
          {` · Handicap allowance: ${allowanceText}`}
        </p>
      </header>

      <div className="teesheet-sponsor-bar">
        <span>
          <strong>Players</strong>: {playerCount}/{capacity}
        </span>
        <span>
          <strong>{openPlaces}</strong> of {capacity} places open
        </span>
      </div>
      <ul className="teesheet-legend" aria-label="Tee sheet colours">
        <li>
          <span className="teesheet-swatch teesheet-swatch-open" aria-hidden="true" />
          Open
        </li>
        <li>
          <span className="teesheet-swatch teesheet-swatch-booked" aria-hidden="true" />
          Booked
        </li>
        <li>
          <span className="teesheet-swatch teesheet-swatch-yours" aria-hidden="true" />
          Booked by you / your group
        </li>
        <li>
          <span className="teesheet-swatch teesheet-swatch-closed" aria-hidden="true" />
          Closed
        </li>
        {isAdmin ? (
          <li>
            <span className="teesheet-swatch teesheet-swatch-paid" aria-hidden="true" />
            Paid
          </li>
        ) : null}
      </ul>

      {viewOnlyReason && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {viewOnlyReason}
        </p>
      )}

      {!isAdmin ? (
        <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
          You may book up to 8 players on this day. You can change or delete
          names you booked until 17:00 the day before this tee sheet. You can
          also correct your own name in a block, or remove only your own name
          if somebody else booked you. You cannot change anyone else&apos;s
          names or anything else on the sheet.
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
              <th>Open</th>
            </tr>
          </thead>
          <tbody>
            {slots.map((slot) => {
              const startsAt =
                typeof slot.startsAt === "string"
                  ? new Date(slot.startsAt)
                  : slot.startsAt;
              const time = formatClubTime(startsAt);
              const rowOpen = Math.max(0, slot.capacity - slot.places.length);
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
                    const yours = Boolean(
                      place && currentUserId && place.ownerId === currentUserId,
                    );
                    const closedEmpty = !place && sheetClosed;
                    const stateClass = place
                      ? yours
                        ? " teesheet-cell-yours"
                        : " teesheet-cell-booked"
                      : closedEmpty
                        ? " teesheet-cell-closed"
                        : " teesheet-cell-open";
                    return (
                      <td
                        key={pos}
                        className={`teesheet-cell${stateClass}${isDouble ? " teesheet-cell-double" : ""}${place?.paidAt ? " teesheet-cell-paid" : ""}`}
                      >
                        {place ? (
                          <FilledCell
                            name={place.playerName}
                            stateLabel={yours ? "Your group" : "Booked"}
                            paid={Boolean(place.paidAt)}
                            placeId={place.id}
                            handicapIndex={place.handicapIndex ?? null}
                            playingHandicapYellow={
                              place.playingHandicapYellow ?? null
                            }
                            playingHandicapRed={place.playingHandicapRed ?? null}
                            showPlayingHandicaps={playingHandicapsOn}
                            isVisitor={Boolean(place.isVisitor)}
                            nonHandicapped={Boolean(place.nonHandicapped)}
                            canFlagVisitor={
                              isAdmin && Boolean(place.canFlagVisitor)
                            }
                            visitorFromOtherClub={Boolean(
                              place.visitorFromOtherClub,
                            )}
                            paymentLabel={
                              isAdmin ||
                              (!!currentUserId &&
                                place.ownerId === currentUserId)
                                ? teeSheetBookedPaymentLabel({
                                    payCover: place.payCover,
                                    payMethod: place.payMethod,
                                    payFeeNote: place.payFeeNote,
                                  })
                                : place.paidAt
                                  ? "Paid"
                                  : null
                            }
                            canManage={
                              isAdmin ||
                              (memberChangesOpen &&
                                !!currentUserId &&
                                place.ownerId === currentUserId)
                            }
                            canRename={
                              isAdmin ||
                              Boolean(place.canRename) ||
                              (memberChangesOpen &&
                                !!currentUserId &&
                                place.ownerId === currentUserId)
                            }
                            canClear={
                              isAdmin ||
                              Boolean(place.canClear) ||
                              (memberChangesOpen &&
                                !!currentUserId &&
                                place.ownerId === currentUserId)
                            }
                            nameChoices={nameChoices}
                            doubleBooked={isDouble}
                            onBookFormPaused={setBookFormPaused}
                          />
                        ) : canBook && !sheetClosed ? (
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
                            paymentOn={paymentOn}
                            feeNote={feeNote}
                            sponsor={sponsor}
                            entryFee={entryFee}
                            bookedPartyNames={bookedPartyNames}
                            bookingFeeCatalog={bookingFeeCatalog}
                            saturdayFees={!sponsor?.trim()}
                            onBookFormPaused={setBookFormPaused}
                          />
                        ) : (
                          <span className="teesheet-empty">
                            {closedEmpty ? "Closed" : "—"}
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td className="teesheet-open-count">
                    {rowOpen} open
                  </td>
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
  stateLabel,
  placeId,
  handicapIndex,
  playingHandicapYellow,
  playingHandicapRed,
  showPlayingHandicaps = true,
  isVisitor,
  nonHandicapped,
  canFlagVisitor,
  visitorFromOtherClub,
  paymentLabel,
  paid = false,
  canManage,
  canRename,
  canClear,
  nameChoices,
  doubleBooked,
  onBookFormPaused,
}: {
  name: string;
  stateLabel: string;
  placeId: string;
  handicapIndex: number | null;
  playingHandicapYellow: number | null;
  playingHandicapRed: number | null;
  showPlayingHandicaps?: boolean;
  isVisitor: boolean;
  nonHandicapped: boolean;
  canFlagVisitor: boolean;
  visitorFromOtherClub: boolean;
  paymentLabel?: string | null;
  paid?: boolean;
  canManage: boolean;
  canRename: boolean;
  canClear: boolean;
  nameChoices: TeeSheetNameChoice[];
  doubleBooked?: boolean;
  onBookFormPaused?: (paused: boolean) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [nameFilter, setNameFilter] = useState("");
  const listedName = nameChoices.some((choice) => choice.name === name)
    ? name
    : "";
  const [listedChoice, setListedChoice] = useState(listedName);
  const filteredChoices = useMemo(() => {
    const q = nameFilter.trim().toLowerCase();
    const matches = q
      ? nameChoices.filter((choice) => choice.name.toLowerCase().includes(q))
      : nameChoices;
    if (
      listedChoice &&
      !matches.some((choice) => choice.name === listedChoice)
    ) {
      const selected = nameChoices.find((choice) => choice.name === listedChoice);
      return selected ? [selected, ...matches] : matches;
    }
    return matches;
  }, [listedChoice, nameChoices, nameFilter]);
  const [hiDraft, setHiDraft] = useState(
    handicapIndex == null ? "" : formatHandicapIndex(handicapIndex),
  );
  const [visitorDraft, setVisitorDraft] = useState(
    visitorFromOtherClub || isVisitor,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = displayHandicapForSheet({
    handicapIndex,
    playingHandicapYellow,
    playingHandicapRed,
    nonHandicapped,
  });

  async function saveHandicapIndex() {
    setPending(true);
    setError(null);
    const res = await updatePlaceHandicapIndex(placeId, hiDraft);
    setPending(false);
    if (!res.ok) setError(res.error);
    else window.location.reload();
  }

  useEffect(() => {
    if (!editing) return;
    onBookFormPaused?.(true);
    return () => onBookFormPaused?.(false);
  }, [editing, onBookFormPaused]);

  if (editing && canRename) {
    return (
      <div className="teesheet-book-form">
        {nameChoices.length > 0 ? (
          <>
            <input
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
              placeholder="Type to find a member or regular"
              autoComplete="off"
              disabled={pending}
              aria-label="Find a member or regular"
            />
            <select
              value={listedChoice}
              disabled={pending}
              aria-label="Choose a member or regular"
              onChange={(e) => {
                const next = e.target.value;
                setListedChoice(next);
                if (next) setDraft(next);
              }}
            >
              <option value="">Choose a member or regular</option>
              {filteredChoices.map((choice) => (
                <option key={`${choice.kind}-${choice.name}`} value={choice.name}>
                  {choice.kind === "regular"
                    ? `${choice.name} · Regular`
                    : choice.name}
                </option>
              ))}
            </select>
          </>
        ) : null}
        <PlayerNameCombobox
          value={draft}
          onChange={setDraft}
          ariaLabel="Edit player name"
          disabled={pending}
        />
        {canFlagVisitor ? (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="w-auto"
              checked={visitorDraft}
              disabled={pending}
              onChange={(e) => setVisitorDraft(e.target.checked)}
            />
            Visitor from another club
          </label>
        ) : null}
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
              const res = await updatePlayerCell(
                placeId,
                draft,
                canFlagVisitor ? visitorDraft : undefined,
              );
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
              setNameFilter("");
              setListedChoice(listedName);
              setVisitorDraft(visitorFromOtherClub || isVisitor);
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
      className={`teesheet-filled${doubleBooked ? " teesheet-filled-double" : ""}${paid ? " teesheet-filled-paid" : ""}`}
      title={
        doubleBooked
          ? "Duplicate — same name appears more than once on this sheet"
          : undefined
      }
    >
      <span className="teesheet-player-name">
        {name}
        {isVisitor ? (
          <span className="teesheet-visitor-badge">Visitor</span>
        ) : null}
        <span className="teesheet-state-label">{stateLabel}</span>
        {paid ? <span className="teesheet-paid-tick">✓ Paid</span> : null}
      </span>
      <span className="teesheet-hcp-row">
        {canManage ? (
          <label className="teesheet-hi">
            HI
            <input
              className="teesheet-hi-input"
              value={hiDraft}
              onChange={(e) => setHiDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void saveHandicapIndex();
                }
              }}
              aria-label="Handicap index"
              inputMode="decimal"
              placeholder={nonHandicapped ? "10" : undefined}
              disabled={pending}
            />
          </label>
        ) : (
          <span className="teesheet-hi">
            HI {formatHandicapIndex(shown.handicapIndex)}
          </span>
        )}
        {sheetShowsPlayingHandicaps(showPlayingHandicaps) ? (
          <>
            <span className="teesheet-ph teesheet-ph-yellow">
              Y {formatPhLabel(shown.playingHandicapYellow)}
            </span>
            <span className="teesheet-ph teesheet-ph-red">
              R {formatPhLabel(shown.playingHandicapRed)}
            </span>
          </>
        ) : null}
      </span>
      {paymentLabel ? (
        <span className="block text-[10px] leading-tight text-emerald-950/70">
          {paymentLabel}
        </span>
      ) : null}
      {doubleBooked ? (
        <span className="teesheet-double-badge" aria-label="Duplicate">
          duplicate
        </span>
      ) : null}
      {canManage || canRename || canClear ? (
        <span className="teesheet-cell-actions">
          {canRename ? (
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
          ) : null}
          {canClear ? <ClearButton placeId={placeId} /> : null}
          {canManage ? (
            <button
              type="button"
              className="teesheet-clear"
              disabled={pending}
              onClick={() => void saveHandicapIndex()}
            >
              save
            </button>
          ) : null}
        </span>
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
  paymentOn = false,
  feeNote = "",
  sponsor = null,
  entryFee = 0,
  bookedPartyNames = [],
  bookingFeeCatalog = null,
  saturdayFees = false,
  onBookFormPaused,
}: {
  dayId: string;
  slotId: string;
  position: number;
  defaultName: string;
  dateLabel?: string;
  timeLabel?: string;
  teeLabel?: string;
  paymentOn?: boolean;
  feeNote?: string;
  sponsor?: string | null;
  entryFee?: number;
  bookedPartyNames?: string[];
  bookingFeeCatalog?: BookingFeeCatalog | null;
  saturdayFees?: boolean;
  /** Pause live refresh while typing a name so the form is not remounted mid-entry. */
  onBookFormPaused?: (paused: boolean) => void;
}) {
  const [payCover, setPayCover] = useState("self");
  const [payMethod, setPayMethod] = useState("club");
  const [playerName, setPlayerName] = useState(defaultName);
  const [isClubMember, setIsClubMember] = useState<boolean | null>(null);
  const [memberFeeRand, setMemberFeeRand] = useState<number | null>(null);
  const [feeCategory, setFeeCategory] = useState("GUEST");
  const guestOptions = guestBookingFeeOptions(bookingFeeCatalog ?? undefined);
  const selectedGuestFee =
    guestOptions.find((option) => option.code === feeCategory)?.feeRand ?? 170;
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
  const previewSelfFeeRand = saturdayFees
    ? isClubMember
      ? memberFeeRand
      : selectedGuestFee
    : playerPayableFeeRand({ sponsor, entryFee });
  const previewAmountCents = snapscanAmountCents({
    payableAmountCents: bookingPayableAmountCents({
      payCover,
      selfFeeRand: previewSelfFeeRand,
      partyFeeRands: Array.from(
        { length: bookedPartyNames.length + 1 },
        () => previewSelfFeeRand,
      ),
    }),
    feeNote,
  });
  const previewSnapscanHref = snapscanPayUrl({
    amountCents: previewAmountCents,
  });
  const confirmationAmountCents = snapscanAmountCents({
    payableAmountCents:
      bookState && bookState.ok && "amountCents" in bookState
        ? bookState.amountCents
        : previewAmountCents,
    feeNote,
  });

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

  useEffect(() => {
    if (!saturdayFees) return;
    const name = playerName.trim();
    if (name.length < 2) {
      setIsClubMember(null);
      setMemberFeeRand(null);
      return;
    }
    const handle = window.setTimeout(async () => {
      const res = await fetch(
        `/api/players/membership?name=${encodeURIComponent(name)}`,
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        isClubMember?: boolean;
        feeRand?: number;
      };
      setIsClubMember(Boolean(data.isClubMember));
      setMemberFeeRand(
        typeof data.feeRand === "number" ? data.feeRand : null,
      );
    }, 180);
    return () => window.clearTimeout(handle);
  }, [playerName, saturdayFees]);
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
        aria-label="Book this open place"
      >
        Open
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
          <PlayerNameCombobox
            name="playerName"
            defaultValue={defaultName}
            value={playerName}
            onChange={setPlayerName}
            placeholder="Nickname or playing name"
            required
            ariaLabel={`Player ${position} name`}
          />
          {saturdayFees && playerName.trim().length >= 2 ? (
            needsGuestFeeDropdown(isClubMember === true) && isClubMember === false ? (
              <label className="grid gap-1 text-xs font-semibold text-emerald-950">
                Fee category
                <select
                  name="feeCategory"
                  value={feeCategory}
                  onChange={(event) => setFeeCategory(event.target.value)}
                  className="text-sm"
                >
                  {guestOptions.map((option) => (
                    <option key={option.code} value={option.code}>
                      {option.label} · R{option.feeRand}
                    </option>
                  ))}
                </select>
                <span className="font-medium">Fee: R{selectedGuestFee}</span>
              </label>
            ) : isClubMember ? (
              <p className="m-0 text-xs text-emerald-950/70">
                Member fee{memberFeeRand != null ? `: R${memberFeeRand}` : ""}
              </p>
            ) : null
          ) : null}
          {saturdayFees && isClubMember === false ? null : saturdayFees ? (
            <input type="hidden" name="feeCategory" value="" />
          ) : null}
          {paymentOn ? (
            <div className="grid gap-2 text-xs text-emerald-950">
              <fieldset className="grid gap-1">
                <legend className="font-semibold">Who are you paying for?</legend>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="payCover"
                    value="self"
                    checked={payCover === "self"}
                    onChange={() => setPayCover("self")}
                    required
                    className="w-auto"
                  />
                  Pay for myself
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="payCover"
                    value="party"
                    checked={payCover === "party"}
                    onChange={() => setPayCover("party")}
                    className="w-auto"
                  />
                  Pay for the people I booked
                </label>
                {payCover === "party" && bookedPartyNames.length > 0 ? (
                  <p className="m-0 text-emerald-950/70">
                    Already booked: {bookedPartyNames.join(", ")}
                  </p>
                ) : null}
              </fieldset>
              <fieldset className="grid gap-1">
                <legend className="font-semibold">How will you pay?</legend>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="payMethod"
                    value="club"
                    checked={payMethod === "club"}
                    onChange={() => setPayMethod("club")}
                    required
                    className="w-auto"
                  />
                  Pay at the club
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="payMethod"
                    value="snapscan"
                    checked={payMethod === "snapscan"}
                    onChange={() => setPayMethod("snapscan")}
                    className="w-auto"
                  />
                  Pay via SnapScan
                </label>
              </fieldset>
              {payMethod === "snapscan" ? (
                <p className="m-0 text-emerald-950/70">
                  Pay via SnapScan:{" "}
                  <a
                    href={previewSnapscanHref || SNAPSCAN_PAY_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    {previewSnapscanHref || SNAPSCAN_PAY_URL}
                  </a>
                </p>
              ) : null}
            </div>
          ) : null}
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
          {payMethod === "snapscan" &&
          bookState &&
          bookState.ok &&
          "reference" in bookState &&
          bookState.reference ? (
            <p className="m-0 text-sm text-emerald-950">
              Pay this booking via SnapScan:{" "}
              <a
                href={snapscanPayUrl({
                  reference: bookState.reference,
                  amountCents: confirmationAmountCents,
                })}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                {snapscanPayUrl({
                  reference: bookState.reference,
                  amountCents: confirmationAmountCents,
                })}
              </a>
            </p>
          ) : null}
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
