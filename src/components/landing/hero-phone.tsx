"use client";
import { ArrowRight, CurrencyInr, MapPin } from "@phosphor-icons/react";
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { PlaceImage } from "@/components/travel";
import { Avatar, cx } from "@/components/ui";
import { DEMO_STOPS, MODE_ICON, TIMELINE } from "./demo-data";
import { RouteMap } from "./lazy-route-map";
import { ActivityCard, LiveDot, PresenceCard, useClock, useLiveFeed } from "./live-widgets";
import { PhoneMapSheet } from "./phone-map-sheet";

/**
 * Phone peeking out of the hero. Its screen scrolls like the real app: the route map stays pinned
 * while the trip timeline slides up over it, and the highlighted stop follows the scroll.
 */
export function HeroPhone({ onOpen }: { onOpen: () => void }) {
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 500], [0, -60]);
  const [active, setActive] = useState(0);
  const [touched, setTouched] = useState(false);
  const screen = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);

  // Auto-tour the route until the visitor scrolls the phone themselves.
  useEffect(() => {
    if (touched) return;
    const id = setInterval(() => setActive((i) => (i + 1) % DEMO_STOPS.length), 2200);
    return () => clearInterval(id);
  }, [touched]);

  // Once they scroll, highlight the stop whose card has reached the middle of the screen.
  function onScroll() {
    const el = screen.current;
    if (!el || el.scrollTop < 8) return;
    if (!touched) setTouched(true);
    const line = el.getBoundingClientRect().top + el.clientHeight * 0.6;
    let best = 0;
    cards.current.forEach((c, i) => {
      if (c && c.getBoundingClientRect().top < line) best = i;
    });
    setActive(best);
  }

  const stop = DEMO_STOPS[active];
  const clock = useClock();
  const feed = useLiveFeed();
  return (
    <motion.div style={{ y }} className="rise rise-4 relative z-30 mb-8 mt-24 w-[290px] shrink-0 sm:w-[310px] lg:mt-14">
      {/* Mobile: the latest activity floats above the phone */}
      <div className="pointer-events-none absolute inset-x-0 -top-3 z-[800] flex -translate-y-full justify-center lg:hidden">
        <AnimatePresence mode="popLayout">
          {feed[0] && <ActivityCard key={feed[0].key} e={feed[0]} compact />}
        </AnimatePresence>
      </div>
      {/* Desktop: activity feed on the left, who's online on the right */}
      <div className="pointer-events-none absolute right-full top-16 mr-10 hidden w-[270px] lg:block">
        <p className="mb-2 flex items-center gap-2 text-left text-[11px] font-extrabold tracking-wider text-white/80 uppercase">
          <LiveDot /> Live on the demo trip
        </p>
        <div className="flex flex-col gap-2">
          <AnimatePresence initial={false} mode="popLayout">
            {feed.map((e) => (
              <ActivityCard key={e.key} e={e} />
            ))}
          </AnimatePresence>
        </div>
      </div>
      <PresenceCard />

      <div className="rounded-[46px] bg-[#0b0f12] p-2.5 shadow-[0_40px_90px_rgba(0,0,0,.55)] ring-1 ring-white/10">
        <div className="relative h-[560px] overflow-hidden rounded-[38px] bg-[#0d2230] text-left">
          {/* Status bar, always on top */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[700] flex items-center justify-between px-5 pt-3 text-[11px] font-bold text-white">
            <span className="w-8 tabular-nums">{clock?.short ?? ""}</span>
            <span className="h-[22px] w-[86px] rounded-full bg-black" />
            <span className="h-2 w-3.5 rounded-[2px] border border-white/80" />
          </div>

          <PhoneMapSheet
            top={150}
            start={250}
            scrollRef={screen}
            onScroll={onScroll}
            label="Demo trip timeline, scroll to explore"
            sheetClass="bg-[#f6f5f2] text-[#00293d]"
            map={
              <>
                <RouteMap stops={DEMO_STOPS} interactive={false} padBottom={70} activeId={stop.id} />
                <div className="absolute inset-x-0 top-0 z-[500] bg-gradient-to-b from-black/65 via-black/25 to-transparent px-5 pb-12 pt-10">
                  <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-white/90">
                    <Avatar name="Riya Sharma" size={16} /> Riya Sharma
                  </div>
                  <p className="text-center font-display text-[19px] text-white">Rajasthan Road Trip</p>
                </div>
                <div className="absolute inset-x-3 top-[112px] z-[500] flex justify-center">
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={stop.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.25 }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[11px] font-extrabold text-[#00293d] shadow-lg"
                    >
                      <MapPin size={12} weight="fill" className="text-[#f11f4c]" /> {active + 1}/{DEMO_STOPS.length} · {stop.name}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </>
            }
          >
            <p
              className={cx(
                "mt-1.5 text-center font-[family-name:var(--font-hand)] text-[15px] tracking-wider text-[#f11f4c] uppercase transition-opacity duration-300",
                touched ? "opacity-0" : "animate-bounce opacity-100",
              )}
            >
              ↓ Scroll the trip
            </p>
            <div className="mt-1 grid grid-cols-3 gap-1.5 text-center">
              {[
                ["5", "stops"],
                ["6", "days"],
                ["₹28k", "spent"],
              ].map(([v, l]) => (
                <div key={l} className="rounded-[14px] bg-white py-2">
                  <p className="font-display text-[17px] leading-none">{v}</p>
                  <p className="mt-0.5 text-[10px] font-bold text-[#6f7c8f]">{l}</p>
                </div>
              ))}
            </div>

            {TIMELINE.map((t, i) => {
              const Icon = t.mode ? MODE_ICON[t.mode] : null;
              return (
                <div
                  key={t.id}
                  ref={(el) => {
                    cards.current[i] = el;
                  }}
                >
                  {t.leg && Icon ? (
                    <div className="ml-5 flex items-center gap-2 py-1.5 text-[10px] font-bold text-[#0099e5]">
                      <span className="h-5 border-l-2 border-dotted border-[#b8c1cc]" />
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#e0f3fc] px-2 py-0.5">
                        <Icon size={11} weight="fill" /> {t.leg}
                      </span>
                    </div>
                  ) : (
                    <div className="h-3" />
                  )}
                  <div
                    className={cx(
                      "overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(0,41,61,.06)] ring-2 transition-[box-shadow,--tw-ring-color] duration-300",
                      i === active && touched ? "ring-[#f11f4c]" : "ring-transparent",
                    )}
                  >
                    <PlaceImage name={t.name} className="h-[120px]">
                      <div className="flex h-full items-end justify-between p-3">
                        <div>
                          <p className="text-[10px] font-bold text-white/85 uppercase">{t.when}</p>
                          <p className="font-display text-[20px] leading-none text-white">{t.name}</p>
                        </div>
                        <span className="rounded-full bg-black/40 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">{t.stay}</span>
                      </div>
                    </PlaceImage>
                    <div className="px-3 py-2.5">
                      <p className="text-[12px] font-bold">{t.note}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-[#6f7c8f]">
                        <CurrencyInr size={11} weight="bold" /> {t.spent}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}

            <button onClick={onOpen} className="press mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#f11f4c] text-[14px] font-extrabold text-white">
              Open the live demo <ArrowRight size={16} weight="bold" />
            </button>
            <p className="mt-2 text-center text-[10px] font-semibold text-[#6f7c8f]">Your own copy, no sign-up needed</p>
          </PhoneMapSheet>
        </div>
      </div>
    </motion.div>
  );
}
