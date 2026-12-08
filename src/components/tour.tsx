"use client";
import { ArrowLeft, ArrowRight, X } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { Button, cx } from "./ui";

/**
 * Guided tour of a trip. Each step opens a trip page and spotlights an element tagged with
 * `data-tour="…"`. Steps whose element isn't on screen (e.g. desktop-only nav on a phone)
 * fall back to a centred card, so the same script works on every screen size.
 */
interface Step {
  path: string;
  target?: string;
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    path: "",
    title: "Welcome to your demo trip",
    body: "This is a real, live trip and you're its admin. Riya, Karan and Neha are your travel buddies. Here's a one-minute look around.",
  },
  {
    path: "",
    target: "replay",
    title: "The trip at a glance",
    body: "The map follows the itinerary as you scroll. Tap Replay trip to fly through every stop with its photos and weather.",
  },
  {
    path: "/route",
    target: "nav/route",
    title: "Plan the route together",
    body: "Add a stop between two others with +, drag to reorder, and pick a travel mode per leg. Every phone in the group sees the change within a second.",
  },
  {
    path: "/expenses",
    target: "add-expense",
    title: "Add an expense",
    body: "Tap here to log one (N on a keyboard). Only people on the trip that day are included by default: Neha joined on Day 4, so she isn't charged for the Jaipur hotel.",
  },
  {
    path: "/balances",
    target: "nav/balances",
    title: "Exact balances, fewest payments",
    body: "Balances are worked out live in whole paise, so shares always add up. Switch to Settle up to see the fewest payments that clear everyone, with UPI links.",
  },
  {
    path: "/insights",
    target: "nav/insights",
    title: "End-of-trip insights",
    body: "Spend by category and by day, what each person paid against what they used, and a CSV export.",
  },
  {
    path: "/members",
    target: "invite",
    title: "Invite your friends",
    body: "Share this code or link. Open it on a second phone to watch edits sync live. You can replay this tour any time from Settings.",
  },
];

const PAD = 8;
type Rect = { top: number; left: number; width: number; height: number };

/** First visible element for a tour target; the sidebar and the mobile nav both carry the same tag. */
function findTarget(name: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

export function TripTour({ base, onClose }: { base: string; onClose: () => void }) {
  const router = useRouter();
  const path = usePathname();
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [vw, setVw] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  const want = base + step.path;

  useEffect(() => {
    if (path !== want) router.push(want);
  }, [path, want, router]);

  // Track the target: it may mount a moment after navigation, and moves on scroll and resize.
  useLayoutEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let el: HTMLElement | null = null;
    let tries = 0;
    const measure = () => {
      setVw(window.innerWidth);
      if (!step.target || path !== want) return setRect(null);
      if (!el?.isConnected) {
        el = findTarget(step.target);
        if (!el) {
          setRect(null);
          if (tries++ < 40) timer = setTimeout(measure, 100);
          return;
        }
        el.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
      const r = el.getBoundingClientRect();
      setRect({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step.target, path, want]);

  const finish = () => {
    localStorage.setItem("ts-tour-done", "1");
    onClose();
  };
  const next = () => (last ? finish() : setI((n) => n + 1));
  const back = () => setI((n) => Math.max(0, n - 1));

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      else if (e.key === "ArrowRight" || e.key === "Enter") next();
      else if (e.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  // Card placement: beside the spotlight on desktop, above or below it on phones, centred when there's no target.
  const CARD_W = 360;
  const mobile = vw > 0 && vw < 640;
  let style: React.CSSProperties;
  if (!rect) style = mobile ? { left: 12, right: 12, bottom: 100 } : { left: "50%", top: "50%", width: CARD_W, transform: "translate(-50%, -50%)" };
  else {
    const below = rect.top + rect.height / 2 < window.innerHeight / 2;
    const v = below ? { top: rect.top + rect.height + 12 } : { bottom: window.innerHeight - rect.top + 12 };
    if (mobile) style = { left: 12, right: 12, ...v };
    else if (rect.left + rect.width + 16 + CARD_W < vw && rect.width < 300)
      style = { left: rect.left + rect.width + 16, top: Math.min(Math.max(16, rect.top), window.innerHeight - 260), width: CARD_W };
    else style = { left: Math.min(Math.max(16, rect.left), vw - CARD_W - 16), width: CARD_W, ...v };
  }

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="Trip tour">
      {/* Click blocker + dim. With a target the dim comes from the spotlight's shadow instead. */}
      <div className={cx("absolute inset-0 transition-colors duration-300", rect ? "bg-transparent" : "bg-[#00141e]/55")} />
      {rect && (
        <motion.div
          className="pointer-events-none absolute rounded-[18px] ring-2 ring-white/90"
          style={{ boxShadow: "0 0 0 9999px rgba(0,20,30,.55)" }}
          initial={false}
          animate={rect}
          transition={{ type: "spring", stiffness: 380, damping: 34 }}
        />
      )}
      <AnimatePresence mode="wait">
        <motion.div
          key={i}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
          style={style}
          className="absolute rounded-[20px] bg-surface p-5 text-left shadow-[0_18px_50px_rgba(0,20,30,.35)]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold tracking-[0.06em] text-accent uppercase">
              Tour · {i + 1} of {STEPS.length}
            </span>
            <button onClick={finish} aria-label="Close tour" className="press -mr-1 grid size-8 place-items-center rounded-full text-ink-3 hover:bg-surface-2">
              <X size={16} weight="bold" />
            </button>
          </div>
          <h2 className="mt-1.5 font-display text-[21px] leading-tight text-ink">{step.title}</h2>
          <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{step.body}</p>
          <div className="mt-4 flex items-center gap-2">
            <div className="flex flex-1 gap-1">
              {STEPS.map((_, n) => (
                <span key={n} className={cx("h-1.5 rounded-full transition-[width,background-color]", n === i ? "w-5 bg-accent" : "w-1.5 bg-hairline")} />
              ))}
            </div>
            {i > 0 ? (
              <Button size="sm" variant="outline" onClick={back} aria-label="Previous step">
                <ArrowLeft size={16} weight="bold" />
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={finish}>
                Skip
              </Button>
            )}
            <Button size="sm" onClick={next} autoFocus>
              {last ? "Finish" : i === 0 ? "Start tour" : "Next"} {!last && <ArrowRight size={16} weight="bold" />}
            </Button>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
