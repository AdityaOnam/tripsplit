import { describe, expect, it } from "vitest";
import {
  apportion,
  computeLedger,
  eligibleParticipants,
  formatMoney,
  greedy,
  isActiveOn,
  minimizeTransfers,
  netBalances,
  outOfWindow,
  parseAmount,
  splitByRoute,
  splitEqual,
  computeShares,
  type ExpenseLite,
  type MemberLite,
} from "./index";

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

describe("rounding", () => {
  it("₹100 split 3 ways sums exactly", () => {
    const s = splitEqual(10000, ["a", "b", "c"]);
    expect(s).toEqual({ a: 3334, b: 3333, c: 3333 });
    expect(sum(s)).toBe(10000);
  });
  it("apportion is exact for random inputs", () => {
    for (let t = 0; t < 2000; t++) {
      const total = Math.floor(Math.random() * 10_000_000);
      const w = Array.from({ length: 1 + Math.floor(Math.random() * 9) }, () => 1 + Math.floor(Math.random() * 50));
      expect(apportion(total, w).reduce((a, b) => a + b, 0)).toBe(total);
    }
  });
  it("exact split must add up", () => {
    expect(() =>
      computeShares({ id: "x", amount: 1000, date: "2026-12-01", payerId: "a", category: "food", splitType: "exact", participants: ["a", "b"], exact: { a: 400, b: 500 } }),
    ).toThrow();
  });
});

describe("late joiner / early leaver", () => {
  const members: MemberLite[] = [
    { id: "aman", name: "Aman", intervals: [{ from: "2026-12-01", to: null }] },
    { id: "neha", name: "Neha", intervals: [{ from: "2026-12-04", to: null }] },
    { id: "karan", name: "Karan", intervals: [{ from: "2026-12-01", to: "2026-12-03" }] },
    { id: "riya", name: "Riya", intervals: [{ from: "2026-12-01", to: "2026-12-02" }, { from: "2026-12-05", to: null }] },
  ];
  it("excludes people outside their window by default", () => {
    expect(eligibleParticipants(members, "2026-12-02")).toEqual(["aman", "karan", "riya"]);
    expect(eligibleParticipants(members, "2026-12-04")).toEqual(["aman", "neha"]);
    expect(eligibleParticipants(members, "2026-12-05")).toEqual(["aman", "neha", "riya"]);
  });
  it("flags explicit overrides", () => {
    expect(outOfWindow(members, ["aman", "neha"], "2026-12-02")).toEqual(["neha"]);
    expect(isActiveOn(members[2], "2026-12-03")).toBe(true);
    expect(isActiveOn(members[2], "2026-12-04")).toBe(false);
  });
});

describe("balances", () => {
  // The sample scenario from the problem statement (amounts in paise).
  const ex: ExpenseLite[] = [
    { id: "hotel", amount: 900000, date: "2026-12-01", payerId: "aman", category: "stay", splitType: "equal", participants: ["aman", "riya", "karan"] },
    { id: "dinner", amount: 240000, date: "2026-12-02", payerId: "riya", category: "food", splitType: "equal", participants: ["aman", "riya", "karan"] },
    { id: "scooter", amount: 120000, date: "2026-12-04", payerId: "karan", category: "transport", splitType: "equal", participants: ["aman", "riya", "karan", "neha"] },
  ];
  it("matches the Rajasthan sample", () => {
    const n = netBalances(["aman", "riya", "karan", "neha"], ex);
    expect(n).toEqual({ aman: 490000, riya: -170000, karan: -290000, neha: -30000 });
    expect(sum(n)).toBe(0);
    const t = minimizeTransfers(n);
    expect(t).toHaveLength(3);
    expect(t.every((x) => x.to === "aman")).toBe(true);
  });
  it("payer's own share is not owed to themselves", () => {
    const l = computeLedger(["a", "b"], [{ id: "1", amount: 1000, date: "d", payerId: "a", category: "food", splitType: "equal", participants: ["a", "b"] }]);
    expect(l.a.net).toBe(500);
    expect(l.b.net).toBe(-500);
  });
  it("settlements reduce balances", () => {
    const n = netBalances(["aman", "riya", "karan", "neha"], ex, [{ fromId: "neha", toId: "aman", amount: 30000 }]);
    expect(n.neha).toBe(0);
    expect(n.aman).toBe(460000);
  });
  it("balances always sum to zero", () => {
    const ids = ["a", "b", "c", "d", "e"];
    for (let t = 0; t < 300; t++) {
      const es: ExpenseLite[] = Array.from({ length: 8 }, (_, i) => ({
        id: String(i),
        amount: 1 + Math.floor(Math.random() * 100000),
        date: "2026-12-01",
        payerId: ids[Math.floor(Math.random() * 5)],
        category: "food",
        splitType: "equal",
        participants: ids.filter(() => Math.random() > 0.3).concat("a"),
      }));
      expect(sum(netBalances(ids, es))).toBe(0);
    }
  });
});

