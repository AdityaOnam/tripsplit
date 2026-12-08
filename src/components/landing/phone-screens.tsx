"use client";
import { ArrowRight, Plus } from "@phosphor-icons/react";
import { PlaceDot } from "@/components/travel";
import { Avatar, cx } from "@/components/ui";
import { DEMO_STOPS, MODE_ICON, TIMELINE } from "./demo-data";
import { RouteMap } from "./lazy-route-map";
import { PhoneMapSheet } from "./phone-map-sheet";

/** The three app screens shown in the Plan · Track · Settle phone. Each scrolls on its own. */

export function PhonePlan() {
  return (
    <PhoneMapSheet
      top={170}
      start={270}
      label="Trip plan, scroll to explore"
      sheetClass="bg-white px-4"
      map={
        <>
          <RouteMap stops={DEMO_STOPS} interactive={false} padBottom={20} activeId="d" />
          <div className="absolute inset-x-0 top-0 z-[500] bg-gradient-to-b from-black/60 to-transparent px-4 pb-10 pt-5 text-center">
            <p className="text-[10px] font-semibold text-white/80">Delhi → Udaipur</p>
            <p className="font-display text-lg text-white">Rajasthan Trip</p>
          </div>
        </>
      }
    >
      <p className="mt-3 font-[family-name:var(--font-hand)] text-sm tracking-wider text-[#f11f4c] uppercase">Day 4 of 6</p>
      <div className="mt-1 h-1.5 rounded-full bg-[#f3f5f7]">
        <div className="h-full w-2/3 rounded-full bg-[#f11f4c]" />
      </div>
      {TIMELINE.map((t, i) => {
        const Icon = t.mode ? MODE_ICON[t.mode] : null;
        return (
          <div key={t.id}>
            {t.leg && Icon ? (
              <div className="ml-6 flex items-center gap-2 py-1.5 text-[11px] font-bold text-[#0099e5]">
                <span className="h-4 border-l-2 border-dotted border-[#b8c1cc]" />
                <span className="inline-flex items-center gap-1 rounded-full bg-[#e0f3fc] px-2 py-0.5">
                  <Icon size={11} weight="fill" /> {t.leg}
                </span>
              </div>
            ) : (
              <div className="h-3" />
            )}
            <div className="flex items-center gap-2.5">
              <span className="relative">
                <PlaceDot name={t.name} size={44} square />
                <span className="absolute -bottom-1 -left-1 grid size-5 place-items-center rounded-full border-2 border-white bg-[#00293d] text-[9px] font-extrabold text-white">{i + 1}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-extrabold">{t.name}</span>
                <span className="block truncate text-[11px] font-semibold text-[#6f7c8f]">
                  {t.when} · {t.stay}
                </span>
              </span>
              {i > 0 && i < TIMELINE.length - 1 && <span className="rounded-full bg-[#f3f5f7] px-2 py-1 text-[10px] font-extrabold">− {i === 2 ? 0 : i === 1 ? 2 : 1} +</span>}
            </div>
            <p className="ml-[54px] mt-1 text-[11px] font-semibold text-[#00293d]/80">{t.note}</p>
          </div>
        );
      })}
      <div className="mt-4 flex items-center justify-center gap-1.5 rounded-[16px] border-2 border-dashed border-[#e7eaee] py-3 text-[12px] font-extrabold text-[#6f7c8f]">
        <Plus size={14} weight="bold" /> Add a stop
      </div>
    </PhoneMapSheet>
  );
}

