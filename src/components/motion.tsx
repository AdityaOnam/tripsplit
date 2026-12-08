"use client";
import { motion, useReducedMotion, type Transition } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { currencyExponent } from "@/lib/money";
import { cx } from "./ui";

/** Shared spring for list rows entering / leaving. */
export const rowSpring: Transition = { type: "spring", stiffness: 500, damping: 40, mass: 1 };

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/** One whole major unit in minor units (100 for INR), so count-ups tick in rupees, not paise. */
export const moneyStep = (currency: string) => 10 ** currencyExponent(currency);

/**
 * Animates a number from its previous value to `value` (from 0 on mount).
 * Intermediate frames are rounded to `step`; the last frame is always exact.
 */
export function CountUp({
  value,
  format,
  duration = 700,
  step = 1,
  fromZero = true,
  className,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
  step?: number;
  fromZero?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(fromZero ? 0 : value);
  const shownRef = useRef(shown);

  useEffect(() => {
    if (reduce) {
      shownRef.current = value;
      return;
    }
    const from = shownRef.current;
    if (from === value) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const v = p >= 1 ? value : Math.round((from + (value - from) * easeOutCubic(p)) / step) * step;
      shownRef.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce, duration, step]);

  const out = reduce ? value : shown;
  return (
    <span className={cx("tnum", className)}>
      <span aria-hidden>{format(out)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}

/**
 * Tracks which ids are new since the first render (e.g. an expense that arrives live).
 * Ids present on first render never count as fresh. Fresh ids clear after `ms`.
 */
export function useFreshIds(ids: string[], ms = 1500): Set<string> {
  const key = ids.join("|");
  const [known, setKnown] = useState(() => new Set(ids));
  const [prevKey, setPrevKey] = useState(key);
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  if (key !== prevKey) {
    setPrevKey(key);
    const added = ids.filter((id) => !known.has(id));
    if (added.length) {
      setKnown(new Set([...known, ...added]));
      setFresh(new Set(added));
    }
  }
  useEffect(() => {
    if (!fresh.size) return;
    const t = setTimeout(() => setFresh(new Set()), ms);
    return () => clearTimeout(t);
  }, [fresh, ms]);
  return fresh;
}

/** Staggered fade-up for list children. */
export function Reveal({ children, index = 0, className }: { children: ReactNode; index?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1], delay: Math.min(index, 8) * 0.04 }}
    >
      {children}
    </motion.div>
  );
}

const CONFETTI = ["#f11f4c", "#0099e5", "#ffb21e", "#00a86b", "#00293d"];

/** Dependency-free confetti burst on a temporary full-screen canvas. No-op under reduced motion. */
export function celebrate() {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  try {
    navigator.vibrate?.([10, 30, 10]);
  } catch {}

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = window.innerWidth;
  const H = window.innerHeight;
  const canvas = document.createElement("canvas");
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: `${W}px`, height: `${H}px`, pointerEvents: "none", zIndex: "9999" });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return;
  }
  ctx.scale(dpr, dpr);

  const ox = W / 2;
  const oy = H * 0.55;
  const parts = Array.from({ length: 80 }, () => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9;
    const speed = 7 + Math.random() * 9;
    return {
      x: ox,
      y: oy,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      w: 6 + Math.random() * 6,
      h: 3 + Math.random() * 4,
      c: CONFETTI[Math.floor(Math.random() * CONFETTI.length)],
    };
  });

  const DUR = 1400;
  const t0 = performance.now();
  let last = t0;
  const frame = (now: number) => {
    const t = now - t0;
    const dt = Math.min(2, (now - last) / 16.67);
    last = now;
    ctx.clearRect(0, 0, W, H);
    const fade = t > DUR - 400 ? Math.max(0, (DUR - t) / 400) : 1;
    for (const p of parts) {
      p.vx *= 0.985 ** dt;
      p.vy = p.vy * 0.985 ** dt + 0.35 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += p.vr * dt;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1);
      ctx.restore();
    }
    if (t < DUR) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
