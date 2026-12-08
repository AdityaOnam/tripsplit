"use client";
import { ArrowsDownUp, CheckCircle, Receipt, Taxi, UserPlus } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { WeatherIcon } from "@/components/travel";
import { Avatar, cx } from "@/components/ui";
import { useWeather } from "@/lib/places";
import { ACTIVITY, type Activity, UDAIPUR } from "./demo-data";

/** Current time in India, ticking. Null until mounted so server and client markup match. */
export function useClock() {
  const [now, setNow] = useState<{ short: string; long: string } | null>(null);
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...o }).format(d);
      setNow({ short: f({ hour: "numeric", minute: "2-digit", hour12: false }), long: f({ hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase() });
    };
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  return now;
}

export function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cx("relative flex size-2", className)}>
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#3ed69b] opacity-75" />
      <span className="relative inline-flex size-2 rounded-full bg-[#3ed69b]" />
    </span>
  );
}

/** Real local time and current weather at the demo trip's destination. */
export function LiveNow() {
  const clock = useClock();
  const w = useWeather(UDAIPUR.lat, UDAIPUR.lng);
  return (
    <div className="rise inline-flex h-9 items-center gap-2 rounded-full bg-black/30 px-4 text-[13px] font-bold text-white ring-1 ring-white/15 backdrop-blur-md">
      <LiveDot />
      <span>Live in Udaipur</span>
      {clock && (
        <>
          <span className="text-white/40">·</span>
          <span className="tabular-nums">{clock.long}</span>
        </>
      )}
      {w && (
        <>
          <span className="text-white/40">·</span>
          <span className="inline-flex items-center gap-1">
            <WeatherIcon w={w} size={15} /> {w.temp}° {w.label.toLowerCase()}
          </span>
        </>
      )}
    </div>
  );
}

const ACT_ICON = { add: Receipt, join: UserPlus, move: ArrowsDownUp, pay: CheckCircle, mode: Taxi };

/** Replays the demo trip's activity log, newest first, the way the app's live toasts arrive. */
export function useLiveFeed(max = 3) {
  const [n, setN] = useState(1);
  useEffect(() => {
    const id = setInterval(() => setN((x) => x + 1), 3200);
    return () => clearInterval(id);
  }, []);
  return Array.from({ length: Math.min(n, max) }, (_, i) => {
    const k = n - 1 - i;
    return { ...ACTIVITY[k % ACTIVITY.length], key: k, age: i === 0 ? "just now" : `${i * 3}s ago` };
  });
}

export function ActivityCard({ e, compact }: { e: Activity & { key: number; age: string }; compact?: boolean }) {
  const Icon = ACT_ICON[e.icon];
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -14, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2 } }}
      transition={{ type: "spring", stiffness: 420, damping: 32 }}
      className={cx("flex items-center gap-2.5 rounded-[18px] bg-white/95 text-left text-[#00293d] shadow-[0_12px_30px_rgba(0,0,0,.3)] backdrop-blur", compact ? "max-w-[300px] px-3 py-2" : "px-3 py-2.5")}
    >
      <span className="relative shrink-0">
        <Avatar name={e.who} color={e.color} size={compact ? 28 : 32} />
        <span className="absolute -bottom-1 -right-1 grid size-4 place-items-center rounded-full bg-[#f11f4c] text-white ring-2 ring-white">
          <Icon size={9} weight="bold" />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] font-bold">
          {e.who} {e.text}
        </span>
        <span className="block truncate text-[10.5px] font-semibold text-[#6f7c8f]">
          {e.detail} · {e.age}
        </span>
      </span>
    </motion.div>
  );
}

/** Who's on the demo trip right now, with a typing indicator that moves between people. */
export function PresenceCard() {
  const people = [
    { name: "Aman", color: 0, doing: "viewing Balances" },
    { name: "Riya", color: 3, doing: "editing Day 4" },
    { name: "Karan", color: 2, doing: "adding an expense" },
    { name: "Neha", color: 1, doing: "on the map" },
  ];
  const [i, setI] = useState(1);
  useEffect(() => {
    const id = setInterval(() => setI((x) => (x + 1) % people.length), 2600);
    return () => clearInterval(id);
  }, [people.length]);
  return (
    <div className="pointer-events-none absolute left-full top-24 ml-10 hidden w-[230px] rounded-[22px] bg-white/95 p-4 text-left text-[#00293d] shadow-[0_12px_30px_rgba(0,0,0,.3)] lg:block">
      <p className="flex items-center gap-2 text-[11px] font-extrabold tracking-wider text-[#00a86b] uppercase">
        <LiveDot /> 4 online now
      </p>
      <div className="mt-3 space-y-2.5">
        {people.map((p, k) => (
          <div key={p.name} className="flex items-center gap-2.5">
            <span className="relative">
              <Avatar name={p.name} color={p.color} size={30} />
              <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-[#3ed69b] ring-2 ring-white" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-bold">{p.name}</span>
              <span className={cx("block truncate text-[10.5px] font-semibold transition-colors", k === i ? "text-[#f11f4c]" : "text-[#6f7c8f]")}>
                {k === i ? (
                  <span className="inline-flex items-center gap-1">
                    {p.doing}
                    <span className="inline-flex gap-0.5">
                      {[0, 1, 2].map((d) => (
                        <span key={d} className="size-1 animate-bounce rounded-full bg-current" style={{ animationDelay: `${d * 120}ms` }} />
                      ))}
                    </span>
                  </span>
                ) : (
                  p.doing
                )}
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
