/**
 * Security-rules tests. Run against the local emulator:
 *   npm run test:rules
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { arrayUnion, collection, collectionGroup, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type Firestore } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const PROJECT = "demo-tripsplit-rules";
let env: RulesTestEnvironment;

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = day(0);
const START = day(-3);
const END = day(3);
const T = "trip1";
const CODE = "ABC123";

const OWNER = "owner";
const MEMBER = "member";
const STRANGER = "stranger";

const db = (uid: string | null) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore()) as unknown as Firestore;

const tripDoc = (over: Record<string, unknown> = {}) => ({
  name: "Rajasthan Trip",
  origin: "Delhi",
  destination: "Udaipur",
  startDate: START,
  endDate: END,
  timezone: "Asia/Kolkata",
  baseCurrency: "INR",
  joinCode: CODE,
  joinEnabled: true,
  ownerId: OWNER,
  status: "active",
  closedAt: null,
  version: 1,
  ...over,
});
const memberDoc = (uid: string | null, over: Record<string, unknown> = {}) => ({
  uid,
  name: uid ?? "Placeholder",
  role: "member",
  status: "active",
  intervals: [{ from: START, to: null }],
  color: 1,
  ...over,
});
const expenseDoc = (over: Record<string, unknown> = {}) => ({
  title: "Dinner",
  category: "food",
  amount: 120000,
  date: TODAY,
  payerId: MEMBER,
  splitType: "equal",
  participants: [OWNER, MEMBER],
  deleted: false,
  version: 1,
  createdBy: MEMBER,
  ...over,
});
const stopDoc = (over: Record<string, unknown> = {}) => ({ name: "Jaipur", kind: "stop", orderKey: "a1", arrivalMode: "train", deleted: false, version: 1, ...over });

/** A trip with an admin owner, one active member and three stops. */
async function seed(tripOver: Record<string, unknown> = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore() as unknown as Firestore;
    await setDoc(doc(d, "trips", T), tripDoc(tripOver));
    await setDoc(doc(d, "trips", T, "members", OWNER), memberDoc(OWNER, { role: "admin" }));
    await setDoc(doc(d, "trips", T, "members", MEMBER), memberDoc(MEMBER));
    await setDoc(doc(d, "trips", T, "stops", "origin"), stopDoc({ name: "Delhi", kind: "origin", orderKey: "a0" }));
    await setDoc(doc(d, "trips", T, "stops", "mid"), stopDoc());
    await setDoc(doc(d, "trips", T, "expenses", "e1"), expenseDoc());
  });
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => env.clearFirestore());

