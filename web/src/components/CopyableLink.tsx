"use client";

export function CopyableLink({ url }: { url: string }) {
  return (
    <label className="text-sm">
      Link
      <input
        readOnly
        value={url}
        className="mt-1 font-mono text-sm"
        onFocus={(e) => e.currentTarget.select()}
        onClick={(e) => e.currentTarget.select()}
      />
    </label>
  );
}
