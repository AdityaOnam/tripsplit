"use client";
import { CaretDown } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { cx } from "./ui";

/** Sheet heights as a fraction of the viewport (peek, half, full). */
const SNAPS = [0.34, 0.58, 0.9];

function useViewport() {
  const [v, setV] = useState({ h: 800, desktop: false });
  useEffect(() => {
    const mq = matchMedia("(min-width: 1024px)");
    const read = () => setV({ h: window.innerHeight, desktop: mq.matches });
    read();
    window.addEventListener("resize", read);
    mq.addEventListener("change", read);
    return () => {
      window.removeEventListener("resize", read);
      mq.removeEventListener("change", read);
    };
  }, []);
  return v;
}

/**
 * Full-screen map with a draggable bottom sheet on phones (three snap heights; tap the map
 * to collapse), and a list-left / map-right split on desktop.
 */
export function MapSheet({
  map,
  overlay,
  floating,
  children,
  scrollerRef,
  onCover,
  collapseKey,
}: {
  map: React.ReactNode;
  /** Absolutely positioned things drawn over the map (top bar, chips). */
  overlay?: React.ReactNode;
  /** Buttons that float just above the sheet (mobile) / bottom-right of the map (desktop). */
  floating?: React.ReactNode;
  children: React.ReactNode;
  scrollerRef?: React.Ref<HTMLDivElement>;
  /** Reports how many px of the map the sheet covers, so the camera can compensate. */
  onCover?: (px: number) => void;
  /** Change this value to collapse the sheet to the peek height. */
  collapseKey?: number;
}) {
  const { h: vh, desktop } = useViewport();
  const [snap, setSnap] = useState(1);
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ y: number; h: number; t: number; moved: boolean } | null>(null);
  const height = drag ?? SNAPS[snap] * vh;

  useEffect(() => {
    onCover?.(desktop ? 0 : Math.round(SNAPS[snap] * vh));
  }, [snap, vh, desktop, onCover]);

  useEffect(() => {
    if (collapseKey) setSnap(0);
  }, [collapseKey]);

  function onDown(e: React.PointerEvent) {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    start.current = { y: e.clientY, h: height, t: performance.now(), moved: false };
  }
  function onMove(e: React.PointerEvent) {
    const s = start.current;
    if (!s) return;
    const dy = s.y - e.clientY;
    if (Math.abs(dy) > 4) s.moved = true;
    if (s.moved) setDrag(Math.min(0.94 * vh, Math.max(0.16 * vh, s.h + dy)));
  }
  function onUp(e: React.PointerEvent) {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if (!s.moved) {
      setSnap((n) => (n + 1) % SNAPS.length);
      return;
    }
    const cur = drag ?? s.h;
    const v = (s.y - e.clientY) / Math.max(1, performance.now() - s.t); // px/ms, + = up
    let target = SNAPS.reduce((best, f, i) => (Math.abs(f * vh - cur) < Math.abs(SNAPS[best] * vh - cur) ? i : best), 0);
    if (v > 0.6) target = Math.min(SNAPS.length - 1, snap + 1);
    if (v < -0.6) target = Math.max(0, snap - 1);
    setSnap(target);
    setDrag(null);
  }

  return (
    <div className="fixed inset-0 lg:static lg:grid lg:h-dvh lg:grid-cols-[440px_minmax(0,1fr)] xl:grid-cols-[480px_minmax(0,1fr)]">
      <div className="absolute inset-0 isolate lg:relative lg:order-2" onClickCapture={(e) => {
        // Tapping the bare map collapses the sheet (Polarsteps-style), pins still work.
        if (!desktop && !(e.target as HTMLElement).closest(".ts-pin-wrap, button, a")) setSnap(0);
      }}>
        {map}
        {overlay}
        {floating && <div className="absolute bottom-6 right-6 z-[800] hidden gap-2 lg:flex">{floating}</div>}
      </div>
      <section
        style={desktop ? undefined : { height }}
        className={cx(
          "absolute inset-x-0 bottom-0 z-10 flex flex-col rounded-t-[28px] bg-surface shadow-[var(--shadow-sheet)]",
          "lg:relative lg:order-1 lg:h-dvh lg:rounded-none lg:border-r lg:border-hairline lg:shadow-none",
          drag == null && "transition-[height] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]",
        )}
      >
        {floating && <div className="absolute -top-[56px] right-3 flex gap-2 lg:hidden">{floating}</div>}
        <div
          role="button"
          aria-label="Resize panel"
          tabIndex={0}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setSnap((n) => (n + 1) % SNAPS.length)}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className="flex h-7 shrink-0 cursor-grab touch-none items-center justify-center lg:hidden"
        >
          {snap === SNAPS.length - 1 && drag == null ? <CaretDown size={20} weight="bold" className="text-ink-4" /> : <span className="h-1.5 w-10 rounded-full bg-surface-3" />}
        </div>
        <div ref={scrollerRef} className="scrollbar-none flex-1 overflow-y-auto overscroll-contain px-4 pb-32 sm:px-5 lg:px-6 lg:pb-10 lg:pt-4">
          {children}
        </div>
      </section>
    </div>
  );
}
