import { computeShares } from "./split";
import type { ExpenseLite, MemberId, SettlementLite } from "./types";

export interface MemberLedger {
  paid: number; // total this member paid for group expenses
  consumed: number; // total share this member owes for expenses
  sent: number; // settlement payments made
  received: number; // settlement payments received
  net: number; // + gets back, - owes
}

/**
 * Net balance per member = paid - consumed + sent - received.
 * Paying for yourself cancels out: if you pay 300 and your share is 100, you get back 200.
 * Invariant: the sum of all nets is exactly 0.
 */
export function computeLedger(
  memberIds: MemberId[],
  expenses: ExpenseLite[],
  settlements: SettlementLite[] = [],
  upToDate?: string,
): Record<MemberId, MemberLedger> {
  const L: Record<MemberId, MemberLedger> = {};
  const touch = (id: MemberId) => (L[id] ??= { paid: 0, consumed: 0, sent: 0, received: 0, net: 0 });
  memberIds.forEach(touch);

  for (const e of expenses) {
    if (e.deleted) continue;
    if (upToDate && e.date > upToDate) continue;
    touch(e.payerId).paid += e.amount;
    for (const [id, share] of Object.entries(computeShares(e))) touch(id).consumed += share;
  }
  for (const s of settlements) {
    if (s.deleted) continue;
    touch(s.fromId).sent += s.amount;
    touch(s.toId).received += s.amount;
  }
  for (const l of Object.values(L)) l.net = l.paid - l.consumed + l.sent - l.received;
  return L;
}

export function netBalances(
  memberIds: MemberId[],
  expenses: ExpenseLite[],
  settlements: SettlementLite[] = [],
): Record<MemberId, number> {
  const L = computeLedger(memberIds, expenses, settlements);
  return Object.fromEntries(Object.entries(L).map(([id, l]) => [id, l.net]));
}
