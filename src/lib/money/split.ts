import type { ExpenseLite, MemberId } from "./types";

export class SplitError extends Error {}

/**
 * Largest-remainder (Hamilton) apportionment on integers.
 * Splits `total` minor units in proportion to `weights`, so the parts ALWAYS sum to `total`.
 * Ties on the remainder are broken by input order, so callers pass a stable order.
 */
export function apportion(total: number, weights: number[]): number[] {
  if (!Number.isInteger(total) || total < 0) throw new SplitError("Total must be a non-negative integer");
  if (weights.length === 0) throw new SplitError("Nobody to split among");
  if (weights.some((w) => !Number.isInteger(w) || w < 0)) throw new SplitError("Weights must be non-negative integers");
  const W = weights.reduce((a, b) => a + b, 0);
  if (W === 0) throw new SplitError("Weights add up to zero");

  // Use BigInt so total * weight can never lose precision.
  const T = BigInt(total);
  const big = weights.map((w) => BigInt(w));
  const WB = BigInt(W);
  const base = big.map((w) => (T * w) / WB);
  const rem = big.map((w) => (T * w) % WB);
  let left = total - base.reduce((a, b) => a + Number(b), 0);

  const order = weights
    .map((_, i) => i)
    .sort((a, b) => (rem[b] > rem[a] ? 1 : rem[b] < rem[a] ? -1 : a - b));
  const out = base.map((b) => Number(b));
  for (const i of order) {
    if (left === 0) break;
    if (weights[i] === 0) continue;
    out[i] += 1;
    left -= 1;
  }
  return out;
}

/** Equal split: everyone gets floor(total/n); the leftover paise go one each to the first people in order. */
export function splitEqual(total: number, ids: MemberId[]): Record<MemberId, number> {
  const unique = Array.from(new Set(ids));
  const parts = apportion(total, unique.map(() => 1));
  return Object.fromEntries(unique.map((id, i) => [id, parts[i]]));
}

export function splitByWeights(total: number, weights: Record<MemberId, number>, order: MemberId[]): Record<MemberId, number> {
  const ids = order.filter((id) => (weights[id] ?? 0) > 0);
  const parts = apportion(total, ids.map((id) => weights[id]));
  return Object.fromEntries(ids.map((id, i) => [id, parts[i]]));
}

export function validateExact(total: number, exact: Record<MemberId, number>): void {
  let sum = 0;
  for (const [id, v] of Object.entries(exact)) {
    if (!Number.isInteger(v) || v < 0) throw new SplitError(`Invalid amount for ${id}`);
    sum += v;
  }
  if (sum !== total) throw new SplitError(`Shares add up to ${sum}, expected ${total}`);
}

/** Per-member share of one expense, always summing exactly to expense.amount. */
export function computeShares(e: ExpenseLite): Record<MemberId, number> {
  switch (e.splitType) {
    case "equal":
      return splitEqual(e.amount, e.participants);
    case "shares":
      return splitByWeights(e.amount, e.weights ?? {}, e.participants);
    case "exact":
    case "route": {
      const exact = e.exact ?? {};
      validateExact(e.amount, exact);
      const out: Record<MemberId, number> = {};
      for (const [id, v] of Object.entries(exact)) if (v > 0) out[id] = v;
      return out;
    }
  }
}

/**
 * Route-aware split for shared vehicles (cab, rental car) where people ride different
 * parts of the route. Each segment's cost is shared equally by the people on board for it,
 * the airport-game Shapley value (Littlechild & Owen 1973). Segment costs are proportional to
 * `segmentWeights` (distance in metres, or 1 each if unknown). Integer apportionment at
 * both levels keeps the total exact.
 *
 * riders: boardAt / alightAt are segment-boundary indices (0..segments), boardAt < alightAt.
 */
export function splitByRoute(
  total: number,
  segmentWeights: number[],
  riders: { id: MemberId; boardAt: number; alightAt: number }[],
): Record<MemberId, number> {
  const nSeg = segmentWeights.length;
  if (nSeg === 0) throw new SplitError("Route has no segments");
  const used = segmentWeights.map((_, s) => riders.some((r) => r.boardAt <= s && s < r.alightAt));
  if (!used.some(Boolean)) throw new SplitError("Nobody rode any segment");
  // Segments nobody rode carry no cost: redistribute their weight to ridden segments.
  const effective = segmentWeights.map((w, s) => (used[s] ? Math.max(1, Math.round(w)) : 0));
  const segCost = apportion(total, effective);
  const out: Record<MemberId, number> = {};
  for (const r of riders) out[r.id] = 0;
  segCost.forEach((cost, s) => {
    if (cost === 0) return;
    const onBoard = riders.filter((r) => r.boardAt <= s && s < r.alightAt).map((r) => r.id);
    const parts = apportion(cost, onBoard.map(() => 1));
    onBoard.forEach((id, i) => (out[id] += parts[i]));
  });
  return out;
}
