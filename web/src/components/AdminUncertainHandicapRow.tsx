"use client";

import { useState } from "react";
import Link from "next/link";
import { updatePlayerCell } from "@/actions/booking";
import { updatePlaceHandicapIndex } from "@/actions/handicaps";
import { PlayerNameCombobox } from "@/components/PlayerNameCombobox";
import { formatHandicapIndex } from "@/lib/handicap";

export function AdminUncertainHandicapRow({
  placeId,
  dayId,
  dayTitle,
  dateLabel,
  timeLabel,
  teeNumber,
  playerName,
  handicapIndex,
  reason,
}: {
  placeId: string;
  dayId: string;
  dayTitle: string;
  dateLabel: string;
  timeLabel: string;
  teeNumber: number;
  playerName: string;
  handicapIndex: number | null;
  reason: string;
}) {
  const [name, setName] = useState(playerName);
  const [hi, setHi] = useState(
    handicapIndex == null ? "" : formatHandicapIndex(handicapIndex),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function saveName() {
    setPending(true);
    setError(null);
    const res = await updatePlayerCell(placeId, name);
    setPending(false);
    if (!res.ok) setError(res.error);
    else window.location.reload();
  }

  async function saveIndex() {
    setPending(true);
    setError(null);
    const res = await updatePlaceHandicapIndex(placeId, hi);
    setPending(false);
    if (!res.ok) setError(res.error);
    else window.location.reload();
  }

  return (
    <li className="admin-uncertain-hi-row">
      <div className="admin-uncertain-hi-meta">
        <Link href={`/admin/days/${dayId}`} className="font-semibold text-emerald-950">
          {playerName}
        </Link>
        <p className="text-emerald-950/70">
          {dateLabel} · {timeLabel} · Tee {teeNumber} · {dayTitle}
        </p>
        <p className="text-emerald-950/80">{reason}</p>
        {handicapIndex != null ? (
          <p className="text-emerald-950/70">
            Current HI {formatHandicapIndex(handicapIndex)}
          </p>
        ) : null}
      </div>
      <div className="admin-uncertain-hi-actions">
        <label>
          Name
          <PlayerNameCombobox
            value={name}
            onChange={setName}
            ariaLabel={`Correct name for ${playerName}`}
            disabled={pending}
            autoOpen={false}
          />
        </label>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={pending || name.trim() === playerName}
          onClick={() => void saveName()}
        >
          Save name
        </button>
        <label>
          Handicap index
          <input
            value={hi}
            onChange={(e) => setHi(e.target.value)}
            inputMode="decimal"
            placeholder="12.6"
            aria-label={`Handicap index for ${playerName}`}
            disabled={pending}
          />
        </label>
        <button
          type="button"
          className="btn"
          disabled={pending || !hi.trim()}
          onClick={() => void saveIndex()}
        >
          Save HI
        </button>
      </div>
      {error ? <p className="text-sm text-red-800">{error}</p> : null}
    </li>
  );
}
