"use client";
import { useMemo } from "react";
import { computeLedger, minimizeTransfers, computeShares, type ExpenseLite, type MemberLedger, type Transfer } from "./money";
import { toExpenseLite, useLoadedTrip } from "./useTrip";
import type { Expense, Member } from "./types";

export interface Derived {
  live: Expense[];
  byId: Map<string, Member>;
  ledger: Record<string, MemberLedger>;
  transfers: Transfer[];
  total: number;
  shareOf: (e: Expense) => Record<string, number>;
  name: (id: string) => string;
}

/**
 * Expenses the money maths can use. The rules can't check that an exact split adds up or that the payer and
 * participants are trip members, so one malformed doc (written outside the app) is dropped here on its own
 * instead of failing the whole ledger and zeroing every balance.
 */
export function usableExpenses(memberIds: string[], lites: ExpenseLite[]): ExpenseLite[] {
  const known = new Set(memberIds);
  return lites.filter((e) => {
    if (!known.has(e.payerId) || !e.participants.every((p) => known.has(p))) return false;
    try {
      computeShares(e);
      return true;
    } catch {
      return false;
    }
  });
}

export function useDerived(): Derived {
  const { members, expenses, settlements } = useLoadedTrip();
  return useMemo(() => {
    const live = expenses.filter((e) => !e.deleted).sort((a, b) => (b.date === a.date ? (b.createdAt ?? 0) - (a.createdAt ?? 0) : b.date.localeCompare(a.date)));
    const byId = new Map(members.map((m) => [m.id, m]));
    const ids = members.map((m) => m.id);
    const lites = usableExpenses(ids, live.map(toExpenseLite));
    let ledger: Record<string, MemberLedger> = {};
    try {
      ledger = computeLedger(ids, lites, settlements);
    } catch {
      ledger = {};
    }
    const nets = Object.fromEntries(Object.entries(ledger).map(([id, l]) => [id, l.net]));
    let transfers: Transfer[] = [];
    try {
      transfers = minimizeTransfers(nets);
    } catch {
      transfers = [];
    }
    const cache = new Map<string, Record<string, number>>();
    const shareOf = (e: Expense) => {
      const k = `${e.id}:${e.version}`;
      let s = cache.get(k);
      if (!s) {
        try {
          s = computeShares(toExpenseLite(e));
        } catch {
          s = {};
        }
        cache.set(k, s);
      }
      return s;
    };
    return {
      live,
      byId,
      ledger,
      transfers,
      total: live.reduce((a, e) => a + e.amount, 0),
      shareOf,
      name: (id: string) => byId.get(id)?.name ?? "Someone",
    };
  }, [members, expenses, settlements]);
}

/** Category guess from the title — deterministic keyword match, user can override with one tap. */
export function guessCategory(title: string): import("./money").Category | null {
  const t = title.toLowerCase();
  const rules: [RegExp, import("./money").Category][] = [
    [/hotel|hostel|airbnb|stay|room|homestay|resort|oyo|zostel|camp|booking/, "stay"],
    [/uber|ola|rapido|auto|cab|taxi|train|irctc|bus|volvo|flight|fuel|petrol|diesel|toll|parking|metro|ferry|scoot|bike rent|rental|ticket to|fare/, "transport"],
    [/dinner|lunch|breakfast|chai|tea|coffee|zomato|swiggy|food|snack|thali|maggi|dhaba|cafe|restaurant|drinks|beer|juice|lassi|biryani|pizza|ice cream|water/, "food"],
    [/entry|ticket|trek|rafting|museum|fort|tour|guide|safari|boat|paraglid|activity|show|park|cruise|camel/, "activities"],
    [/shop|souvenir|market|gift|clothes|bazaar|mall|sim|medicine|pharmacy/, "shopping"],
  ];
  for (const [re, c] of rules) if (re.test(t)) return c;
  return null;
}
