"use client";

import { useEffect, useState } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "bbgk-install-dismissed";

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

export function InstallBanner() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [showIos, setShowIos] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      /* ignore */
    }

    const onBip = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener("beforeinstallprompt", onBip);

    if (isIos()) {
      setShowIos(true);
      setVisible(true);
    }

    return () => window.removeEventListener("beforeinstallprompt", onBip);
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  return (
    <div
      className="install-banner"
      role="region"
      aria-label="Install app"
    >
      <div className="install-banner-body">
        <p className="font-semibold text-emerald-950">Install BBGK Bookings</p>
        {showIos && !deferred ? (
          <p className="text-sm text-emerald-950/75">
            On iPhone: tap <strong>Share</strong> →{" "}
            <strong>Add to Home Screen</strong> to install this app.
          </p>
        ) : (
          <p className="text-sm text-emerald-950/75">
            Add to your home screen for quick tee-sheet access.
          </p>
        )}
      </div>
      <div className="install-banner-actions">
        {deferred ? (
          <button
            type="button"
            className="btn tap-target"
            onClick={async () => {
              await deferred.prompt();
              await deferred.userChoice;
              setDeferred(null);
              dismiss();
            }}
          >
            Install
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn-secondary tap-target"
          onClick={dismiss}
        >
          Not now
        </button>
      </div>
    </div>
  );
}
