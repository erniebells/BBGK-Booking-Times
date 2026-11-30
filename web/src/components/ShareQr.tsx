"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function ShareQr({ url }: { url: string }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(url, {
      width: 240,
      margin: 2,
      color: { dark: "#0a3d2e", light: "#ffffff" },
    })
      .then((d) => {
        if (!cancelled) setDataUrl(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "QR failed");
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (error) {
    return <p className="text-sm text-red-700">Could not build QR: {error}</p>;
  }
  if (!dataUrl) {
    return <p className="text-sm text-emerald-950/60">Preparing QR…</p>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={dataUrl}
      alt={`QR code for ${url}`}
      width={240}
      height={240}
      className="mx-auto rounded-lg border border-emerald-900/10 bg-white p-2"
    />
  );
}
