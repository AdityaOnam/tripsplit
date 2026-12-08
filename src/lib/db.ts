"use client";
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  increment,
  runTransaction,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type WriteBatch,
  type Transaction,
} from "firebase/firestore";
import { generateKeyBetween } from "fractional-indexing";
import { customAlphabet, nanoid } from "nanoid";
import { db } from "./firebase";
import { todayIn } from "./dates";
import type { Expense, Member, Mode, Settlement, Stop, Trip } from "./types";

const codeAlphabet = customAlphabet("23456789ABCDEFGHJKLMNPQRSTUVWXYZ", 6);
export const newJoinCode = () => codeAlphabet();

export class ConflictError extends Error {
  constructor(
    public reason: "stale" | "deleted",
    public remote: unknown,
  ) {
    super(reason === "stale" ? "Someone else changed this while you were editing" : "This was deleted by someone else");
  }
}

const tripRef = (t: string) => doc(db(), "trips", t);
const sub = (t: string, c: string) => collection(db(), "trips", t, c);
const subDoc = (t: string, c: string, id: string) => doc(db(), "trips", t, c, id);

export interface Actor {
  uid: string;
  name: string;
}

function logActivity(w: WriteBatch | Transaction, tripId: string, actor: Actor, type: string, summary: string) {
  const ref = doc(sub(tripId, "activity"));
  (w as WriteBatch).set(ref, { actorId: actor.uid, actorName: actor.name, type, summary, at: serverTimestamp() });
}

// ---------------- Trips & members ----------------

export interface NewTrip {
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: string;
  timezone?: string;
  /** Coordinates picked from the place suggestions; without them the route page geocodes the names. */
  originGeo?: { lat: number; lng: number } | null;
  destinationGeo?: { lat: number; lng: number } | null;
}

export async function createTrip(input: NewTrip, actor: Actor): Promise<{ id: string; joinCode: string }> {
  const tripId = doc(collection(db(), "trips")).id;
  const joinCode = newJoinCode();
  const b = writeBatch(db());
  const trip: Omit<Trip, "id"> = {
    name: input.name.trim(),
    origin: input.origin.trim(),
    destination: input.destination.trim(),
    startDate: input.startDate,
    endDate: input.endDate,
    timezone: input.timezone ?? "Asia/Kolkata",
    baseCurrency: input.baseCurrency,
    joinCode,
    joinEnabled: true,
    ownerId: actor.uid,
    status: "active",
    closedAt: null,
    budget: null,
    version: 1,
  };
  b.set(tripRef(tripId), { ...trip, createdAt: serverTimestamp() });
  b.set(subDoc(tripId, "members", actor.uid), {
    uid: actor.uid,
    name: actor.name,
    role: "admin",
    status: "active",
    intervals: [{ from: input.startDate, to: null }],
    joinedAt: serverTimestamp(),
    color: 0,
  });
  b.set(doc(db(), "joinCodes", joinCode), { tripId, ...codePreview(trip), createdBy: actor.uid, createdAt: serverTimestamp() });
  const k1 = generateKeyBetween(null, null);
  const k2 = generateKeyBetween(k1, null);
  b.set(doc(sub(tripId, "stops")), stopDoc({ name: trip.origin, kind: "origin", orderKey: k1, arrivalMode: null, departAt: `${input.startDate}T08:00`, ...(input.originGeo ?? {}) }, actor));
  b.set(doc(sub(tripId, "stops")), stopDoc({ name: trip.destination, kind: "destination", orderKey: k2, arrivalMode: "train", arriveAt: `${input.endDate}T18:00`, ...(input.destinationGeo ?? {}) }, actor));
  logActivity(b, tripId, actor, "trip.created", `created the trip ${trip.name}`);
  await b.commit();
  return { id: tripId, joinCode };
}

function stopDoc(s: Partial<Stop> & Pick<Stop, "name" | "kind" | "orderKey" | "arrivalMode">, actor: Actor) {
  return {
    arriveAt: null,
    departAt: null,
    notes: "",
    lat: null,
    lng: null,
    deleted: false,
    ...s,
    version: 1,
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  };
}

