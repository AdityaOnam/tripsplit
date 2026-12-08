/** Date helpers. Calendar dates are 'YYYY-MM-DD' strings in the trip's timezone. */

export function todayIn(tz = "Asia/Kolkata"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function nowLocalIn(tz = "Asia/Kolkata"): string {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

function asDate(d: string) {
  return new Date(`${d.slice(0, 10)}T00:00:00Z`);
}

export function addDays(d: string, n: number): string {
  const x = asDate(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}

export function diffDays(a: string, b: string): number {
  return Math.round((asDate(b).getTime() - asDate(a).getTime()) / 86400000);
}

/** 'Sat 14 Dec' */
export function fmtDay(d: string): string {
  return asDate(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}
/** '14 Dec' */
export function fmtShort(d: string): string {
  return asDate(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}
export function fmtRange(a: string, b: string): string {
  const A = asDate(a);
  const B = asDate(b);
  const sameMonth = A.getUTCMonth() === B.getUTCMonth() && A.getUTCFullYear() === B.getUTCFullYear();
  if (a === b) return fmtShort(a);
  return sameMonth ? `${A.getUTCDate()}–${fmtShort(b)}` : `${fmtShort(a)} – ${fmtShort(b)}`;
}
/** 'Sat 14 Dec · 06:10' */
export function fmtDateTime(s?: string | null): string {
  if (!s) return "";
  return `${fmtDay(s)} · ${s.slice(11, 16)}`;
}
export function minutesBetween(a?: string | null, b?: string | null): number | null {
  // Strict 'YYYY-MM-DDTHH:MM': Date parsing is lenient and would turn junk into a huge gap.
  const ok = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
  if (!a || !b || !ok.test(a) || !ok.test(b)) return null;
  const A = new Date(`${a}:00Z`).getTime();
  const B = new Date(`${b}:00Z`).getTime();
  if (Number.isNaN(A) || Number.isNaN(B)) return null;
  return Math.round((B - A) / 60000);
}
export function fmtDuration(min: number | null | undefined): string {
  if (min == null || min < 0) return "";
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h >= 24) {
    const d = Math.floor(h / 24);
    const rh = h % 24;
    return rh ? `${d}d ${rh}h` : `${d}d`;
  }
  return m ? `${h}h ${m}m` : `${h}h`;
}
/** Stay length label: '2 nights' or '5h stop' */
export function fmtStay(arrive?: string | null, depart?: string | null): string {
  if (!arrive || !depart) return "";
  const nights = diffDays(arrive, depart);
  if (nights >= 1) return `${nights} night${nights > 1 ? "s" : ""}`;
  const m = minutesBetween(arrive, depart);
  return m != null && m > 0 ? `${fmtDuration(m)} stop` : "";
}
export function relTime(ms?: number): string {
  if (!ms) return "just now";
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