describe("settlement", () => {
  it("cancels circular debts A→B→C→A", () => {
    expect(minimizeTransfers({ a: 0, b: 0, c: 0 })).toEqual([]);
    // A owes B 100, B owes C 100, C owes A 100: nets all zero.
    const n = { a: -100 + 100, b: 100 - 100, c: 100 - 100 };
    expect(minimizeTransfers(n)).toEqual([]);
  });
  it("beats greedy on {+5,+4,-4,-3,-2}", () => {
    const n = { p: 500, q: 400, r: -400, s: -300, t: -200 };
    expect(greedy(Object.keys(n), n).length).toBe(4);
    const opt = minimizeTransfers(n);
    expect(opt.length).toBe(3);
    const after = { ...n } as Record<string, number>;
    for (const x of opt) {
      after[x.from] += x.amount;
      after[x.to] -= x.amount;
    }
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
  });
  it("is at most n-1 and always settles everything (random)", () => {
    for (let t = 0; t < 200; t++) {
      const k = 2 + Math.floor(Math.random() * 9);
      const vals = Array.from({ length: k - 1 }, () => Math.floor(Math.random() * 2000) - 1000);
      vals.push(-vals.reduce((a, b) => a + b, 0));
      const n = Object.fromEntries(vals.map((v, i) => [`m${i}`, v]));
      const tr = minimizeTransfers(n);
      const nz = vals.filter((v) => v !== 0).length;
      expect(tr.length).toBeLessThanOrEqual(Math.max(0, nz - 1));
      expect(tr.length).toBeLessThanOrEqual(greedy(Object.keys(n), n).length);
      const after = { ...n };
      for (const x of tr) {
        expect(x.amount).toBeGreaterThan(0);
        after[x.from] += x.amount;
        after[x.to] -= x.amount;
      }
      expect(Object.values(after).every((v) => v === 0)).toBe(true);
    }
  });
  it("is deterministic", () => {
    const n = { z: 300, y: -100, x: -200, w: 0 };
    expect(minimizeTransfers(n)).toEqual(minimizeTransfers({ ...n }));
  });
});

describe("route split (cab with people getting off at different stops)", () => {
  it("shares each segment among riders on board", () => {
    // 3 segments of equal length, ₹900. A rides all, B rides 0-2, C rides only segment 0.
    const s = splitByRoute(90000, [1, 1, 1], [
      { id: "a", boardAt: 0, alightAt: 3 },
      { id: "b", boardAt: 0, alightAt: 2 },
      { id: "c", boardAt: 0, alightAt: 1 },
    ]);
    // seg0: 300/3=100 each; seg1: 300/2=150 (a,b); seg2: 300 (a)
    expect(s).toEqual({ a: 55000, b: 25000, c: 10000 });
    expect(sum(s)).toBe(90000);
  });
  it("respects distance weights and stays exact", () => {
    const s = splitByRoute(100001, [120000, 35000], [
      { id: "a", boardAt: 0, alightAt: 2 },
      { id: "b", boardAt: 1, alightAt: 2 },
    ]);
    expect(sum(s)).toBe(100001);
    expect(s.a).toBeGreaterThan(s.b);
  });
});

describe("parse / format", () => {
  it("parses without floats", () => {
    expect(parseAmount("1,240.5")).toBe(124050);
    expect(parseAmount("0.1")).toBe(10);
    expect(parseAmount("1200+450")).toBe(165000);
    expect(parseAmount("12.345")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("1000", "JPY")).toBe(1000);
  });
  it("formats Indian style", () => {
    expect(formatMoney(12450000)).toBe("₹1,24,500");
    expect(formatMoney(33334)).toBe("₹333.34");
    expect(formatMoney(-38000)).toBe("−₹380");
  });
});