/** Non-members can't read a trip, so the join code doc carries a small public preview. */
export function codePreview(t: Pick<Trip, "name" | "origin" | "destination" | "startDate" | "endDate" | "timezone">) {
  return { name: t.name, origin: t.origin, destination: t.destination, startDate: t.startDate, endDate: t.endDate, timezone: t.timezone };
}

export interface CodeInfo {
  tripId: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  timezone: string;
}

export async function lookupJoinCode(code: string): Promise<CodeInfo | null> {
  const snap = await getDoc(doc(db(), "joinCodes", code.trim().toUpperCase()));
  return snap.exists() ? (snap.data() as CodeInfo) : null;
}

/** Join (or re-join) a trip. The join date is recorded, so earlier expenses don't include this person by default. */
export async function joinTrip(tripId: string, code: string, actor: Actor, trip?: Pick<Trip, "startDate" | "timezone">) {
  const today = todayIn(trip?.timezone);
  const from = trip && today < trip.startDate ? trip.startDate : today;
  const ref = subDoc(tripId, "members", actor.uid);
  const existing = await getDoc(ref).catch(() => null);
  const b = writeBatch(db());
  if (existing?.exists()) {
    const m = existing.data() as Member;
    if (m.status === "active") return;
    b.update(ref, { status: "active", intervals: arrayUnion({ from, to: null }), joinCode: code });
    logActivity(b, tripId, actor, "member.rejoined", `rejoined the trip`);
  } else {
    b.set(ref, {
      uid: actor.uid,
      name: actor.name,
      role: "member",
      status: "active",
      intervals: [{ from, to: null }],
      joinedAt: serverTimestamp(),
      color: Math.floor(Math.random() * 6),
      joinCode: code,
    });
    logActivity(b, tripId, actor, "member.joined", `joined the trip on ${from}`);
  }
  await b.commit();
}

/** Admin adds someone who hasn't opened the app yet (e.g. a friend without a phone signal). */
export async function addPlaceholderMember(tripId: string, name: string, from: string, actor: Actor) {
  const id = `p_${nanoid(10)}`;
  const b = writeBatch(db());
  b.set(subDoc(tripId, "members", id), {
    uid: null,
    name: name.trim(),
    role: "member",
    status: "active",
    intervals: [{ from, to: null }],
    joinedAt: serverTimestamp(),
    color: Math.floor(Math.random() * 6),
  });
  logActivity(b, tripId, actor, "member.added", `added ${name.trim()} (joining ${from})`);
  await b.commit();
}

export async function updateMember(tripId: string, member: Member, patch: Partial<Member>, actor: Actor, summary: string) {
  const b = writeBatch(db());
  b.update(subDoc(tripId, "members", member.id), patch);
  logActivity(b, tripId, actor, "member.updated", summary);
  await b.commit();
}

/** Mark someone as left from `lastDay` (inclusive): they are not charged for anything after it. */
export async function markLeft(tripId: string, member: Member, lastDay: string, actor: Actor) {
  const intervals = member.intervals.map((iv, i) => (i === member.intervals.length - 1 && iv.to === null ? { ...iv, to: lastDay } : iv));
  if (member.uid !== actor.uid) return updateMember(tripId, member, { status: "left", intervals }, actor, `marked ${member.name} as left after ${lastDay}`);
  // Leaving yourself: rules only accept activity from members who are still active once the write lands,
  // so a single batch (leave + log) is always rejected. Log while still active, then leave.
  const log = writeBatch(db());
  logActivity(log, tripId, actor, "member.updated", `is leaving the trip after ${lastDay}`);
  await log.commit();
  await updateDoc(subDoc(tripId, "members", member.id), { status: "left", intervals });
}

export async function markRejoined(tripId: string, member: Member, from: string, actor: Actor) {
  await updateMember(tripId, member, { status: "active", intervals: [...member.intervals, { from, to: null }] }, actor, `${member.name} rejoined on ${from}`);
}

export async function updateTrip(tripId: string, patch: Partial<Trip>, actor: Actor, summary: string) {
  const b = writeBatch(db());
  b.update(tripRef(tripId), { ...patch, version: increment(1), updatedAt: serverTimestamp() });
  logActivity(b, tripId, actor, "trip.updated", summary);
  await b.commit();
}