describe("trips", () => {
  it("lets a signed-in user create a trip, their admin membership, code and stops in one batch", async () => {
    const d = db(OWNER);
    const b = writeBatch(d);
    b.set(doc(d, "trips", "new"), tripDoc());
    b.set(doc(d, "trips", "new", "members", OWNER), memberDoc(OWNER, { role: "admin" }));
    b.set(doc(d, "joinCodes", "XYZ789"), { tripId: "new", createdBy: OWNER, name: "x" });
    b.set(doc(d, "trips", "new", "stops", "s1"), stopDoc({ kind: "origin" }));
    b.set(doc(d, "trips", "new", "activity", "a1"), { actorId: OWNER, summary: "created", at: serverTimestamp() });
    // The code doc must match the trip's code.
    await assertFails(b.commit());
    const b2 = writeBatch(d);
    b2.set(doc(d, "trips", "new"), tripDoc({ joinCode: "XYZ789" }));
    b2.set(doc(d, "trips", "new", "members", OWNER), memberDoc(OWNER, { role: "admin" }));
    b2.set(doc(d, "joinCodes", "XYZ789"), { tripId: "new", createdBy: OWNER, name: "x" });
    b2.set(doc(d, "trips", "new", "stops", "s1"), stopDoc({ kind: "origin" }));
    b2.set(doc(d, "trips", "new", "activity", "a1"), { actorId: OWNER, summary: "created", at: serverTimestamp() });
    await assertSucceeds(b2.commit());
  });

  it("rejects trips owned by someone else or with end before start", async () => {
    await assertFails(setDoc(doc(db(OWNER), "trips", "x"), tripDoc({ ownerId: STRANGER })));
    await assertFails(setDoc(doc(db(OWNER), "trips", "x"), tripDoc({ startDate: END, endDate: START })));
    await assertFails(setDoc(doc(db(null), "trips", "x"), tripDoc()));
  });

  it("hides trips from non-members and blocks listing", async () => {
    await seed();
    await assertSucceeds(getDoc(doc(db(MEMBER), "trips", T)));
    await assertFails(getDoc(doc(db(STRANGER), "trips", T)));
    await assertFails(getDocs(collection(db(STRANGER), "trips")));
    await assertFails(getDocs(collection(db(STRANGER), "trips", T, "expenses")));
  });

  it("only admins can edit or close the trip, and nobody can take ownership", async () => {
    await seed();
    await assertFails(updateDoc(doc(db(MEMBER), "trips", T), { name: "Mine now" }));
    await assertSucceeds(updateDoc(doc(db(OWNER), "trips", T), { status: "closed" }));
    await assertFails(updateDoc(doc(db(OWNER), "trips", T), { ownerId: MEMBER }));
  });

  it("lists only my own memberships for 'Your trips'", async () => {
    await seed();
    await assertSucceeds(getDocs(query(collectionGroup(db(MEMBER), "members"), where("uid", "==", MEMBER))));
    await assertFails(getDocs(query(collectionGroup(db(MEMBER), "members"), where("uid", "==", OWNER))));
  });
});

describe("joining", () => {
  const join = (over: Record<string, unknown> = {}) =>
    setDoc(doc(db(STRANGER), "trips", T, "members", STRANGER), memberDoc(STRANGER, { joinCode: CODE, intervals: [{ from: TODAY, to: null }], ...over }));

  it("joins with the current code from today", async () => {
    await seed();
    await assertSucceeds(join());
  });
  it("rejects a wrong code, or joining while invites are paused", async () => {
    await seed();
    await assertFails(join({ joinCode: "WRONG1" }));
    await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore() as unknown as Firestore, "trips", T), { joinEnabled: false }));
    await assertFails(join());
  });
  it("rejects backdating the join date into earlier expenses", async () => {
    await seed();
    await assertFails(join({ intervals: [{ from: day(-3), to: null }] }));
  });
  it("allows joining from the start date for a trip that hasn't started", async () => {
    await seed({ startDate: day(5), endDate: day(9) });
    await assertSucceeds(join({ intervals: [{ from: day(5), to: null }] }));
  });
  it("rejects promoting yourself or impersonating another uid", async () => {
    await seed();
    await assertFails(join({ role: "admin" }));
    await assertFails(join({ uid: MEMBER }));
  });
  it("lets admins add placeholders, but not members", async () => {
    await seed();
    await assertSucceeds(setDoc(doc(db(OWNER), "trips", T, "members", "p_neha123"), memberDoc(null, { name: "Neha", intervals: [{ from: day(-1), to: null }] })));
    await assertFails(setDoc(doc(db(MEMBER), "trips", T, "members", "p_ghost1"), memberDoc(null, { name: "Ghost" })));
  });
});

