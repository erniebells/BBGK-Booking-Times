import Link from "next/link";
import { logoutAction } from "@/actions/auth";
import { safeAuth } from "@/lib/safe-auth";
import { getClubSettings, resolveClubDisplayName } from "@/lib/club";
import { getAppVersionLabel } from "@/lib/app-version";

export async function SiteHeader() {
  const session = await safeAuth();
  const settings = await getClubSettings();
  const clubName = resolveClubDisplayName(settings.clubName);
  const versionLabel = getAppVersionLabel();
  return (
    <header className="site-header border-b border-emerald-900/15 bg-[#f3f6f1]/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-baseline gap-2">
          <Link
            href="/"
            className="font-display text-lg tracking-tight text-emerald-950 sm:text-xl"
          >
            {clubName}
          </Link>
          <span
            className="shrink-0 select-none text-[10px] font-medium uppercase tracking-wide text-emerald-950/35"
            title={`App version ${versionLabel}`}
            aria-label={`App version ${versionLabel}`}
          >
            {versionLabel}
          </span>
        </div>
        {/* Desktop / tablet nav — mobile uses sticky bottom nav */}
        <nav className="site-header-nav flex flex-wrap items-center gap-3 text-sm text-emerald-950/80">
          {session?.user ? (
            <>
              <Link href="/days" className="tap-target-inline hover:text-emerald-800">
                Tee sheets
              </Link>
              <Link
                href="/bookings"
                className="tap-target-inline hover:text-emerald-800"
              >
                My bookings
              </Link>
              {session.user.role === "ADMIN" && (
                <Link href="/admin" className="tap-target-inline hover:text-emerald-800">
                  Admin
                </Link>
              )}
              {session.user.role !== "ADMIN" && (
                <Link
                  href="/account/details"
                  className="tap-target-inline hover:text-emerald-800"
                >
                  My Details
                </Link>
              )}
              <Link href="/share" className="tap-target-inline hover:text-emerald-800">
                Share
              </Link>
              <form action={logoutAction} className="hidden sm:block">
                <button
                  type="submit"
                  className="tap-target-inline text-emerald-800 underline-offset-2 hover:underline"
                >
                  Sign out
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/share" className="tap-target-inline hover:text-emerald-800">
                Share
              </Link>
              <Link href="/login" className="tap-target-inline hover:text-emerald-800">
                Sign in
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