export async function rotateJoinCode(trip: Trip, actor: Actor) {
  const code = newJoinCode();
  const b = writeBatch(db());
  b.set(doc(db(), "joinCodes", code), { tripId: trip.id, ...codePreview(trip), createdBy: actor.uid, createdAt: serverTimestamp() });
  b.update(tripRef(trip.id), { joinCode: code, version: increment(1) });
  logActivity(b, trip.id, actor, "trip.code", `made a new invite code`);
  await b.commit();
  return code;
}

// ---------------- Stops (route) ----------------

/** Insert between two stops by fractional key: a single document write, so concurrent inserts never clash. */
export function keyBetween(prev: string | null, next: string | null) {
  const k = generateKeyBetween(prev, next);
  // Random jitter avoids identical keys when two people insert into the same gap at the same moment.
  const jitter = "abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 26)];
  const candidate = k + jitter;
  if ((prev === null || candidate > prev) && (next === null || candidate < next)) return candidate;
  return k;
}

const STALE_LEG = { legKm: null, legMinutes: null };

/**
 * A leg's distance and time live on the stop it arrives at. When a route edit gives a stop a different
 * predecessor (insert, reorder, remove, rename), its leg is cleared so the route screen re-measures it.
 */
function resetLegs(b: WriteBatch, tripId: string, stopIds: (string | null | undefined)[]) {
  for (const id of new Set(stopIds.filter((x): x is string => !!x))) b.update(subDoc(tripId, "stops", id), STALE_LEG);
}

/** `nextId` is the stop after the new one: its leg now starts at the new stop. */
export async function addStop(
  tripId: string,
  data: { name: string; arrivalMode: Mode; arriveAt?: string | null; departAt?: string | null; notes?: string; lat?: number | null; lng?: number | null },
  prevKey: string | null,
  nextKey: string | null,
  actor: Actor,
  between?: string,
  nextId?: string | null,
) {
  const b = writeBatch(db());
  b.set(doc(sub(tripId, "stops")), stopDoc({ ...data, kind: "stop", orderKey: keyBetween(prevKey, nextKey) }, actor));
  resetLegs(b, tripId, [nextId]);
  logActivity(b, tripId, actor, "stop.added", `added stop ${data.name}${between ? ` ${between}` : ""}`);
  await b.commit();
}

/** Field-level update with optimistic locking: fails with ConflictError if someone saved first. */
export async function updateStop(tripId: string, stopId: string, baseVersion: number, patch: Partial<Stop>, actor: Actor, summary: string, force = false) {
  const ref = subDoc(tripId, "stops", stopId);
  await runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists() || snap.data().deleted) throw new ConflictError("deleted", snap.data());
    const v = snap.data().version as number;
    if (v !== baseVersion && !force) throw new ConflictError("stale", { id: snap.id, ...snap.data() });
    tx.update(ref, { ...patch, version: v + 1, updatedBy: actor.uid, updatedAt: serverTimestamp() });
    logActivity(tx, tripId, actor, "stop.updated", summary);
  });
}

/**
 * Reorder = rewrite one stop's order key. Mode travels with the stop, but its distance doesn't: the moved
 * stop and the stops after its old and new positions (`staleLegs`) all get new predecessors.
 */
export async function moveStop(tripId: string, stop: Stop, newKey: string, actor: Actor, staleLegs: (string | null | undefined)[] = []) {
  const b = writeBatch(db());
  b.update(subDoc(tripId, "stops", stop.id), { orderKey: newKey, ...STALE_LEG, version: increment(1), updatedBy: actor.uid, updatedAt: serverTimestamp() });
  resetLegs(b, tripId, staleLegs.filter((id) => id !== stop.id));
  logActivity(b, tripId, actor, "stop.moved", `moved ${stop.name} in the route`);
  await b.commit();
}

/** `nextId` is the stop after this one: removing or restoring this stop changes where its leg starts. */
export async function setStopDeleted(tripId: string, stop: Stop, deleted: boolean, actor: Actor, nextId?: string | null) {
  const b = writeBatch(db());
  b.update(subDoc(tripId, "stops", stop.id), { deleted, version: increment(1), updatedBy: actor.uid, updatedAt: serverTimestamp() });
  resetLegs(b, tripId, [nextId]);
  logActivity(b, tripId, actor, deleted ? "stop.deleted" : "stop.restored", `${deleted ? "removed" : "restored"} stop ${stop.name}`);
  await b.commit();
}

