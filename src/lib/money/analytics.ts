import { computeLedger } from "./balances";
import { computeShares } from "./split";
import { CATEGORIES, type Category, type ExpenseLite, type MemberId, type SettlementLite } from "./types";

export function listDays(start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (d <= last && out.length < 366) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function tripAnalytics(
  memberIds: MemberId[],
  expenses: ExpenseLite[],
  settlements: SettlementLite[],
  startDate: string,
  endDate: string,
) {
  const live = expenses.filter((e) => !e.deleted);
  const total = live.reduce((a, e) => a + e.amount, 0);

  const byCategory: Record<Category, number> = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  for (const e of live) byCategory[e.category] += e.amount;

  const first = live.reduce((m, e) => (e.date < m ? e.date : m), startDate);
  const last = live.reduce((m, e) => (e.date > m ? e.date : m), endDate);
  const days = listDays(first, last);
  const byDay = days.map((date, i) => {
    const dayExp = live.filter((e) => e.date === date);
    const cats = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
    dayExp.forEach((e) => (cats[e.category] += e.amount));
    return { date, day: i + 1, total: dayExp.reduce((a, e) => a + e.amount, 0), ...cats };
  });

  const ledger = computeLedger(memberIds, live, settlements);
  const consumedByCat: Record<MemberId, Record<Category, number>> = {};
  for (const e of live) {
    for (const [id, s] of Object.entries(computeShares(e))) {
      consumedByCat[id] ??= Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
      consumedByCat[id][e.category] += s;
    }
  }

  const tripDays = listDays(startDate, endDate).length || 1;
  const biggest = [...live].sort((a, b) => b.amount - a.amount).slice(0, 5);
  return { total, byCategory, byDay, ledger, consumedByCat, perDay: Math.round(total / tripDays), tripDays, biggest };
}
