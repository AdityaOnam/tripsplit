"use client";
import type { Mode } from "./types";
import { MODE_SPEED } from "./types";

/** Free, key-less services. Every call has a timeout and a fallback so the app never depends on them. */

function withTimeout(ms: number) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  return { signal: c.signal, done: () => clearTimeout(t) };
}

export async function geocode(q: string): Promise<{ lat: number; lng: number; label: string } | null> {
  const key = `geo:${q.trim().toLowerCase()}`;
  try {
    const cached = localStorage.getItem(key);
    if (cached) return JSON.parse(cached);
  } catch {}
  const t = withTimeout(6000);
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`, {
      signal: t.signal,
      headers: { "Accept-Language": "en" },
    });
    if (!r.ok) return null;
    const j = await r.json();
    if (!j?.[0]) return null;
    const out = { lat: Number(j[0].lat), lng: Number(j[0].lon), label: String(j[0].display_name ?? q) };
    try {
      localStorage.setItem(key, JSON.stringify(out));
    } catch {}
    return out;
  } catch {
    return null;
  } finally {
    t.done();
  }
}

export interface PlaceHit {
  name: string;
  /** "Bihar, India": tells apart places that share a name. */
  detail: string;
  lat: number;
  lng: number;
}

type PhotonFeature = { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> };

const MINOR_PLACES = new Set(["neighbourhood", "quarter", "suburb", "hamlet", "isolated_dwelling", "locality", "city_block", "plot", "farm"]);
const placeCache = new Map<string, { hits: PlaceHit[]; fuzzy: boolean }>();

async function photon(q: string, placesOnly: boolean, signal?: AbortSignal): Promise<PhotonFeature[]> {
  // Photon is OpenStreetMap search built for type-ahead, with typo tolerance. Biased towards India, not limited to it.
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=10&lang=en&lat=22&lon=79${placesOnly ? "&osm_tag=place" : ""}`;
  const r = await fetch(url, { signal });
  if (!r.ok) return [];
  return ((await r.json())?.features ?? []) as PhotonFeature[];
}

function toHit(name: string | undefined, f: PhotonFeature): PlaceHit | null {
  if (!name) return null;
  const p = f.properties;
  const [lng, lat] = f.geometry.coordinates;
  const detail = [p.state, p.country].filter((x, i, a) => x && x !== name && a.indexOf(x) === i).join(", ");
  return { name, detail, lat, lng };
}

function dedupe(hits: (PlaceHit | null)[]) {
  const seen = new Set<string>();
  return hits.filter((h): h is PlaceHit => {
    if (!h) return false;
    const k = `${h.name.toLowerCase()}|${h.detail}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Closest-name place search for the stop and trip inputs. Towns and cities come first. When a badly misspelt
 * name matches no place ("muzzafarfur"), it falls back to any match (an airport, a road) and suggests the town
 * that match is in, flagged `fuzzy` so the UI can say "Did you mean".
 */
export async function searchPlaces(q: string, signal?: AbortSignal): Promise<{ hits: PlaceHit[]; fuzzy: boolean }> {
  const key = q.trim().toLowerCase();
  if (key.length < 2) return { hits: [], fuzzy: false };
  const cached = placeCache.get(key);
  if (cached) return cached;
  const places = await photon(key, true, signal);
  const major = places.filter((f) => !MINOR_PLACES.has(f.properties.osm_value ?? ""));
  let out = { hits: dedupe((major.length ? major : places).map((f) => toHit(f.properties.name, f))).slice(0, 6), fuzzy: false };
  if (!out.hits.length) {
    const any = await photon(key, false, signal);
    out = { hits: dedupe(any.map((f) => toHit(f.properties.city ?? f.properties.county ?? f.properties.state, f))).slice(0, 4), fuzzy: true };
  }
  placeCache.set(key, out);
  return out;
}

/** Remember a picked place so later geocode() calls for the same name return the same spot. */
export function rememberPlace(hit: PlaceHit) {
  try {
    localStorage.setItem(`geo:${hit.name.trim().toLowerCase()}`, JSON.stringify({ lat: hit.lat, lng: hit.lng, label: `${hit.name}, ${hit.detail}` }));
  } catch {}
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Leg distance and duration: OSRM road routing for surface modes, great-circle for flights, heuristic fallback. */
export async function legEstimate(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
  mode: Mode,
): Promise<{ km: number; minutes: number; source: "osrm" | "estimate" }> {
  const crow = haversineKm(a, b);
  const fallback = () => {
    const factor = mode === "flight" ? 1 : mode === "train" ? 1.2 : 1.3;
    const km = crow * factor;
    const minutes = Math.round((km / MODE_SPEED[mode]) * 60 + (mode === "flight" ? 120 : 0));
    return { km: Math.round(km), minutes, source: "estimate" as const };
  };
  if (mode === "flight" || mode === "ferry" || crow > 2500) return fallback();
  const profile = mode === "walk" ? "foot" : "driving";
  const t = withTimeout(7000);
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/${profile}/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false`, { signal: t.signal });
    if (!r.ok) return fallback();
    const j = await r.json();
    const route = j?.routes?.[0];
    if (!route) return fallback();
    const km = route.distance / 1000;
    // OSRM's demo server only has a car profile; rescale time by mode speed for buses, trains, walking.
    const minutes = mode === "car" || mode === "cab" ? route.duration / 60 : (km / MODE_SPEED[mode]) * 60;
    return { km: Math.round(km), minutes: Math.round(minutes), source: "osrm" };
  } catch {
    return fallback();
  } finally {
    t.done();
  }
}
