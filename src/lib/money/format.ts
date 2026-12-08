/** Currency helpers. Money is always integer minor units; parsing never goes through floats. */

export function currencyExponent(currency: string): number {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/** '1,240.5' -> 124050 (INR). Returns null for invalid input. Supports simple a+b-c arithmetic. */
export function parseAmount(input: string, currency = "INR"): number | null {
  const exp = currencyExponent(currency);
  const cleaned = input.replace(/[,\s₹$€£]/g, "");
  if (!cleaned) return null;
  const terms = cleaned.match(/[+-]?[^+-]+/g);
  if (!terms) return null;
  let total = 0;
  for (const t of terms) {
    const m = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(t);
    if (!m || (m[2] === "" && (m[3] ?? "") === "")) return null;
    const frac = (m[3] ?? "").padEnd(exp, "0");
    if (frac.length > exp) return null;
    const v = Number(m[2] || "0") * 10 ** exp + Number(frac || "0");
    total += m[1] === "-" ? -v : v;
  }
  return Number.isSafeInteger(total) ? total : null;
}

const fmtCache = new Map<string, Intl.NumberFormat>();
function nf(currency: string, frac: number) {
  const key = `${currency}:${frac}`;
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      minimumFractionDigits: frac,
      maximumFractionDigits: frac,
    });
    fmtCache.set(key, f);
  }
  return f;
}

/** 12450000 -> '₹1,24,500' ; 33334 -> '₹333.34'. Whole amounts drop the trailing .00 */
export function formatMoney(minor: number, currency = "INR", opts: { sign?: boolean; exact?: boolean } = {}): string {
  const exp = currencyExponent(currency);
  const abs = Math.abs(minor);
  const whole = abs % 10 ** exp === 0;
  const s = nf(currency, whole && !opts.exact ? 0 : exp).format(abs / 10 ** exp);
  if (minor < 0) return `−${s}`;
  if (opts.sign && minor > 0) return `+${s}`;
  return s;
}

/** Short axis labels: ₹12k, ₹1.2L, ₹3.4Cr */
export function formatShort(minor: number, currency = "INR"): string {
  const v = minor / 10 ** currencyExponent(currency);
  const sym = nf(currency, 0).formatToParts(0).find((p) => p.type === "currency")?.value ?? "";
  if (currency === "INR") {
    if (v >= 1e7) return `${sym}${trim(v / 1e7)}Cr`;
    if (v >= 1e5) return `${sym}${trim(v / 1e5)}L`;
  }
  if (v >= 1e3) return `${sym}${trim(v / 1e3)}k`;
  return `${sym}${Math.round(v)}`;
}
function trim(n: number) {
  return n.toFixed(1).replace(/\.0$/, "");
}

export function toMajorString(minor: number, currency = "INR"): string {
  const exp = currencyExponent(currency);
  return (minor / 10 ** exp).toFixed(exp);
}
