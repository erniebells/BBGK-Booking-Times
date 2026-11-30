"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/actions/auth";

export function MobileBottomNav({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname() ?? "/";
  if (!signedIn) return null;

  const bookActive =
    pathname === "/days" || pathname.startsWith("/days/");
  const bookingsActive = pathname.startsWith("/bookings");

  return (
    <nav className="mobile-bottom-nav" aria-label="Primary">
      <Link
        href="/days"
        className={`mobile-nav-item ${bookActive ? "is-active" : ""}`}
      >
        <span className="mobile-nav-label">Book</span>
      </Link>
      <Link
        href="/bookings"
        className={`mobile-nav-item ${bookingsActive ? "is-active" : ""}`}
      >
        <span className="mobile-nav-label">My Bookings</span>
      </Link>
      <form action={logoutAction} className="mobile-nav-item-form">
        <button type="submit" className="mobile-nav-item">
          <span className="mobile-nav-label">Logout</span>
        </button>
      </form>
    </nav>
  );
}
