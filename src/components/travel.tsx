"use client";
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Snowflake, Sun } from "@phosphor-icons/react";
import { useState } from "react";
import { placeGradient, usePlacePhoto, useWeather, type Weather } from "@/lib/places";
import { cx } from "./ui";

const W_ICON = { sun: Sun, "cloud-sun": CloudSun, cloud: Cloud, rain: CloudRain, storm: CloudLightning, snow: Snowflake, fog: CloudFog };

export function WeatherIcon({ w, size = 16 }: { w: Pick<Weather, "icon">; size?: number }) {
  const I = W_ICON[w.icon];
  return <I size={size} weight="fill" />;
}

/** Live weather at a place (Open-Meteo). Renders nothing until it loads or if it fails. */
export function WeatherChip({ lat, lng, className, dark }: { lat?: number | null; lng?: number | null; className?: string; dark?: boolean }) {
  const w = useWeather(lat, lng);
  if (!w) return null;
  return (
    <span
      className={cx(
        "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold",
        dark ? "bg-black/35 text-white backdrop-blur-sm" : "bg-sky-soft text-sky",
        className,
      )}
      title={`${w.label} now`}
    >
      <WeatherIcon w={w} size={14} /> {w.temp}°
    </span>
  );
}

/** Destination photo with a soft fade-in, falling back to a warm gradient. `priority` is for the one above-the-fold hero; everything else lazy-loads, so React does not preload it. */
export function PlaceImage({ name, className, size = "src", children, overlay = true, priority = false }: { name: string; className?: string; size?: "src" | "thumb"; children?: React.ReactNode; overlay?: boolean; priority?: boolean }) {
  const photo = usePlacePhoto(name);
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={cx("relative overflow-hidden", className)} style={{ background: placeGradient(name) }}>
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={size === "thumb" ? photo.thumb : photo.src}
          alt={photo.title}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding="async"
          ref={(el) => {
            if (el?.complete && el.naturalWidth > 0 && !loaded) setLoaded(true);
          }}
          onLoad={() => setLoaded(true)}
          className={cx("absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-700", loaded ? "scale-100 opacity-100" : "scale-105 opacity-0")}
          referrerPolicy="no-referrer"
        />
      )}
      {overlay && <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/20" />}
      {children && <div className="relative h-full">{children}</div>}
    </div>
  );
}

export function PhotoCredit({ name }: { name: string }) {
  const photo = usePlacePhoto(name);
  if (!photo) return null;
  return (
    <a href={photo.page} target="_blank" rel="noreferrer" className="text-[10px] text-white/70 hover:text-white">
      Photo: Wikipedia · {photo.title}
    </a>
  );
}

/** Small round photo avatar for a place. */
export function PlaceDot({ name, size = 44, ring, square }: { name: string; size?: number; ring?: boolean; square?: boolean }) {
  const photo = usePlacePhoto(name);
  return (
    <span
      className={cx("block shrink-0 overflow-hidden", square ? "rounded-[16px]" : "rounded-full", ring && "ring-[3px] ring-surface")}
      style={{ width: size, height: size, background: placeGradient(name) }}
    >
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.thumb} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
      )}
    </span>
  );
}
