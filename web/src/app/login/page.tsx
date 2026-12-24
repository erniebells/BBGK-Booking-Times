import { ActionForm } from "@/components/ActionForm";
import { loginAction } from "@/actions/auth";
import Link from "next/link";

function safeCallbackUrl(raw: string | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("://")) {
    return "";
  }
  return raw;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const params = await searchParams;
  const callbackUrl = safeCallbackUrl(params.callbackUrl);
  const urlError =
    params.error === "CredentialsSignin" || params.error === "credentials"
      ? "Sign-in failed. Check the steps below."
      : params.error
        ? "Sign in failed. Try again."
        : null;

  return (
    <div className="mx-auto max-w-md card-stack">
      <h1 className="font-display text-3xl text-emerald-950">Sign in</h1>

      <div className="rounded-xl border border-emerald-900/15 bg-white/80 p-4 text-sm text-emerald-950/80">
        <p className="font-semibold text-emerald-950">How to sign in</p>
        <ol className="mt-2 list-decimal space-y-2 pl-5">
          <li>
            <strong>First time:</strong> leave Email blank; enter the club
            password only (view-only until you complete My Details, including
            home club if you are a visitor).
          </li>
          <li>
            <strong>After My Details:</strong> your email + last 4 digits of
            your SA ID.
          </li>
        </ol>
      </div>

      {urlError && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          {urlError}
        </p>
      )}
      <ActionForm action={loginAction} className="card-stack">
        {callbackUrl ? (
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
        ) : null}
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            placeholder="Leave blank first visit, or your email"
          />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            placeholder="Club password or last 4 of SA ID"
          />
        </label>
        <label className="flex items-center gap-2 font-medium">
          <input type="checkbox" name="rememberMe" className="w-auto" />
          Remember me (30 days)
        </label>
        <button type="submit" className="btn tap-target w-full">
          Sign in
        </button>
      </ActionForm>
      <p className="text-xs text-emerald-950/50">
        First visit uses the club password from the club office. After My
        Details, sign in with your email and the last 4 digits of your SA ID.{" "}
        <Link href="/" className="underline">
          Home
        </Link>
      </p>
    </div>
  );
}