describe("leaving and re-joining", () => {
  const ref = () => doc(db(MEMBER), "trips", T, "members", MEMBER);

  it("leaves from today", async () => {
    await seed();
    await assertSucceeds(updateDoc(ref(), { status: "left", intervals: [{ from: START, to: TODAY }] }));
  });
  it("cannot backdate leaving to dodge earlier expenses", async () => {
    await seed();
    await assertFails(updateDoc(ref(), { status: "left", intervals: [{ from: START, to: day(-3) }] }));
  });
  it("cannot move the join date while leaving", async () => {
    await seed();
    await assertFails(updateDoc(ref(), { status: "left", intervals: [{ from: TODAY, to: TODAY }] }));
  });
  it("re-joins from today with the code, but not backdated", async () => {
    await seed();
    await env.withSecurityRulesDisabled((c) =>
      updateDoc(doc(c.firestore() as unknown as Firestore, "trips", T, "members", MEMBER), { status: "left", intervals: [{ from: START, to: day(-2) }] }),
    );
    await assertFails(updateDoc(ref(), { status: "active", joinCode: CODE, intervals: arrayUnion({ from: day(-2), to: null }) }));
    await assertSucceeds(updateDoc(ref(), { status: "active", joinCode: CODE, intervals: arrayUnion({ from: TODAY, to: null }) }));
  });
  it("edits own name and presence, but not role", async () => {
    await seed();
    await assertSucceeds(updateDoc(ref(), { name: "Riya S", lastSeen: Date.now() }));
    await assertFails(updateDoc(ref(), { role: "admin" }));
    await assertFails(updateDoc(ref(), { name: "" }));
  });
  it("admin can set anyone's dates (overrides)", async () => {
    await seed();
    await assertSucceeds(updateDoc(doc(db(OWNER), "trips", T, "members", MEMBER), { status: "left", intervals: [{ from: START, to: day(-2) }] }));
  });
  it("only the owner of a UPI ID can set it, so payments can't be redirected", async () => {
    await seed();
    await assertSucceeds(updateDoc(ref(), { upiId: "riya@okaxis" }));
    await assertFails(updateDoc(ref(), { upiId: "x".repeat(81) }));
    await assertFails(updateDoc(doc(db(OWNER), "trips", T, "members", MEMBER), { upiId: "owner@okaxis" }));
    await assertSucceeds(updateDoc(doc(db(OWNER), "trips", T, "members", MEMBER), { name: "Riya S" }));
  });
});

describe("expenses", () => {
  const add = (who: string, over: Record<string, unknown> = {}) => setDoc(doc(db(who), "trips", T, "expenses", "new"), expenseDoc({ createdBy: who, ...over }));

  it("members add valid expenses; strangers can't", async () => {
    await seed();
    await assertSucceeds(add(MEMBER));
    await assertFails(add(STRANGER));
  });
  it("rejects bad amounts and empty splits", async () => {
    await seed();
    await assertFails(add(MEMBER, { amount: 12.5 }));
    await assertFails(add(MEMBER, { amount: -100 }));
    await assertFails(add(MEMBER, { amount: 0 }));
    await assertFails(add(MEMBER, { participants: [] }));
    await assertFails(add(MEMBER, { title: "" }));
  });
  it("rejects writing in someone else's name", async () => {
    await seed();
    await assertFails(add(MEMBER, { createdBy: OWNER }));
  });
  it("requires the version to move forward by exactly one (optimistic locking)", async () => {
    await seed();
    const r = doc(db(MEMBER), "trips", T, "expenses", "e1");
    await assertFails(updateDoc(r, { amount: 130000 }));
    await assertFails(updateDoc(r, { amount: 130000, version: 3 }));
    await assertSucceeds(updateDoc(r, { amount: 130000, version: 2 }));
    await assertFails(updateDoc(r, { amount: -1, version: 3 }));
  });
  it("locks expenses and the route once the trip is closed", async () => {
    await seed({ status: "closed" });
    await assertFails(add(MEMBER));
    await assertFails(updateDoc(doc(db(MEMBER), "trips", T, "expenses", "e1"), { deleted: true, version: 2 }));
    await assertFails(updateDoc(doc(db(MEMBER), "trips", T, "stops", "mid"), { name: "Ajmer", version: 2 }));
  });
  it("never hard-deletes", async () => {
    await seed();
    const { deleteDoc } = await import("firebase/firestore");
    await assertFails(deleteDoc(doc(db(OWNER), "trips", T, "expenses", "e1")));
  });
});

