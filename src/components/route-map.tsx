"use client";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, Marker, Polyline, TileLayer, useMap, ZoomControl } from "react-leaflet";
import { getPlacePhoto, placeGradient } from "@/lib/places";
import type { Stop } from "@/lib/types";

/**
 * Satellite trip map: dashed animated route, round photo pins for every stop,
 * and a glowing dot that travels the route so the trip feels alive.
 */

/**
 * Camera: frames the whole route, or flies to one focused stop. `padBottom` is the height of
 * whatever covers the bottom of the map (a bottom sheet), so targets land in the visible part.
 */
function Camera({ pts, focus, padBottom }: { pts: [number, number][]; focus: [number, number] | null; padBottom: number }) {
  const map = useMap();
  const started = useRef(false);
  const key = pts.map((p) => p.join(",")).join(";");
  const fk = focus ? focus.join(",") : "";
  useEffect(() => {
    const go = (animate: boolean) => {
      map.invalidateSize();
      if (focus) {
        const z = 10;
        const c = map.unproject(map.project(focus, z).add([0, padBottom / 2]), z);
        if (animate) map.flyTo(c, z, { duration: 1.1, easeLinearity: 0.2 });
        else map.setView(c, z);
      } else if (pts.length === 1) map.setView(pts[0], 9);
      else if (pts.length > 1) {
        const opts = { paddingTopLeft: [50, 90] as [number, number], paddingBottomRight: [50, padBottom + 60] as [number, number], maxZoom: 10 };
        if (animate) map.flyToBounds(L.latLngBounds(pts), { ...opts, duration: 1 });
        else map.fitBounds(L.latLngBounds(pts), opts);
      }
    };
    go(started.current);
    started.current = true;
    const t = setTimeout(() => go(false), 250);
    let last = "";
    const ro = new ResizeObserver(([e]) => {
      const size = `${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`;
      if (last && size !== last) go(false);
      last = size;
    });
    ro.observe(map.getContainer());
    return () => {
      clearTimeout(t);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key, fk, padBottom]);
  return null;
}

/**
 * Laptop gestures, like Google Maps: a two-finger trackpad swipe pans the map in any direction, a pinch
 * (sent by browsers as ctrl + wheel) zooms around the cursor, and a mouse wheel's notched scroll zooms too.
 */
function WheelGestures() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const at = map.mouseEventToContainerPoint(e as unknown as MouseEvent);
      const lines = e.deltaMode === 1;
      // Mouse wheels send whole notches (±100 or ±120, or line units) with no sideways part; trackpads send small fractional steps.
      const notched = lines || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY));
      if (e.ctrlKey) map.setZoomAround(at, map.getZoom() - e.deltaY * 0.012, { animate: false });
      else if (notched) map.setZoomAround(at, map.getZoom() + (e.deltaY < 0 ? 0.5 : -0.5));
      else map.panBy([e.deltaX * (lines ? 20 : 1), e.deltaY * (lines ? 20 : 1)], { animate: false });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [map]);
  return null;
}

/** Points along a gentle great-arc-looking curve for flights (quadratic bezier). */
function arc(a: [number, number], b: [number, number], n = 32): [number, number][] {
  const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const dx = b[1] - a[1];
  const dy = b[0] - a[0];
  const ctrl: [number, number] = [mid[0] + dx * 0.22, mid[1] - dy * 0.22];
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * ctrl[0] + t * t * b[0], u * u * a[1] + 2 * u * t * ctrl[1] + t * t * b[1]];
  });
}

