"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** How often to soft-refresh the tee sheet while the tab is visible. */
export const TEE_SHEET_POLL_MS = 10_000;

/**
 * Keep tee sheet Server Component data fresh for other clients' bookings.
 * Polls with router.refresh() while visible; pauses when document.hidden or
 * when `paused` (e.g. book form open). Also refreshes on visibility/pageshow/focus
 * so mobile Safari resumes after backgrounding.
 */
export function useTeeSheetLiveRefresh(options?: { paused?: boolean }) {
  const router = useRouter();
  const paused = options?.paused ?? false;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;

    const refresh = () => {
      if (pausedRef.current) return;
      if (typeof document !== "undefined" && document.hidden) return;
      router.refresh();
    };

    const stopPolling = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };

    const startPolling = () => {
      if (timer || typeof document === "undefined" || document.hidden) return;
      timer = setInterval(refresh, TEE_SHEET_POLL_MS);
    };

    const syncPolling = () => {
      if (typeof document !== "undefined" && document.hidden) stopPolling();
      else startPolling();
    };

    const onVisibility = () => {
      if (!document.hidden) refresh();
      syncPolling();
    };

    const onPageShow = () => refresh();
    const onFocus = () => refresh();

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("focus", onFocus);
    syncPolling();

    return () => {
      stopPolling();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("focus", onFocus);
    };
  }, [router]);
}
