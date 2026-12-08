"use client";
import { GoogleLogo, UserCircle } from "@phosphor-icons/react";
import { useState } from "react";
import { auth } from "@/lib/firebase";
import { GOOGLE_SIGNIN, useGoogleSignIn } from "./account";
import { useAuth } from "./providers";
import { Button, Input, Sheet } from "./ui";

/** First-run prompt: pick a name and go as a guest, or continue with Google. */
export function NameDialog({ open, onClose, onDone, initial = "" }: { open: boolean; onClose: () => void; onDone: (name: string) => void | Promise<void>; initial?: string }) {
  const { user } = useAuth();
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const google = useGoogleSignIn();
  const guest = user?.isAnonymous ?? true;

  async function finish(n: string) {
    setBusy(true);
    try {
      await onDone(n);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="What should your trip-mates call you?"
      description="Your name is only shown to people on your trips."
      footer={
        <div className="space-y-2">
          <Button full loading={busy} disabled={!name.trim()} onClick={() => finish(name.trim())}>
            {guest ? (
              <>
                <UserCircle size={18} weight="fill" /> Enter as guest
              </>
            ) : (
              "Continue"
            )}
          </Button>
          {guest && GOOGLE_SIGNIN && (
            <Button
              full
              variant="secondary"
              loading={google.busy}
              onClick={async () => {
                if (!(await google.run())) return;
                const n = name.trim() || auth().currentUser?.displayName?.trim() || "";
                if (n) await finish(n);
              }}
            >
              <GoogleLogo size={18} weight="bold" /> Continue with Google
            </Button>
          )}
        </div>
      }
    >
      <Input
        autoFocus
        placeholder="e.g. Aman"
        value={name}
        maxLength={40}
        onChange={(e) => setName(e.target.value)}
        aria-label="Your name"
        onKeyDown={(e) => e.key === "Enter" && name.trim() && finish(name.trim())}
      />
      {guest && (
        <p className="mt-3 text-sm text-ink-3">
          <b className="text-ink-2">Guest</b> means no sign-up and no password: your trips live on this device.{GOOGLE_SIGNIN && " Continue with Google to open them on any phone or laptop."}
        </p>
      )}
    </Sheet>
  );
}
