import { NextResponse } from "next/server";

/**
 * Gemini-powered suggestions for a stop (places, local food, getting around).
 * Suggestions only: never used for money. The key stays on the server, and every
 * failure (no key, quota, timeout) returns 503 so the client shows its offline fallback.
 */

/** Best-effort per-instance limit (8 a minute per IP). Old entries are swept so the map can't grow without bound. */
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  if (hits.size > 5_000) for (const [k, v] of hits) if (now - v[v.length - 1] >= 60_000) hits.delete(k);
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > 8;
}

export async function POST(req: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return NextResponse.json({ error: "AI suggestions are not configured" }, { status: 503 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  if (limited(ip)) return NextResponse.json({ error: "Too many requests, try again in a minute" }, { status: 429 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  // Only plain text reaches the prompt: letters, digits and light punctuation, 80 chars per field.
  const clean = (s: unknown) => (typeof s === "string" ? s : "").replace(/[^\p{L}\p{N} ,.'()-]/gu, "").slice(0, 80);
  const place = clean(body.place);
  if (!place) return NextResponse.json({ error: "Missing place" }, { status: 400 });

  const prompt = `You are a concise local travel guide for a group of Indian college friends on a budget trip.
Stop: ${place}${body.prev ? `, arriving from ${clean(body.prev)}` : ""}${body.mode ? ` by ${clean(body.mode)}` : ""}${body.next ? `, heading next to ${clean(body.next)}` : ""}.
${body.nights ? `Time here: ${clean(body.nights)}.` : ""}${body.month ? ` Month: ${clean(body.month)}.` : ""}
Reply in plain text with exactly these four short sections, each 2-3 bullet points starting with "- ":
Must see
Local food to try
Getting around
Next leg tip
Keep every bullet under 18 words. Mention rough costs in rupees where useful. No intro, no markdown headings symbols.`;

  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12_000);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.6, maxOutputTokens: 600 } }),
      signal: ctrl.signal,
    });
    if (!r.ok) return NextResponse.json({ error: r.status === 429 ? "Daily AI quota reached" : "AI service unavailable" }, { status: 503 });
    const j = await r.json();
    const text: string = j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
    if (!text.trim()) return NextResponse.json({ error: "Empty answer" }, { status: 503 });
    return NextResponse.json({ text: text.trim(), model });
  } catch {
    return NextResponse.json({ error: "AI service timed out" }, { status: 503 });
  } finally {
    clearTimeout(timer);
  }
}
