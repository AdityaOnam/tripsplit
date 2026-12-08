import type { MemberId, Transfer } from "./types";

/** Above this many non-zero balances we use the greedy method (exact DP is O(2^n · n)). */
export const EXACT_LIMIT = 16;

/**
 * Debt simplification with the minimum number of transfers.
 *
 * With n people holding non-zero balances, any plan needs at least n - k transfers, where k is the
 * largest number of disjoint zero-sum groups the people can be split into, and that bound is achievable.
 * Finding k is NP-hard (Verhoeff 2004, via subset-sum), but for trip-sized groups a bitmask DP is exact:
 *   dp[mask] = max zero-sum groups that `mask` can be partitioned into
 *            = max_i dp[mask \ {i}] + (sum[mask] == 0 ? 1 : 0)
 * Each group is then settled greedily with |group| - 1 transfers.
 * Cycles such as A→B→C→A cancel out automatically because only net balances are used.
 * Output is deterministic: ties break on member id order.
 */
export function minimizeTransfers(nets: Record<MemberId, number>): Transfer[] {
  const people = Object.keys(nets)
    .filter((id) => nets[id] !== 0)
    .sort();
  const total = people.reduce((a, id) => a + nets[id], 0);
  if (total !== 0) throw new Error(`Balances do not sum to zero (${total})`);
  if (people.length === 0) return [];
  if (people.length > EXACT_LIMIT) return greedy(people, nets);

  const n = people.length;
  const full = (1 << n) - 1;
  // Subset sums. Float64 holds integers exactly up to 2^53, far beyond any trip total in paise.
  const sum = new Float64Array(1 << n);
  for (let mask = 1; mask <= full; mask++) {
    const low = 31 - Math.clz32(mask & -mask);
    sum[mask] = sum[mask & (mask - 1)] + nets[people[low]];
  }
  const dp = new Int16Array(1 << n);
  for (let mask = 1; mask <= full; mask++) {
    let best = 0;
    for (let i = 0; i < n; i++) if (mask & (1 << i)) best = Math.max(best, dp[mask ^ (1 << i)]);
    dp[mask] = best + (sum[mask] === 0 ? 1 : 0);
  }

  // Reconstruct the groups by walking back from the full set.
  const groups: string[][] = [];
  let mask = full;
  let groupStart = full;
  while (mask) {
    const gain = sum[mask] === 0 ? 1 : 0;
    let next = -1;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i) && dp[mask ^ (1 << i)] + gain === dp[mask]) {
        next = mask ^ (1 << i);
        break;
      }
    }
    mask = next;
    if (mask === 0 || sum[mask] === 0) {
      const g = groupStart & ~mask;
      groups.push(people.filter((_, i) => g & (1 << i)));
      groupStart = mask;
    }
  }

  const out: Transfer[] = [];
  for (const g of groups) out.push(...greedy(g, nets));
  return out;
}

/** Largest debtor pays largest creditor. Always at most n - 1 transfers. */
export function greedy(people: MemberId[], nets: Record<MemberId, number>): Transfer[] {
  const bal = new Map(people.map((id) => [id, nets[id]]));
  const out: Transfer[] = [];
  for (;;) {
    let cred: MemberId | null = null;
    let debt: MemberId | null = null;
    for (const id of [...bal.keys()].sort()) {
      const v = bal.get(id)!;
      if (v > 0 && (cred === null || v > bal.get(cred)!)) cred = id;
      if (v < 0 && (debt === null || v < bal.get(debt)!)) debt = id;
    }
    if (cred === null || debt === null) break;
    const amt = Math.min(bal.get(cred)!, -bal.get(debt)!);
    out.push({ from: debt, to: cred, amount: amt });
    bal.set(cred, bal.get(cred)! - amt);
    bal.set(debt, bal.get(debt)! + amt);
  }
  return out;
}

/** Naive pairwise debts (who owes whom per expense), used only to show how much simplification saved. */
export function naiveTransferCount(pairs: { from: MemberId; to: MemberId }[]): number {
  return new Set(pairs.filter((p) => p.from !== p.to).map((p) => `${p.from}>${p.to}`)).size;
}
