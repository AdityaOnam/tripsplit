"use client";
import { GoogleLogo, SignOut, UserCircle } from "@phosphor-icons/react";
import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "./providers";
import { Button, cx } from "./ui";

/**
 * Accounts: everyone starts as a Guest (Firebase anonymous auth, no sign-up). A guest can
 * upgrade to Google at any time; the account is linked, so trips stay with them.
 *
 * Google sign-in is off unless NEXT_PUBLIC_GOOGLE_SIGNIN=1 (it also needs the Google provider enabled in
 * Firebase Auth). With it off the app is guest-only and no sign-in buttons are shown.
 */
export const GOOGLE_SIGNIN = process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === "1";

export function authMessage(e: unknown) {
  const code = (e as { code?: string }).code ?? "";
  if (code === "auth/operation-not-allowed" || code === "auth/configuration-not-found") return "Google sign-in isn't switched on for this app yet. You can keep going as a guest.";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "Sign-in window closed before it finished. You're still a guest.";
  if (code === "auth/unauthorized-domain") return "This domain isn't authorised for sign-in yet.";
  if (code === "auth/popup-blocked") return "Your browser blocked the sign-in popup.";
  return "Couldn't sign in. Try again, or keep going as a guest.";
}

export function useGoogleSignIn() {
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState(false);
  async function run(): Promise<boolean> {
    setBusy(true);
    try {
      await signInWithGoogle();
      return true;
    } catch (e) {
      toast.error(authMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { run, busy };
}

/** Small "Guest" pill. */
export function GuestBadge({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <span className={cx("inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-bold", dark ? "bg-white/15 text-white" : "bg-surface-2 text-ink-2", className)}>
      <UserCircle size={14} weight="fill" /> Guest
    </span>
  );
}

/** Header button: "Guest · Sign in" for guests, first name + sign out for Google users. */
export function AccountButton({ variant = "outline", size = "sm" }: { variant?: "outline" | "glass" | "light"; size?: "sm" | "md" }) {
  const { user, signOutUser } = useAuth();
  const google = useGoogleSignIn();
  if (!user) return null;
  if (user.isAnonymous && !GOOGLE_SIGNIN) return null;
  if (user.isAnonymous)
    return (
      <Button size={size} variant={variant} loading={google.busy} onClick={google.run} title="You're using TripSplit as a guest. Sign in with Google to open your trips on any device.">
        <UserCircle size={16} weight="fill" /> Guest
        <span className="opacity-50">·</span>
        <GoogleLogo size={14} weight="bold" /> Sign in
      </Button>
    );
  return (
    <Button
      size={size}
      variant={variant}
      title={`Signed in as ${user.email ?? user.displayName ?? "you"}. Click to sign out.`}
      onClick={async () => {
        if (!confirm("Sign out? You'll continue as a guest on this device.")) return;
        await signOutUser();
        toast("Signed out. You're a guest now.");
      }}
    >
      {user.photoURL ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={user.photoURL} alt="" className="h-5 w-5 rounded-full" referrerPolicy="no-referrer" />
      ) : (
        <SignOut size={16} />
      )}
      <span className="max-w-[9rem] truncate">{user.displayName?.split(" ")[0] ?? "Account"}</span>
    </Button>
  );
}

/** One line under a name field saying how you're signed in. */
export function GuestNote({ onGoogle }: { onGoogle?: (displayName: string | null) => void }) {
  const { user } = useAuth();
  const google = useGoogleSignIn();
  if (!user) return null;
  if (!user.isAnonymous) return <p className="mt-2 text-sm text-ink-3">Signed in with Google as {user.email ?? user.displayName}.</p>;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-ink-3">
      <GuestBadge />
      <span>Continuing as a guest on this device.</span>
      {GOOGLE_SIGNIN && (
        <button
          type="button"
          disabled={google.busy}
          onClick={async () => {
            if (await google.run()) onGoogle?.(null);
          }}
          className="font-bold text-sky hover:underline disabled:opacity-50"
        >
          Sign in with Google instead
        </button>
      )}
    </p>
  );
}

/** Settings card describing the account state. */
export function AccountCard() {
  const { user } = useAuth();
  const google = useGoogleSignIn();
  if (!user) return null;
  return (
    <div className="rounded-[20px] bg-surface p-5 shadow-[var(--shadow-float)]">
      <p className="flex items-center gap-2 font-bold text-ink">Account {user.isAnonymous && <GuestBadge />}</p>
      <p className="mt-1 text-sm text-ink-3">
        {user.isAnonymous
          ? GOOGLE_SIGNIN
            ? "You're a guest on this device: no sign-up, no password. Sign in with Google to keep your trips if you switch phones."
            : "You're a guest on this device: no sign-up, no password. Your trips are tied to this browser; others join with the invite code."
          : `Signed in with Google as ${user.email ?? user.displayName}.`}
      </p>
      <div className={cx("mt-3", user.isAnonymous && !GOOGLE_SIGNIN && "hidden")}>
        {user.isAnonymous ? (
          <Button size="sm" variant="secondary" loading={google.busy} onClick={google.run}>
            <GoogleLogo size={16} weight="bold" /> Sign in with Google
          </Button>
        ) : (
          <AccountButton />
        )}
      </div>
    </div>
  );
}
