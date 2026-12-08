"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { touchPresence } from "@/lib/db";
import { useAuth } from "@/components/providers";
import { TripShell, TripShellSkeleton } from "@/components/trip-shell";
import { NotConfigured } from "@/components/not-configured";
import { EmptyState, Button } from "@/components/ui";
import { TripProvider, useLoaded, useTripData } from "@/lib/useTrip";
import { useActivityToasts, usePresenceToasts } from "@/components/live";
import { MapTrifold } from "@phosphor-icons/react";
import Link from "next/link";

export function TripLayoutClient({ children }: { children: React.ReactNode }) {
  const { tripId } = useParams<{ tripId: string }>();
  const { user, ready, error } = useAuth();
  const data = useTripData(tripId, user?.uid);
  const loaded = useLoaded(data, user?.uid);
  const [, force] = useState(0);
  const isMember = Boolean(loaded?.me);
  useActivityToasts(tripId, isMember ? user?.uid : undefined, data.members);
  usePresenceToasts(isMember ? data.members : undefined, user?.uid);
  useEffect(() => {
    if (!user || !isMember) return;
    touchPresence(tripId, user.uid);
    const t = setInterval(() => document.visibilityState === "visible" && touchPresence(tripId, user.uid), 45_000);
    const onVisible = () => document.visibilityState === "visible" && touchPresence(tripId, user.uid);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [tripId, user, isMember]);

  if (error === "not-configured") return <NotConfigured />;
  if (!ready || (user && data.status === "loading")) return <TripShellSkeleton />;
  if (data.status === "not-found" || (loaded && !loaded.me)) {
    return (
      <main className="grid min-h-dvh place-items-center">
        <EmptyState
          art={<MapTrifold size={64} weight="thin" />}
          title="This trip isn't open to you"
          action={
            <div className="flex gap-2">
              <Link href="/join">
                <Button variant="outline">Join with a code</Button>
              </Link>
              <Link href="/">
                <Button>Your trips</Button>
              </Link>
            </div>
          }
        >
          Either the link is wrong or you haven&apos;t joined yet. Ask a trip-mate for the invite code.
        </EmptyState>
      </main>
    );
  }
  if (data.status === "error" || !loaded) {
    return (
      <main className="grid min-h-dvh place-items-center">
        <EmptyState title="Couldn't load this trip" action={<Button onClick={() => force((x) => x + 1)}>Try again</Button>}>
          {data.error ?? "Check your connection and try again. Your data is safe."}
        </EmptyState>
      </main>
    );
  }
  return (
    <TripProvider value={loaded}>
      <TripShell>{children}</TripShell>
    </TripProvider>
  );
}
