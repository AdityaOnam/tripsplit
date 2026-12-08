"use client";
import { MapTrifold, Info } from "@phosphor-icons/react";
import { doc, getDoc } from "firebase/firestore";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/icons";
import { NotConfigured } from "@/components/not-configured";
import { GuestNote } from "@/components/account";
import { useAuth } from "@/components/providers";
import { Button, EmptyState, Input, Skeleton } from "@/components/ui";
import { PlaceImage } from "@/components/travel";
import { joinTrip, lookupJoinCode, type CodeInfo } from "@/lib/db";
import { diffDays, fmtDay, fmtRange, todayIn } from "@/lib/dates";
import { db } from "@/lib/firebase";

export function JoinClient() {
  const { code: raw } = useParams<{ code: string }>();
  const code = decodeURIComponent(raw).toUpperCase();
  const { user, ready, name: saved, setName, error } = useAuth();
  const router = useRouter();
  const [info, setInfo] = useState<CodeInfo | null | undefined>(undefined);
  const [name, setN] = useState(saved);
  const [busy, setBusy] = useState(false);

  useEffect(() => setN((n) => n || saved), [saved]);
  useEffect(() => {
    if (!user) return;
    lookupJoinCode(code)
      .then(async (i) => {
        if (!i) return setInfo(null);
        // Already a member? Go straight in.
        const mine = await getDoc(doc(db(), "trips", i.tripId, "members", user.uid)).catch(() => null);
        if (mine?.exists() && mine.data().status === "active") return router.replace(`/t/${i.tripId}`);
        setInfo(i);
      })
      .catch(() => setInfo(null));
  }, [user, code, router]);

  if (error === "not-configured") return <NotConfigured />;

  if (!ready || info === undefined)
    return (
      <main className="mx-auto max-w-[440px] space-y-4 px-4 pt-16">
        <Skeleton className="h-40 w-full rounded-[20px]" />
        <Skeleton className="h-12 w-full" />
      </main>
    );

  if (info === null)
    return (
      <main className="grid min-h-dvh place-items-center px-4">
        <EmptyState
          art={<MapTrifold size={64} weight="thin" />}
          title="That code doesn't match a trip"
          action={
            <Link href="/join">
              <Button>Try another code</Button>
            </Link>
          }
        >
          Check for typos. Codes are 6 letters and numbers, like K7Q2XM. The admin may also have made a new code.
        </EmptyState>
      </main>
    );

  const today = todayIn(info.timezone);
  const started = today > info.startDate;
  const ended = today > info.endDate;
  const dayN = diffDays(info.startDate, today) + 1;

  async function join() {
    if (!name.trim()) return toast.error("Enter your name");
    setBusy(true);
    try {
      await setName(name);
      await joinTrip(info!.tripId, code, { uid: user!.uid, name: name.trim() }, info!);
      router.replace(`/t/${info!.tripId}`);
    } catch (e) {
      const msg = (e as { code?: string }).code === "permission-denied" ? "Joining is paused or the code has changed. Ask the admin for a fresh link." : (e as Error).message;
      toast.error(msg);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto min-h-dvh max-w-[440px] px-4 pt-6">
      <Link href="/" className="flex items-center gap-2">
        <Logo />
        <span className="font-display text-lg font-semibold text-ink">TripSplit</span>
      </Link>
      <p className="mt-8 text-sm font-semibold text-ink-3">You&apos;re invited to</p>
      <PlaceImage name={info.destination} className="mt-2 h-64 rounded-[24px]">
        <div className="flex h-full flex-col justify-end p-5">
          <p className="font-display text-[30px] font-bold leading-tight text-white">{info.name}</p>
          <p className="mt-1 font-medium text-white/90">
            {info.origin} → {info.destination}
          </p>
          <p className="text-sm text-white/75">{fmtRange(info.startDate, info.endDate)}</p>
        </div>
      </PlaceImage>
      {started && !ended && (
        <p className="mt-4 flex gap-2 rounded-[14px] bg-info-soft p-3 text-sm text-info">
          <Info size={18} className="mt-0.5 shrink-0" />
          You&apos;re joining on Day {dayN} ({fmtDay(today)}). Expenses before today won&apos;t include you unless an admin adds you.
        </p>
      )}
      {ended && (
        <p className="mt-4 flex gap-2 rounded-[14px] bg-warning-soft p-3 text-sm text-warning">
          <Info size={18} className="mt-0.5 shrink-0" />
          This trip has ended. You can still join to see it, but you won&apos;t be part of any expense unless an admin adds you.
        </p>
      )}
      <div className="mt-6 space-y-4">
        <div>
          <Input label="Your name" value={name} onChange={(e) => setN(e.target.value)} placeholder="e.g. Neha" autoFocus={!name} maxLength={40} />
          <GuestNote />
        </div>
        <Button full size="lg" onClick={join} loading={busy}>
          Join trip
        </Button>
      </div>
    </main>
  );
}
