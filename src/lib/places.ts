"use client";
import { useEffect, useState } from "react";

/**
 * Destination photos from Wikipedia (free, no key, CORS-enabled) and live weather from
 * Open-Meteo (free, no key). Both are cached and fail silently to a gradient / no chip.
 */

export interface PlacePhoto {
  src: string; // ~1280px for heroes
  thumb: string; // 330px (a Wikimedia standard size) for markers
  title: string;
  page: string;
}

const mem = new Map<string, Promise<PlacePhoto | null>>();

/**
 * Photos bundled in /public/places so the landing page and demo trip never depend on a live
 * Wikipedia lookup (which can be slow, blocked or rate-limited). Wikimedia Commons, credited.
 */
const BUNDLED: Record<string, PlacePhoto> = Object.fromEntries(
  (
    [
      ["delhi", "Delhi"],
      ["jaipur", "Jaipur"],
      ["ajmer", "Ajmer"],
      ["pushkar", "Pushkar"],
      ["udaipur", "Udaipur"],
      ["lake pichola", "Lake Pichola"],
    ] as const
  ).map(([key, title]) => {
    const slug = key.replace(/ /g, "-");
    return [key, { src: `/places/${slug}.jpg`, thumb: `/places/${slug}-thumb.jpg`, title, page: `https://en.wikipedia.org/wiki/${title.replace(/ /g, "_")}` }];
  }),
);

export function bundledPhoto(name?: string | null): PlacePhoto | null {
  return name ? (BUNDLED[name.trim().toLowerCase()] ?? null) : null;
}

function sized(url: string, width: number): string {
  // upload.wikimedia.org/wikipedia/commons/a/ab/File.jpg -> .../commons/thumb/a/ab/File.jpg/{w}px-File.jpg
  const clean = url.split("?")[0];
  const m = clean.match(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/[^/]+)\/(?!thumb\/)(\w)\/(\w\w)\/([^/]+)$/);
  if (!m) return clean;
  const [, root, a, ab, file] = m;
  const isSvg = /\.svg$/i.test(file);
  return `${root}/thumb/${a}/${ab}/${file}/${width}px-${file}${isSvg ? ".png" : ""}`;
}

async function fetchSummary(title: string) {
  const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}?redirect=true`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`wiki ${r.status}`); // transient (429/5xx): don't cache as "no photo"
  const j = await r.json();
  if (j.type === "disambiguation") return null;
  const orig: string | undefined = j.originalimage?.source;
  if (!orig || (j.originalimage?.width ?? 0) < 600) return null;
  return { orig, width: j.originalimage.width as number, title: j.title as string, page: j.content_urls?.desktop?.page as string };
}

export function getPlacePhoto(name: string): Promise<PlacePhoto | null> {
  const key = name.trim().toLowerCase();
  if (!key) return Promise.resolve(null);
  if (BUNDLED[key]) return Promise.resolve(BUNDLED[key]);
  const hit = mem.get(key);
  if (hit) return hit;
  const p = (async () => {
    try {
      const cached = localStorage.getItem(`photo2:${key}`);
      if (cached) return JSON.parse(cached) as PlacePhoto | null;
    } catch {}
    let s = null;
    try {
      s = (await fetchSummary(name.trim())) ?? (await fetchSummary(`${name.trim()}, India`));
    } catch {
      mem.delete(key); // offline or rate-limited: don't cache the failure, retry next time
      return null;
    }
    const out = s ? { src: s.width > 1280 ? sized(s.orig, 1280) : s.orig.split("?")[0], thumb: sized(s.orig, 330), title: s.title, page: s.page } : null;
    try {
      localStorage.setItem(`photo2:${key}`, JSON.stringify(out));
    } catch {}
    return out;
  })();
  mem.set(key, p);
  return p;
}

export function usePlacePhoto(name?: string | null) {
  const [photo, setPhoto] = useState<PlacePhoto | null | undefined>(() => bundledPhoto(name) ?? undefined);
  useEffect(() => {
    let live = true;
    if (!name) return;
    getPlacePhoto(name).then((p) => live && setPhoto(p));
    return () => {
      live = false;
    };
  }, [name]);
  return photo;
}

/** Deterministic warm gradient for places without a photo. */
export function placeGradient(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  const hues = [18, 32, 190, 168, 205, 350];
  const a = hues[h % hues.length];
  return `linear-gradient(135deg, hsl(${a} 62% 52%), hsl(${(a + 40) % 360} 55% 32%))`;
}

// ---------------- Weather ----------------

export interface Weather {
  temp: number;
  code: number;
  label: string;
  icon: "sun" | "cloud-sun" | "cloud" | "rain" | "storm" | "snow" | "fog";
  daily?: { date: string; max: number; min: number; code: number }[];
}

function describe(code: number): Pick<Weather, "label" | "icon"> {
  if (code === 0) return { label: "Clear", icon: "sun" };
  if (code <= 2) return { label: "Partly cloudy", icon: "cloud-sun" };
  if (code === 3) return { label: "Cloudy", icon: "cloud" };
  if (code === 45 || code === 48) return { label: "Fog", icon: "fog" };
  if (code >= 95) return { label: "Thunderstorm", icon: "storm" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: "Snow", icon: "snow" };
  return { label: "Rain", icon: "rain" };
}

const wmem = new Map<string, Promise<Weather | null>>();
export function getWeather(lat: number, lng: number): Promise<Weather | null> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const hit = wmem.get(key);
  if (hit) return hit;
  const p = fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=7`,
  )
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!j?.current) return null;
      const code = j.current.weather_code as number;
      return {
        temp: Math.round(j.current.temperature_2m),
        code,
        ...describe(code),
        daily: (j.daily?.time ?? []).map((date: string, i: number) => ({
          date,
          max: Math.round(j.daily.temperature_2m_max[i]),
          min: Math.round(j.daily.temperature_2m_min[i]),
          code: j.daily.weather_code[i],
        })),
      } as Weather;
    })
    .catch(() => null);
  wmem.set(key, p);
  return p;
}

export function useWeather(lat?: number | null, lng?: number | null) {
  const [w, setW] = useState<Weather | null>(null);
  useEffect(() => {
    let live = true;
    if (lat == null || lng == null) return;
    getWeather(lat, lng).then((x) => live && setW(x));
    return () => {
      live = false;
    };
  }, [lat, lng]);
  return w;
}

export const weatherDescribe = describe;