export function PhoneTrack() {
  const rows: [string, string, string, string, string][] = [
    ["☕", "Chai and malpua", "Riya paid · split 4 ways", "₹100", "you owe ₹25"],
    ["🍛", "Thalis at Sunset Café", "Neha paid · split 4 ways", "₹1,680", "you owe ₹420"],
    ["🛵", "Scooter rental", "Karan paid · split 4 ways", "₹1,200", "you owe ₹300"],
    ["🏡", "Pushkar homestay", "You paid · split 3 ways", "₹3,600", "you lent ₹2,400"],
    ["🚕", "Cab Jaipur → Pushkar", "Karan paid · split by leg", "₹4,500", "you owe ₹1,575"],
    ["🛍️", "Johari Bazaar shopping", "Riya paid · exact amounts", "₹1,800", "not involved"],
    ["🏰", "Amer Fort entry + guide", "You paid · split 3 ways", "₹1,000", "you lent ₹666.66"],
    ["🍽️", "Dinner at Chokhi Dhani", "Riya paid · split 3 ways", "₹2,400", "you owe ₹800"],
    ["🚆", "Shatabdi Delhi → Jaipur", "Karan paid · split 3 ways", "₹2,850", "you owe ₹950"],
    ["🏨", "Jaipur hotel (2 nights)", "You paid · split 3 ways", "₹9,000", "you lent ₹6,000"],
  ];
  return (
    <div className="flex min-h-full flex-col bg-[#f6f5f2] px-4 pb-6 pt-10">
      <p className="font-[family-name:var(--font-hand)] text-sm tracking-wider text-[#f11f4c] uppercase">Track</p>
      <p className="font-display text-[26px] leading-tight">Expenses</p>
      <p className="text-xs font-semibold text-[#6f7c8f]">₹28,130 total · 10 expenses</p>
      <div className="mt-4 rounded-[22px] bg-[#00293d] p-4 text-white">
        <p className="font-[family-name:var(--font-hand)] text-xs tracking-wider text-[#ffb21e] uppercase">You get back</p>
        <p className="font-display text-[34px] leading-tight text-[#3ed69b]">₹4,496.66</p>
      </div>
      <div className="mt-3 divide-y divide-[#e7eaee] overflow-hidden rounded-[20px] bg-white">
        {rows.map(([e, t, s, a, r]) => (
          <div key={t} className="flex items-center gap-2.5 px-3 py-2.5">
            <span className="grid size-9 place-items-center rounded-[12px] bg-[#f3f5f7] text-base">{e}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-bold">{t}</span>
              <span className="block truncate text-[10px] font-semibold text-[#6f7c8f]">{s}</span>
            </span>
            <span className="text-right">
              <span className="block text-[13px] font-extrabold">{a}</span>
              <span className={cx("block text-[10px] font-bold", r.startsWith("you lent") ? "text-[#00a86b]" : r.startsWith("you owe") ? "text-[#e5254a]" : "text-[#6f7c8f]")}>{r}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PhoneSettle() {
  const t: [string, number, string, number, string][] = [
    ["Riya", 3, "Aman", 0, "₹4,496.66"],
    ["Riya", 3, "Neha", 1, "₹506.67"],
    ["Karan", 2, "Neha", 1, "₹428.33"],
  ];
  return (
    <div className="flex min-h-full flex-col bg-[#f6f5f2] px-4 pb-6 pt-10">
      <p className="font-[family-name:var(--font-hand)] text-sm tracking-wider text-[#f11f4c] uppercase">Settle up</p>
      <p className="font-display text-[26px] leading-tight">3 payments. Done.</p>
      <p className="text-xs font-semibold text-[#6f7c8f]">Instead of 7 back-and-forth transfers</p>
      <div className="mt-4 space-y-2.5">
        {t.map(([a, ac, b, bc, amt]) => (
          <div key={a + b} className="rounded-[20px] bg-white p-3.5 shadow-[0_1px_2px_rgba(0,41,61,.06),0_6px_20px_rgba(0,41,61,.08)]">
            <div className="flex items-center gap-2">
              <Avatar name={a} color={ac} size={30} />
              <span className="text-[13px] font-bold">{a}</span>
              <span className="flex flex-1 items-center gap-1 text-[#b8c1cc]">
                <span className="h-px flex-1 border-t-2 border-dotted border-[#b8c1cc]" />
                <ArrowRight size={12} weight="bold" />
              </span>
              <span className="text-[13px] font-bold">{b}</span>
              <Avatar name={b} color={bc} size={30} />
            </div>
            <div className="mt-2.5 flex items-center justify-between">
              <span className="font-display text-xl">{amt}</span>
              <span className="rounded-full bg-[#f11f4c] px-3 py-1.5 text-[11px] font-extrabold text-white">Pay via UPI</span>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-center text-[11px] font-semibold text-[#6f7c8f]">Exact minimum, computed in your browser</p>
      <p className="mt-6 font-[family-name:var(--font-hand)] text-sm tracking-wider text-[#f11f4c] uppercase">Balances</p>
      <div className="mt-2 divide-y divide-[#e7eaee] overflow-hidden rounded-[20px] bg-white">
        {(
          [
            ["Aman", 0, "+₹4,496.66"],
            ["Karan", 2, "−₹428.33"],
            ["Neha", 1, "+₹935.00"],
            ["Riya", 3, "−₹5,003.33"],
          ] as const
        ).map(([n, c, v]) => (
          <div key={n} className="flex items-center gap-2.5 px-3 py-2.5">
            <Avatar name={n} color={c} size={28} />
            <span className="flex-1 text-[13px] font-bold">{n}</span>
            <span className={cx("text-[13px] font-extrabold", v.startsWith("+") ? "text-[#00a86b]" : "text-[#e5254a]")}>{v}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-[20px] bg-[#00293d] p-4 text-white">
        <p className="font-[family-name:var(--font-hand)] text-xs tracking-wider text-[#ffb21e] uppercase">Already settled</p>
        <p className="mt-1 text-[13px] font-bold">Riya paid Aman ₹500 via UPI</p>
        <p className="text-[11px] font-semibold text-white/60">Counted in the balances above</p>
      </div>
    </div>
  );
}
