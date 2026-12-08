import type { MemberLite, MemberId } from "./types";

/** Late-joiner / early-leaver rule: is the member on the trip on this date (inclusive window)? */
export function isActiveOn(m: Pick<MemberLite, "intervals">, date: string): boolean {
  return m.intervals.some((iv) => iv.from <= date && (iv.to === null || date <= iv.to));
}

/** Default participants of an expense dated `date`: everyone present that day, in member order. */
export function eligibleParticipants(members: MemberLite[], date: string): MemberId[] {
  return members.filter((m) => isActiveOn(m, date)).map((m) => m.id);
}

/** Participants charged outside their presence window, which needs an explicit admin override. */
export function outOfWindow(members: MemberLite[], participants: MemberId[], date: string): MemberId[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  return participants.filter((id) => {
    const m = byId.get(id);
    return m ? !isActiveOn(m, date) : true;
  });
}

/** Human explanation of why someone is not active on a date. */
export function inactiveReason(m: Pick<MemberLite, "intervals">, date: string): string | null {
  if (isActiveOn(m, date)) return null;
  const sorted = [...m.intervals].sort((a, b) => a.from.localeCompare(b.from));
  const next = sorted.find((iv) => iv.from > date);
  const prev = [...sorted].reverse().find((iv) => iv.to !== null && iv.to < date);
  if (next && (!prev || sorted.indexOf(next) === 0)) return `Joined ${next.from}`;
  if (prev) return `Left after ${prev.to}`;
  return "Not on the trip";
}