export async function setLegMode(tripId: string, stop: Stop, mode: Mode, prevName: string, actor: Actor) {
  const b = writeBatch(db());
  b.update(subDoc(tripId, "stops", stop.id), { arrivalMode: mode, legKm: null, legMinutes: null, version: increment(1), updatedBy: actor.uid, updatedAt: serverTimestamp() });
  logActivity(b, tripId, actor, "leg.mode", `set ${prevName} → ${stop.name} to ${mode}`);
  await b.commit();
}

export async function patchStopSilently(tripId: string, stopId: string, patch: Partial<Stop>) {
  await updateDoc(subDoc(tripId, "stops", stopId), patch);
}

// ---------------- Expenses ----------------

export type ExpenseInput = Omit<Expense, "id" | "version" | "createdBy" | "updatedBy" | "createdAt" | "updatedAt" | "deleted">;

function cleanExpense(e: ExpenseInput) {
  return {
    title: e.title.trim(),
    category: e.category,
    amount: e.amount,
    originalAmount: e.originalAmount ?? null,
    originalCurrency: e.originalCurrency ?? null,
    rateMicros: e.rateMicros ?? null,
    date: e.date,
    payerId: e.payerId,
    splitType: e.splitType,
    participants: e.participants,
    exact: e.exact ?? {},
    weights: e.weights ?? {},
    route: e.route ?? null,
    overridden: e.overridden ?? [],
    isFixed: Boolean(e.isFixed),
    stopId: e.stopId ?? null,
    notes: e.notes ?? "",
  };
}

export async function addExpense(tripId: string, e: ExpenseInput, actor: Actor, summary: string): Promise<string> {
  const ref = doc(sub(tripId, "expenses"));
  const b = writeBatch(db());
  b.set(ref, { ...cleanExpense(e), deleted: false, version: 1, createdBy: actor.uid, updatedBy: actor.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  logActivity(b, tripId, actor, "expense.added", summary);
  await b.commit();
  return ref.id;
}

export async function updateExpense(tripId: string, id: string, baseVersion: number, e: ExpenseInput, actor: Actor, summary: string, force = false) {
  const ref = subDoc(tripId, "expenses", id);
  await runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists() || snap.data().deleted) throw new ConflictError("deleted", snap.data());
    const v = snap.data().version as number;
    if (v !== baseVersion && !force) throw new ConflictError("stale", { id: snap.id, ...snap.data() });
    tx.update(ref, { ...cleanExpense(e), version: v + 1, updatedBy: actor.uid, updatedAt: serverTimestamp() });
    logActivity(tx, tripId, actor, "expense.updated", summary);
  });
}

export async function setExpenseDeleted(tripId: string, e: Expense, deleted: boolean, actor: Actor) {
  const b = writeBatch(db());
  b.update(subDoc(tripId, "expenses", e.id), { deleted, version: increment(1), updatedBy: actor.uid, updatedAt: serverTimestamp() });
  logActivity(b, tripId, actor, deleted ? "expense.deleted" : "expense.restored", `${deleted ? "deleted" : "restored"} ${e.title}`);
  await b.commit();
}

// ---------------- Settlements ----------------

export async function recordSettlement(tripId: string, s: Omit<Settlement, "id" | "createdBy" | "createdAt">, actor: Actor, summary: string) {
  const ref = doc(sub(tripId, "settlements"));
  const b = writeBatch(db());
  b.set(ref, { ...s, deleted: false, createdBy: actor.uid, createdAt: serverTimestamp() });
  logActivity(b, tripId, actor, "settlement.added", summary);
  await b.commit();
  return ref.id;
}

export async function setSettlementDeleted(tripId: string, id: string, deleted: boolean, actor: Actor, summary: string) {
  const b = writeBatch(db());
  b.update(subDoc(tripId, "settlements", id), { deleted });
  logActivity(b, tripId, actor, "settlement.updated", summary);
  await b.commit();
}

export { tripRef, sub, subDoc };

/** Presence heartbeat: lets trip-mates see who has the trip open right now. */
export async function touchPresence(tripId: string, uid: string) {
  await updateDoc(subDoc(tripId, "members", uid), { lastSeen: Date.now() }).catch(() => {});
}
