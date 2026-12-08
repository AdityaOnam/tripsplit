"use client";
import { collection, doc, limit, onSnapshot, orderBy, query, Timestamp } from "firebase/firestore";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { db } from "./firebase";
import type { Activity, Expense, Member, Settlement, Stop, Trip, TripData } from "./types";
import type { ExpenseLite, MemberLite } from "./money/types";

function norm<T>(id: string, data: Record<string, unknown>): T {
  const out: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(data)) out[k] = v instanceof Timestamp ? v.toMillis() : v;
  return out as T;
}

export type TripStatus = "loading" | "ready" | "not-found" | "error";

export interface TripCtxValue extends Partial<TripData> {
  status: TripStatus;
  pending: boolean; // local writes not yet acknowledged by the server
  fromCache: boolean;
  error?: string;
}

/** Live listeners on one trip: every change by anyone shows up in under a second. */
export function useTripData(tripId: string, uid: string | undefined): TripCtxValue {
  const [trip, setTrip] = useState<Trip>();
  const [members, setMembers] = useState<Member[]>();
  const [stops, setStops] = useState<Stop[]>();
  const [expenses, setExpenses] = useState<Expense[]>();
  const [settlements, setSettlements] = useState<Settlement[]>();
  const [activity, setActivity] = useState<Activity[]>();
  const [status, setStatus] = useState<TripStatus>("loading");
  const [error, setError] = useState<string>();
  const [pendingMap, setPendingMap] = useState<Record<string, boolean>>({});
  const [fromCache, setFromCache] = useState(false);

  useEffect(() => {
    if (!uid || !tripId) return;
    const d = db();
    const opts = { includeMetadataChanges: true };
    const fail = (e: { code?: string; message?: string }) => {
      if (e.code === "permission-denied") setStatus("not-found");
      else {
        setStatus("error");
        setError(e.message);
      }
    };
    const mark = (k: string, p: boolean) => setPendingMap((m) => (m[k] === p ? m : { ...m, [k]: p }));
    const unsubs = [
      onSnapshot(
        doc(d, "trips", tripId),
        opts,
        (s) => {
          if (!s.exists()) {
            if (!s.metadata.fromCache) setStatus("not-found");
            return;
          }
          setTrip(norm<Trip>(s.id, s.data()));
          setFromCache(s.metadata.fromCache);
          setStatus("ready");
        },
        fail,
      ),
      onSnapshot(collection(d, "trips", tripId, "members"), opts, (s) => {
        setMembers(s.docs.map((x) => norm<Member>(x.id, x.data())).sort((a, b) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0) || a.id.localeCompare(b.id)));
        mark("m", s.metadata.hasPendingWrites);
      }, fail),
      onSnapshot(query(collection(d, "trips", tripId, "stops"), orderBy("orderKey")), opts, (s) => {
        setStops(s.docs.map((x) => norm<Stop>(x.id, x.data())));
        mark("s", s.metadata.hasPendingWrites);
      }, fail),
      onSnapshot(collection(d, "trips", tripId, "expenses"), opts, (s) => {
        setExpenses(s.docs.map((x) => norm<Expense>(x.id, x.data())));
        mark("e", s.metadata.hasPendingWrites);
      }, fail),
      onSnapshot(collection(d, "trips", tripId, "settlements"), opts, (s) => {
        setSettlements(s.docs.map((x) => norm<Settlement>(x.id, x.data())));
        mark("x", s.metadata.hasPendingWrites);
      }, fail),
      onSnapshot(query(collection(d, "trips", tripId, "activity"), orderBy("at", "desc"), limit(80)), (s) => {
        setActivity(s.docs.map((x) => norm<Activity>(x.id, x.data({ serverTimestamps: "estimate" }))));
      }, () => {}),
    ];
    return () => unsubs.forEach((u) => u());
  }, [tripId, uid]);

  const pending = Object.values(pendingMap).some(Boolean);
  return { trip, members, stops, expenses, settlements, activity, status, error, pending, fromCache };
}

/** Stable member order: by join time, then id. Sorting stops: orderKey then id so ties render identically for everyone. */
export function sortStops(stops: Stop[]): Stop[] {
  return stops
    .filter((s) => !s.deleted)
    .sort((a, b) => {
      const ka = a.kind === "origin" ? 0 : a.kind === "destination" ? 2 : 1;
      const kb = b.kind === "origin" ? 0 : b.kind === "destination" ? 2 : 1;
      return ka - kb || (a.orderKey < b.orderKey ? -1 : a.orderKey > b.orderKey ? 1 : a.id.localeCompare(b.id));
    });
}

export const toMemberLite = (m: Member): MemberLite => ({ id: m.id, name: m.name, intervals: m.intervals ?? [] });
export const toExpenseLite = (e: Expense): ExpenseLite => ({
  id: e.id,
  title: e.title,
  amount: e.amount,
  date: e.date,
  payerId: e.payerId,
  category: e.category,
  splitType: e.splitType,
  participants: e.participants,
  exact: e.exact,
  weights: e.weights,
  stopId: e.stopId,
  deleted: e.deleted,
});

// ---- Context so every screen under /t/[id] shares one set of listeners ----
export interface Loaded extends TripData {
  me: Member | null;
  isAdmin: boolean;
  pending: boolean;
  fromCache: boolean;
}
const Ctx = createContext<Loaded | null>(null);
export const TripProvider = Ctx.Provider;
export function useLoadedTrip(): Loaded {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLoadedTrip outside TripProvider");
  return v;
}

export function useLoaded(data: TripCtxValue, uid?: string): Loaded | null {
  return useMemo(() => {
    if (data.status !== "ready" || !data.trip || !data.members || !data.stops || !data.expenses || !data.settlements) return null;
    const me = data.members.find((m) => m.id === uid) ?? null;
    return {
      trip: data.trip,
      members: data.members,
      stops: sortStops(data.stops),
      expenses: data.expenses,
      settlements: data.settlements,
      activity: data.activity ?? [],
      me,
      isAdmin: me?.role === "admin",
      pending: data.pending,
      fromCache: data.fromCache,
    };
  }, [data, uid]);
}
