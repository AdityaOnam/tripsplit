"use client";
import { collection, limit, onSnapshot, orderBy, query, Timestamp } from "firebase/firestore";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { db } from "@/lib/firebase";
import type { Member } from "@/lib/types";
import { useLoadedTrip } from "@/lib/useTrip";
import { Avatar } from "@/components/ui";

/** A member counts as online if their heartbeat is younger than this. */
export const ONLINE_MS = 120_000;
const MAX_LIVE_TOASTS = 3;

export function isOnline(m: Member, now: number): boolean {
  return Boolean(m.uid) && m.status !== "left" && typeof m.lastSeen === "number" && now - m.lastSeen < ONLINE_MS;
}

/** Current time that re-renders the caller every `everyMs`. */
export function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

// ---- Toasts for other people's changes, at most 3 on screen at once ----
const liveToastIds: (string | number)[] = [];
function forget(id: string | number) {
  const i = liveToastIds.indexOf(id);
  if (i >= 0) liveToastIds.splice(i, 1);
}
function liveToast(name: string, color: number, text: string) {
  const id = toast(
    <span className="flex items-center gap-2.5">
      <Avatar name={name} color={color} size={24} />
      <span className="min-w-0 leading-snug">
        <b className="font-bold">{name}</b> {text}
      </span>
    </span>,
    { onDismiss: (t) => forget(t.id), onAutoClose: (t) => forget(t.id) },
  );
  liveToastIds.push(id);
  while (liveToastIds.length > MAX_LIVE_TOASTS) toast.dismiss(liveToastIds.shift());
  if (typeof navigator !== "undefined") navigator.vibrate?.(8);
}

/**
 * Toasts every activity entry written by someone else while this trip is open.
 * The first snapshot (history) is skipped; local, unacknowledged writes are ignored.
 */
export function useActivityToasts(tripId: string, uid: string | undefined, members: Member[] | undefined) {
  const membersRef = useRef(members);
  useEffect(() => {
    membersRef.current = members;
  }, [members]);

  useEffect(() => {
    if (!uid || !tripId) return;
    const mountedAt = Date.now();
    const seen = new Set<string>();
    let first = true;
    const q = query(collection(db(), "trips", tripId, "activity"), orderBy("at", "desc"), limit(5));
    const unsub = onSnapshot(
      q,
      (s) => {
        if (first) {
          first = false;
          s.docs.forEach((d) => seen.add(d.id));
          return;
        }
        if (s.metadata.hasPendingWrites) return;
        const fresh = s
          .docChanges()
          .filter((c) => c.type === "added" && !seen.has(c.doc.id))
          .reverse(); // oldest first so the newest toast lands on top
        for (const c of fresh) {
          seen.add(c.doc.id);
          const a = c.doc.data({ serverTimestamps: "estimate" });
          if (a.actorId === uid) continue;
          // A cached first snapshot can be followed by older server docs: skip anything that predates this visit.
          const at = a.at instanceof Timestamp ? a.at.toMillis() : Date.now();
          if (at < mountedAt - 30_000) continue;
          const color = membersRef.current?.find((m) => m.id === (a.onBehalf ?? a.actorId))?.color ?? 0;
          liveToast(String(a.actorName ?? "Someone"), color, String(a.summary ?? ""));
        }
      },
      () => {},
    );
    return () => unsub();
  }, [tripId, uid]);
}

/** Toasts "Karan just opened the trip" when another member goes from offline to online. */
export function usePresenceToasts(members: Member[] | undefined, uid: string | undefined) {
  const now = useNow(15_000);
  const prev = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!members || !uid) return;
    const t = Math.max(now, Date.now());
    const online = new Set(members.filter((m) => m.id !== uid && isOnline(m, t)).map((m) => m.id));
    const before = prev.current;
    prev.current = online;
    if (!before) return; // first evaluation: whoever is already here is not news
    for (const id of online) {
      if (before.has(id)) continue;
      const m = members.find((x) => x.id === id);
      if (m) liveToast(m.name, m.color, "just opened the trip");
    }
  }, [members, uid, now]);
}

function names(list: string[]): string {
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  if (list.length === 3) return `${list[0]}, ${list[1]} and ${list[2]}`;
  return `${list[0]}, ${list[1]} and ${list.length - 2} others`;
}

function PulseAvatar({ m, size }: { m: Member; size: number }) {
  const reduce = useReducedMotion();
  return (
    <span className="relative inline-grid shrink-0 place-items-center rounded-full ring-2 ring-surface" style={{ width: size, height: size }}>
      {!reduce && (
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full border-2 border-[#22c55e]"
          initial={{ scale: 1, opacity: 0.8 }}
          animate={{ scale: 1.45, opacity: 0 }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
        />
      )}
      <span className="rounded-full ring-2 ring-[#22c55e]">
        <Avatar name={m.name} color={m.color} size={size} />
      </span>
    </span>
  );
}

/** Who has the trip open right now: a stack of pulsing avatars plus "Riya and Karan are here". */
export function HereNow({ size = 28, max = 4, className }: { size?: number; max?: number; className?: string }) {
  const { members, me } = useLoadedTrip();
  const now = useNow(15_000);
  const others = members.filter((m) => m.id !== me?.id && isOnline(m, now)).sort((a, b) => (b.lastSeen ?? 0) - (a.lastSeen ?? 0));
  const shown = [...others, ...(me ? [me] : [])].slice(0, max);
  const extra = others.length + (me ? 1 : 0) - shown.length;
  const label = others.length === 0 ? "Just you" : `${names(others.map((m) => m.name.split(" ")[0]))} ${others.length === 1 ? "is" : "are"} here`;
  return (
    <div
      className={
        className ??
        "inline-flex items-center gap-2.5 rounded-full bg-surface/95 py-1 pl-1 pr-3.5 shadow-[var(--shadow-float)] backdrop-blur"
      }
      aria-live="polite"
    >
      <span className="flex -space-x-2">
        {shown.map((m) => (
          <PulseAvatar key={m.id} m={m} size={size} />
        ))}
        {extra > 0 && (
          <span
            className="inline-grid place-items-center rounded-full bg-surface-2 text-xs font-semibold text-ink-3 ring-2 ring-surface"
            style={{ width: size, height: size }}
          >
            +{extra}
          </span>
        )}
      </span>
      <span className="flex items-center gap-2 text-sm font-semibold text-ink">
        <span className="live-dot" aria-hidden />
        {label}
      </span>
    </div>
  );
}
