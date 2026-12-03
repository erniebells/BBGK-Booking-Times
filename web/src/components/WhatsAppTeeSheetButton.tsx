"use client";

import { useState } from "react";
import type { TeeSheetJpegModel } from "@/lib/teesheet-jpeg-types";
import { downloadTeeSheetJpeg } from "@/lib/teesheet-jpeg-draw";

/**
 * Toolbar control: download a WhatsApp-friendly JPEG of the tee sheet.
 * Does not replace CSV Export — sits next to Edit.
 */
export function WhatsAppTeeSheetButton({
  dayId,
  className,
  compact = false,
  model: initialModel,
}: {
  dayId: string;
  className: string;
  compact?: boolean;
  /** When already loaded on the day page, skip the fetch. */
  model?: TeeSheetJpegModel | null;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setPending(true);
    setError(null);
    try {
      let model = initialModel ?? null;
      if (!model) {
        const res = await fetch(`/api/admin/days/${dayId}/teesheet-jpeg`, {
          credentials: "same-origin",
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(body?.error || "Could not load tee sheet.");
        }
        model = (await res.json()) as TeeSheetJpegModel;
      }
      await downloadTeeSheetJpeg(model);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-stretch gap-1">
      <button
        type="button"
        className={className}
        disabled={pending}
        onClick={onClick}
        title="Download WhatsApp-friendly tee sheet JPEG"
      >
        {pending
          ? compact
            ? "…"
            : "Preparing…"
          : compact
            ? "WhatsApp"
            : "WhatsApp JPEG"}
      </button>
      {error ? (
        <span className="max-w-[14rem] text-xs text-red-700">{error}</span>
      ) : null}
    </span>
  );
}
