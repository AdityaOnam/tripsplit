"use client";
import { ArrowsLeftRight, Bus, CurrencyInr, MapPin, Taxi, Train, UsersThree } from "@phosphor-icons/react";
import { PlaceImage } from "@/components/travel";

/** Navy "Built for the way group trips actually go" section: three photo cards and a strip of extras. */
export function Features() {
  return (
    <section className="bg-[#00293d] px-4 py-20 text-white">
      <div className="mx-auto max-w-[1100px]">
        <p className="eyebrow !text-[#ffb21e]">Made for Indian group trips</p>
        {/* text-white is explicit: globals.css colours every h2 with --ink, which is navy in light mode */}
        <h2 className="mt-3 max-w-[640px] font-display text-[34px] leading-tight text-white sm:text-[44px]">Built for the way group trips actually go</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          <Feature name="Jaipur" icon={<MapPin size={20} weight="fill" />} title="A route, not a chat thread">
            One shared map with photos, weather and travel time for every leg. Change the plan and everyone sees it instantly.
          </Feature>
          <Feature name="Pushkar" icon={<UsersThree size={20} weight="fill" />} title="Fair to late joiners">
            Join on Day 4 or leave on Day 5: you only share what happened while you were there. Admins can still override.
          </Feature>
          <Feature name="Lake Pichola" icon={<ArrowsLeftRight size={20} weight="bold" />} title="Settle in the fewest payments">
            Exact minimum transfers, UPI links and a QR for every payment, plus a full analysis when the trip ends.
          </Feature>
        </div>
        <div className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-3 text-sm font-semibold text-white/75">
          <span className="flex items-center gap-2 text-white">
            <Train size={20} /> <Bus size={20} /> <Taxi size={20} /> 8 travel modes
          </span>
          <span>Live weather at every stop</span>
          <span>AI tips for places and food</span>
          <span>Works offline</span>
          <span className="flex items-center gap-1">
            <CurrencyInr size={16} /> Multi-currency
          </span>
        </div>
      </div>
    </section>
  );
}

function Feature({ name, icon, title, children }: { name: string; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[28px] bg-white/[0.06] ring-1 ring-white/10">
      <PlaceImage name={name} className="h-48">
        <div className="flex h-full items-end p-4">
          <span className="grid size-11 place-items-center rounded-full bg-white text-[#f11f4c] shadow">{icon}</span>
        </div>
      </PlaceImage>
      <div className="p-5">
        <h3 className="font-display text-xl text-white">{title}</h3>
        <p className="mt-2 font-medium text-white/70">{children}</p>
      </div>
    </div>
  );
}
