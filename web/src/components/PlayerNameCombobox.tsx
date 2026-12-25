"use client";

import { useEffect, useId, useRef, useState } from "react";

type PlayerSuggestion = {
  name: string;
  kind: "member" | "regular" | "guest";
};

const KIND_LABEL: Record<PlayerSuggestion["kind"], string> = {
  member: "Member",
  regular: "Regular",
  guest: "Guest",
};

export function PlayerNameCombobox({
  name,
  defaultValue = "",
  value,
  onChange,
  required,
  disabled,
  placeholder = "Nickname or playing name",
  ariaLabel,
  autoOpen = true,
}: {
  name?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel: string;
  autoOpen?: boolean;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [inner, setInner] = useState(defaultValue);
  const text = value ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [players, setPlayers] = useState<PlayerSuggestion[]>([]);
  const [box, setBox] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  function setText(next: string) {
    if (value == null) setInner(next);
    onChange?.(next);
  }

  useEffect(() => {
    const q = text.trim();
    if (q.length < 2) {
      setPlayers([]);
      setOpen(false);
      return;
    }
    const handle = window.setTimeout(async () => {
      const res = await fetch(`/api/players?q=${encodeURIComponent(q)}`);
      if (!res.ok) return;
      const data = (await res.json()) as { players?: PlayerSuggestion[] };
      const next = data.players ?? [];
      setPlayers(next);
      setActive(0);
      setOpen(autoOpen && next.length > 0);
    }, 120);
    return () => window.clearTimeout(handle);
  }, [text, autoOpen]);

  useEffect(() => {
    if (!open || !inputRef.current) return;
    const measure = () => {
      if (!inputRef.current) return;
      const rect = inputRef.current.getBoundingClientRect();
      const height = listRef.current?.getBoundingClientRect().height ?? 0;
      setBox({
        top: rect.bottom + 4,
        left: rect.left,
        width: Math.max(rect.width, 220),
        height,
      });
    };
    measure();
    const frame = window.requestAnimationFrame(measure);
    return () => window.cancelAnimationFrame(frame);
  }, [open, text, players.length]);

  function pick(player: PlayerSuggestion) {
    setText(player.name);
    setOpen(false);
  }

  return (
    <div className="player-combobox">
      <input
        ref={inputRef}
        name={name}
        value={text}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        role="combobox"
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        autoComplete="off"
        onChange={(e) => setText(e.target.value)}
        onFocus={() => {
          if (players.length > 0) setOpen(true);
        }}
        onBlur={() => {
          window.setTimeout(() => setOpen(false), 120);
        }}
        onKeyDown={(e) => {
          if (!open || players.length === 0) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => (i + 1) % players.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => (i - 1 + players.length) % players.length);
          } else if (e.key === "Enter" && players[active]) {
            e.preventDefault();
            pick(players[active]!);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open ? (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          className="player-combobox-list"
          style={
            box
              ? { top: box.top, left: box.left, width: box.width }
              : { visibility: "hidden" }
          }
        >
          {players.map((player, index) => (
            <li key={`${player.kind}-${player.name}`}>
              <button
                type="button"
                role="option"
                aria-selected={index === active}
                className={
                  index === active
                    ? "player-combobox-option is-active"
                    : "player-combobox-option"
                }
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(player)}
              >
                <span>{player.name}</span>
                <span className="player-combobox-kind">{KIND_LABEL[player.kind]}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {open && box?.height ? (
        <div aria-hidden="true" style={{ height: box.height + 4 }} />
      ) : null}
    </div>
  );
}
