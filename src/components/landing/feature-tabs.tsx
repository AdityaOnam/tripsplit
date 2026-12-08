"use client";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { cx } from "@/components/ui";
import { PhonePlan, PhoneSettle, PhoneTrack } from "./phone-screens";

type Tab = "plan" | "track" | "settle";

const COPY: Record<Tab, { eyebrow: string; title: string; body: string }> = {
  plan: {
    eyebrow: "Plan together",
    title: "Every stop on one live map",
    body: "Add stops, drag to reorder, insert Ajmer between Jaipur and Pushkar, and pick train, bus, cab or flight for every leg. Your friends see changes the second you make them.",
  },
  track: {
    eyebrow: "Track as you go",
    title: "Every rupee, split fairly",
    body: "Equal or exact splits, shares, and per-leg splits for a shared cab. Neha joins on Day 4, so she's never charged for Day 2's dinner.",
  },
  settle: {
    eyebrow: "Settle in seconds",
    title: "The fewest payments, exactly",
    body: "Circular debts cancel out and an exact algorithm finds the smallest set of transfers. Pay over UPI, mark it done, and everyone's square.",
  },
};

const SCREEN: Record<Tab, () => React.ReactNode> = { plan: PhonePlan, track: PhoneTrack, settle: PhoneSettle };

/** Plan · Track · Settle: copy on the left, the matching scrollable app screen in a phone on the right. */
export function FeatureTabs() {
  const [tab, setTab] = useState<Tab>("plan");
  const copy = COPY[tab];
  const Screen = SCREEN[tab];

  return (
    <section className="mt-14 bg-[#fdeee4] px-4 pb-14 pt-16 dark:bg-[#0a3549]">
      <div className="mx-auto grid max-w-[1100px] items-center gap-10 lg:grid-cols-[1fr_380px]">
        <div>
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25 }}>
              <p className="eyebrow">{copy.eyebrow}</p>
              <h2 className="mt-3 max-w-[520px] font-display text-[34px] leading-[1.08] text-ink sm:text-[46px]">{copy.title}</h2>
              <p className="mt-4 max-w-[480px] text-[17px] font-medium text-ink-2">{copy.body}</p>
            </motion.div>
          </AnimatePresence>
          <div className="mt-8 flex flex-wrap gap-2">
            {(Object.keys(COPY) as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cx(
                  "press rounded-[14px] px-5 py-2.5 font-[family-name:var(--font-hand)] text-[22px] tracking-wider uppercase transition-colors",
                  tab === t ? "-rotate-2 bg-[#00293d] text-white shadow-lg" : "text-[#00293d] hover:bg-black/5 dark:text-white",
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Phone */}
        <div className="relative mx-auto w-full max-w-[340px]">
          <div className="rounded-[48px] bg-[#0b0f12] p-2.5 shadow-[0_40px_80px_rgba(0,41,61,.35)]">
            <div className="relative h-[640px] overflow-hidden rounded-[40px] bg-white text-[#00293d]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={tab}
                  className="scrollbar-none absolute inset-0 overflow-y-auto"
                  role="region"
                  aria-label={`${tab} screen, scroll to explore`}
                  tabIndex={0}
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  <Screen />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
