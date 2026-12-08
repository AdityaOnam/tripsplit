"use client";
import { Plus } from "@phosphor-icons/react";
import { collectionGroup, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PlaceImage } from "@/components/travel";
import { Badge, Button, Skeleton } from "@/components/ui";
import { fmtRange } from "@/lib/dates";
import { db } from "@/lib/firebase";
import type { Trip } from "@/lib/types";

/** Trips the signed-in user (guest or Google) is a member of, newest first. Null while loading. */
function useMyTrips(uid?: string) {
  const [trips, setTrips] = useState<Trip[] | null>(null);
  useEffect(() => {
    if (!uid) return;
    (async () => {
      try {
        const snap = await getDocs(query(collectionGroup(db(), "members"), where("uid", "==", uid)));
        const ids = snap.docs.map((d) => d.ref.parent.parent!.id);
        const ts = await Promise.all(ids.map((id) => getDoc(doc(db(), "trips", id)).catch(() => null)));
        setTrips(
          ts
            .filter((t) => t?.exists())
            .map((t) => ({ id: t!.id, ...t!.data() }) as Trip)
            .sort((a, b) => b.startDate.localeCompare(a.startDate)),
        );
      } catch {
        setTrips([]);
      }
    })();
  }, [uid]);
  return trips;
}

/** "Welcome back" grid of the visitor's trips. Renders nothing for first-time visitors. */
export function YourTrips({ uid }: { uid?: string }) {
  const trips = useMyTrips(uid);
  if (!uid || (trips !== null && trips.length === 0)) return null;

  return (
    <section className="mx-auto max-w-[1100px] px-4 pb-2 pt-14 sm:px-6">
      <div className="mb-5 flex items-end justify-between">
        <div>
          <p className="eyebrow">Welcome back</p>
          <h2 className="mt-1.5 font-display text-[30px] text-ink">Your trips</h2>
        </div>
        <Link href="/new">
          <Button size="sm">
            <Plus size={16} weight="bold" /> New trip
          </Button>
        </Link>
      </div>
      {trips === null ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-[28px]" />
          <Skeleton className="hidden h-64 rounded-[28px] sm:block" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {trips.map((t) => (
            <Link key={t.id} href={`/t/${t.id}`} className="press group block overflow-hidden rounded-[28px] shadow-[var(--shadow-float)]">
              <PlaceImage name={t.destination} className="h-64 transition-transform duration-500 group-hover:scale-[1.02]">
                <div className="flex h-full flex-col justify-between p-5">
                  <div className="flex justify-end">{t.status === "closed" ? <Badge>Closed</Badge> : t.isDemo ? <Badge tone="accent">Demo</Badge> : null}</div>
                  <div>
                    <p className="text-xs font-bold text-white/80 uppercase">{fmtRange(t.startDate, t.endDate)}</p>
                    <p className="mt-1 font-display text-[26px] leading-tight text-white">{t.name}</p>
                    <p className="mt-0.5 text-sm font-semibold text-white/85">
                      {t.origin} → {t.destination}
                    </p>
                  </div>
                </div>
              </PlaceImage>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
