"use client";
import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { generateKeyBetween } from "fractional-indexing";
import { db } from "./firebase";
import { addDays, todayIn } from "./dates";
import { codePreview, newJoinCode, type Actor } from "./db";
import { splitByRoute } from "./money";
import type { Mode } from "./types";

/**
 * Seeds a fresh copy of the problem statement's sample scenario, owned by the visitor (so judges
 * can poke every admin feature without trampling each other). Day 1 is placed 4 days ago, so the
 * trip is "in progress" with Neha having joined on Day 4.
 */
export async function createDemoTrip(actor: Actor): Promise<string> {
  const d = db();
  const tripId = doc(collection(d, "trips")).id;
  const code = newJoinCode();
  const today = todayIn();
  const start = addDays(today, -3);
  const end = addDays(start, 5);
  const day = (n: number) => addDays(start, n - 1);
  const b = writeBatch(d);

  const trip = {
    name: "Rajasthan Trip",
    origin: "Delhi",
    destination: "Udaipur",
    startDate: start,
    endDate: end,
    timezone: "Asia/Kolkata",
    baseCurrency: "INR",
    joinCode: code,
    joinEnabled: true,
    ownerId: actor.uid,
    status: "active",
    closedAt: null,
    budget: 6000000,
    isDemo: true,
    version: 1,
    createdAt: serverTimestamp(),
  };
  b.set(doc(d, "trips", tripId), trip);
  b.set(doc(d, "joinCodes", code), { tripId, ...codePreview(trip), createdBy: actor.uid, createdAt: serverTimestamp() });

  // People. The visitor plays Aman (the admin who created the trip).
  const me = actor.uid;
  const riya = "p_demo_riya";
  const karan = "p_demo_karan";
  const neha = "p_demo_neha";
  const mem = (id: string, name: string, role: string, from: string, color: number, upiId = "") =>
    b.set(doc(d, "trips", tripId, "members", id), {
      uid: id === me ? me : null,
      name,
      role,
      status: "active",
      intervals: [{ from, to: null }],
      joinedAt: serverTimestamp(),
      color,
      upiId,
    });
  mem(me, actor.name || "Aman", "admin", start, 0, "aman@okaxis");
  mem(riya, "Riya", "member", start, 3, "riya@oksbi");
  mem(karan, "Karan", "member", start, 2, "karan@ybl");
  mem(neha, "Neha", "member", day(4), 1, "neha@okhdfcbank");

  // Route: Delhi → Jaipur → Ajmer (inserted on Day 3) → Pushkar → Udaipur
  const k = [generateKeyBetween(null, null)];
  for (let i = 0; i < 4; i++) k.push(generateKeyBetween(k[k.length - 1], null));
  const ajmerKey = generateKeyBetween(k[1], k[2]); // inserted in the middle, the way a user would
  const stop = (name: string, kind: string, orderKey: string, arrivalMode: Mode | null, arriveAt: string | null, departAt: string | null, notes: string, lat: number, lng: number, legKm: number | null, legMinutes: number | null) => {
    const ref = doc(collection(d, "trips", tripId, "stops"));
    b.set(ref, { name, kind, orderKey, arrivalMode, arriveAt, departAt, notes, lat, lng, legKm, legMinutes, ai: null, deleted: false, version: 1, updatedBy: me, updatedAt: serverTimestamp() });
    return ref.id;
  };
  const sDelhi = stop("Delhi", "origin", k[0], null, null, `${day(1)}T06:05`, "Shatabdi from New Delhi station, platform 1", 28.6139, 77.209, null, null);
  const sJaipur = stop("Jaipur", "stop", k[1], "train", `${day(1)}T10:30`, `${day(3)}T09:00`, "Hotel Pearl Palace, near Hathroi Fort. Amer Fort at sunrise.", 26.9124, 75.7873, 281, 265);
  const sAjmer = stop("Ajmer", "stop", ajmerKey, "cab", `${day(3)}T11:30`, `${day(3)}T16:00`, "Dargah Sharif visit, added on Day 3", 26.4499, 74.6399, 135, 150);
  const sPushkar = stop("Pushkar", "stop", k[2], "cab", `${day(3)}T16:45`, `${day(5)}T07:00`, "Sunset at Savitri temple, lake ghats", 26.4897, 74.5511, 15, 30);
  stop("Udaipur", "destination", k[3], "bus", `${day(5)}T14:30`, null, "Lake Pichola boat ride, City Palace", 24.5854, 73.7125, 280, 420);

  // Expenses (paise). The PDF's sample scenario plus a few realistic extras.
  const all3 = [me, riya, karan];
  const all4 = [me, riya, karan, neha];
  const routeShares = splitByRoute(
    450000,
    [135000, 15000],
    [
      { id: me, boardAt: 0, alightAt: 2 },
      { id: riya, boardAt: 0, alightAt: 2 },
      { id: karan, boardAt: 0, alightAt: 1 },
    ],
  );
  const ex = (o: Record<string, unknown>) =>
    b.set(doc(collection(d, "trips", tripId, "expenses")), {
      originalAmount: null,
      originalCurrency: null,
      rateMicros: null,
      exact: {},
      weights: {},
      route: null,
      overridden: [],
      isFixed: false,
      notes: "",
      deleted: false,
      version: 1,
      createdBy: me,
      updatedBy: me,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...o,
    });
  ex({ title: "Jaipur hotel booking (2 nights)", category: "stay", amount: 900000, date: day(1), payerId: me, splitType: "equal", participants: all3, isFixed: true, stopId: sJaipur });
  ex({ title: "Shatabdi tickets Delhi–Jaipur", category: "transport", amount: 285000, date: day(1), payerId: karan, splitType: "equal", participants: all3, isFixed: true, stopId: sDelhi });
  ex({ title: "Dinner at Chokhi Dhani", category: "food", amount: 240000, date: day(2), payerId: riya, splitType: "equal", participants: all3, stopId: sJaipur });
  ex({ title: "Amer Fort entry + guide", category: "activities", amount: 100000, date: day(2), payerId: me, splitType: "equal", participants: all3, stopId: sJaipur });
  ex({ title: "Johari Bazaar shopping", category: "shopping", amount: 180000, date: day(2), payerId: riya, splitType: "exact", participants: [riya, karan], exact: { [riya]: 120000, [karan]: 60000 }, stopId: sJaipur });
  ex({
    title: "Cab Jaipur → Ajmer → Pushkar",
    category: "transport",
    amount: 450000,
    date: day(3),
    payerId: karan,
    splitType: "route",
    participants: all3,
    exact: routeShares,
    route: { fromStopId: sJaipur, toStopId: sPushkar, riders: { [me]: [1, 3], [riya]: [1, 3], [karan]: [1, 2] } },
    stopId: sAjmer,
    notes: "Karan got off at Ajmer to meet a cousin, so he doesn't pay for the Ajmer → Pushkar leg.",
  });
  ex({ title: "Pushkar homestay", category: "stay", amount: 360000, date: day(3), payerId: me, splitType: "equal", participants: all3, stopId: sPushkar });
  ex({ title: "Scooter rental", category: "transport", amount: 120000, date: day(4), payerId: karan, splitType: "equal", participants: all4, stopId: sPushkar });
  ex({ title: "Thalis at Sunset Café", category: "food", amount: 168000, date: day(4), payerId: neha, splitType: "equal", participants: all4, stopId: sPushkar });
  ex({ title: "Chai and malpua", category: "food", amount: 10000, date: day(4), payerId: riya, splitType: "equal", participants: all4, stopId: sPushkar });

  // One settlement already done.
  b.set(doc(collection(d, "trips", tripId, "settlements")), { fromId: riya, toId: me, amount: 50000, method: "upi", deleted: false, createdBy: me, createdAt: serverTimestamp() });

  const log = (actorId: string, actorName: string, summary: string) =>
    b.set(doc(collection(d, "trips", tripId, "activity")), { actorId: me, actorName, type: "demo", summary, at: serverTimestamp(), onBehalf: actorId });
  log(me, actor.name || "Aman", "created the demo trip Rajasthan Trip (Delhi → Jaipur → Ajmer → Pushkar → Udaipur)");
  log(neha, "Neha", `joined the trip on Day 4 (${day(4)}), so earlier expenses don't include her`);
  await b.commit();
  return tripId;
}
