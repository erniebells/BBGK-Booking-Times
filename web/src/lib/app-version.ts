import { readFileSync } from "fs";
import { join } from "path";

/**
 * App version for the subtle UI badge.
 * Prefers NEXT_PUBLIC_APP_VERSION / APP_VERSION, else package.json version.
 */
export function getAppVersion(): string {
  const fromEnv = (
    process.env.NEXT_PUBLIC_APP_VERSION ||
    process.env.APP_VERSION ||
    ""
  ).trim();
  if (fromEnv) return fromEnv.replace(/^v/i, "");

  try {
    const raw = readFileSync(join(process.cwd(), "package.json"), "utf8");
    const pkg = JSON.parse(raw) as { version?: string };
    const v = String(pkg.version ?? "").trim();
    if (v) return v.replace(/^v/i, "");
  } catch {
    // fall through
  }
  return "0.0.0";
}

/** Display label, e.g. "v1.1.0". */
export function getAppVersionLabel(): string {
  return `v${getAppVersion()}`;
}