function pinIcon(name: string, index: number, kind: Stop["kind"], photo: string | null, active: boolean, compact = false) {
  const size = (kind === "stop" ? 46 : 54) - (compact ? 14 : 0);
  const bg = photo ? `background-image:url('${photo}')` : `background:${placeGradient(name)}`;
  return L.divIcon({
    className: "ts-pin-wrap",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div class="ts-pin ${active ? "ts-pin-active" : ""}" style="width:${size}px;height:${size}px;${bg}"><span class="ts-pin-n">${index + 1}</span></div><div class="ts-pin-label">${name.replace(/</g, "&lt;")}</div>`,
  });
}

const travellerIcon = L.divIcon({ className: "ts-pin-wrap", iconSize: [18, 18], iconAnchor: [9, 9], html: `<div class="ts-traveller"></div>` });

function Traveller({ pts }: { pts: [number, number][] }) {
  const ref = useRef<L.Marker | null>(null);
  useEffect(() => {
    if (pts.length < 2 || typeof window === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
    const total = seg.reduce((a, b) => a + b, 0) || 1;
    const dur = 4000 + pts.length * 1500;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const f = ((t - t0) % (dur + 1200)) / dur;
      let d = Math.min(1, f) * total;
      let i = 0;
      while (i < seg.length - 1 && d > seg[i]) d -= seg[i++];
      const k = seg[i] ? Math.min(1, d / seg[i]) : 0;
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const lat = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * e;
      const lng = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * e;
      ref.current?.setLatLng([lat, lng]);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pts]);
  if (pts.length < 2) return null;
  return <Marker ref={ref} position={pts[0]} icon={travellerIcon} interactive={false} zIndexOffset={1000} />;
}

export default function RouteMap({
  stops,
  interactive = true,
  padBottom = 40,
  activeId,
  focusId,
  onStopClick,
  className,
}: {
  stops: Pick<Stop, "id" | "name" | "kind" | "lat" | "lng" | "arrivalMode">[];
  interactive?: boolean;
  padBottom?: number;
  activeId?: string | null;
  /** Fly the camera to this stop (null = whole route). */
  focusId?: string | null;
  onStopClick?: (id: string) => void;
  className?: string;
}) {
  const located = stops.filter((s) => s.lat != null && s.lng != null);
  const pts = useMemo(() => located.map((s) => [s.lat!, s.lng!] as [number, number]), [located]);
  const [photos, setPhotos] = useState<Record<string, string | null>>({});
  const names = stops.map((s) => s.name).join("|");
  useEffect(() => {
    stops.forEach((s) =>
      getPlacePhoto(s.name).then((p) => setPhotos((m) => (m[s.name] === (p?.thumb ?? null) ? m : { ...m, [s.name]: p?.thumb ?? null }))),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names]);

  if (located.length === 0)
    return (
      <div className={`grid h-full place-items-center bg-[#1d2b2c] text-sm text-white/70 ${className ?? ""}`}>
        <span className="animate-pulse">Finding your stops on the map…</span>
      </div>
    );

  return (
    <MapContainer
      center={pts[0]}
      zoom={6}
      // Wheel and trackpad gestures are handled by <WheelGestures>; the landing page's preview maps stay still.
      scrollWheelZoom={false}
      zoomSnap={0}
      dragging={interactive}
      touchZoom={interactive}
      doubleClickZoom={interactive}
      keyboard={interactive}
      zoomControl={false}
      attributionControl
      className={`h-full w-full ${className ?? ""}`}
      style={{ background: "#1d2b2c" }}
    >
      <TileLayer
        url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        attribution="Imagery &copy; Esri"
        maxZoom={18}
      />
      <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}" opacity={0.55} />
      {interactive && <ZoomControl position="bottomleft" />}
      {interactive && <WheelGestures />}
      <Camera pts={pts} padBottom={padBottom} focus={(() => {
        const f = focusId ? located.find((x) => x.id === focusId) : null;
        return f ? ([f.lat!, f.lng!] as [number, number]) : null;
      })()} />
      {stops.map((s, i) => {
        if (i === 0) return null;
        const a = stops[i - 1];
        if (a.lat == null || s.lat == null) return null;
        const flight = s.arrivalMode === "flight";
        const live = s.id === activeId; // the leg ending at the highlighted stop: "you're on this leg"
        return (
          <Polyline
            key={`${a.id}-${s.id}-${live ? "live" : ""}`}
            positions={flight ? arc([a.lat, a.lng!], [s.lat, s.lng!]) : [[a.lat, a.lng!], [s.lat, s.lng!]]}
            pathOptions={{
              color: live ? "#ff3d65" : "#ffffff",
              weight: live ? 4.5 : flight ? 2.5 : 3.5,
              opacity: 0.95,
              dashArray: flight ? "1 9" : "7 8",
              lineCap: "round",
              className: `ts-route ts-leg-${Math.min(i, 9)}${live ? " ts-route-live" : ""}`,
            }}
          />
        );
      })}
      <Traveller pts={pts} />
      {stops.map((s, i) =>
        s.lat != null && s.lng != null ? (
          <Marker
            key={s.id}
            position={[s.lat, s.lng]}
            icon={pinIcon(s.name, i, s.kind, photos[s.name] ?? null, s.id === activeId, !interactive)}
            eventHandlers={onStopClick ? { click: () => onStopClick(s.id) } : undefined}
          />
        ) : null,
      )}
    </MapContainer>
  );
}