describe("whole flows", () => {
  it("accepts the demo seeder's batch: backdated trip, placeholders, past expenses, a settlement", async () => {
    const d = db(OWNER);
    const b = writeBatch(d);
    b.set(doc(d, "trips", "demo"), tripDoc({ joinCode: "DEMO42", isDemo: true, budget: 6000000 }));
    b.set(doc(d, "joinCodes", "DEMO42"), { tripId: "demo", createdBy: OWNER, name: "Rajasthan Trip" });
    b.set(doc(d, "trips", "demo", "members", OWNER), memberDoc(OWNER, { role: "admin" }));
    b.set(doc(d, "trips", "demo", "members", "p_demo_riya"), memberDoc(null, { name: "Riya" }));
    b.set(doc(d, "trips", "demo", "members", "p_demo_neha"), memberDoc(null, { name: "Neha", intervals: [{ from: day(0), to: null }] }));
    b.set(doc(d, "trips", "demo", "stops", "s1"), stopDoc({ kind: "origin" }));
    b.set(doc(d, "trips", "demo", "expenses", "e1"), expenseDoc({ date: START, payerId: "p_demo_riya", createdBy: OWNER, participants: [OWNER, "p_demo_riya"] }));
    b.set(doc(d, "trips", "demo", "settlements", "x1"), { fromId: "p_demo_riya", toId: OWNER, amount: 50000, method: "upi", deleted: false, createdBy: OWNER });
    b.set(doc(d, "trips", "demo", "activity", "a1"), { actorId: OWNER, summary: "created the demo" });
    await assertSucceeds(b.commit());
  });

  it("a member can't promote themselves and edit the trip in one batch", async () => {
    await seed();
    const d = db(MEMBER);
    const b = writeBatch(d);
    b.update(doc(d, "trips", T, "members", MEMBER), { role: "admin" });
    b.update(doc(d, "trips", T), { name: "Hijacked" });
    await assertFails(b.commit());
  });
});

describe("settlements, stops and activity", () => {
  it("settling up still works after the trip is closed", async () => {
    await seed({ status: "closed" });
    await assertSucceeds(setDoc(doc(db(MEMBER), "trips", T, "settlements", "s1"), { fromId: MEMBER, toId: OWNER, amount: 5000, method: "upi", deleted: false, createdBy: MEMBER }));
    await assertFails(setDoc(doc(db(MEMBER), "trips", T, "settlements", "s2"), { fromId: MEMBER, toId: MEMBER, amount: 5000, createdBy: MEMBER }));
  });
  it("only intermediate stops can be removed", async () => {
    await seed();
    await assertSucceeds(updateDoc(doc(db(MEMBER), "trips", T, "stops", "mid"), { deleted: true, version: 2 }));
    await assertFails(updateDoc(doc(db(MEMBER), "trips", T, "stops", "origin"), { deleted: true, version: 2 }));
  });
  it("activity is append-only and can't be spoofed", async () => {
    await seed();
    await assertSucceeds(setDoc(doc(db(MEMBER), "trips", T, "activity", "a1"), { actorId: MEMBER, summary: "hi" }));
    await assertFails(setDoc(doc(db(MEMBER), "trips", T, "activity", "a2"), { actorId: OWNER, summary: "spoof" }));
    await assertFails(updateDoc(doc(db(MEMBER), "trips", T, "activity", "a1"), { summary: "edited" }));
  });
  it("join codes are readable one at a time, never listable", async () => {
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore() as unknown as Firestore, "joinCodes", CODE), { tripId: T }));
    await assertSucceeds(getDoc(doc(db(STRANGER), "joinCodes", CODE)));
    await assertFails(getDocs(collection(db(STRANGER), "joinCodes")));
    await assertFails(getDoc(doc(db(null), "joinCodes", CODE)));
  });
});
