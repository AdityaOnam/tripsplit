"use client";
import { UserCircle } from "@phosphor-icons/react";
import Link from "next/link";
import { Logo } from "@/components/icons";
import { PhotoCredit, PlaceImage } from "@/components/travel";
import { HeroPhone } from "./hero-phone";
import { LiveNow } from "./live-widgets";
import type { DemoProps } from "./types";

/** Full-height Udaipur hero with the headline, the demo CTA and the scrollable demo phone. */
export function Hero({ onDemo, demoLoading }: DemoProps) {
  return (
    <section className="relative flex min-h-[100dvh] flex-col items-center overflow-hidden px-5 pt-28 text-center sm:pt-32">
      <div className="kenburns absolute inset-0">
        <PlaceImage name="Udaipur" className="h-full w-full" overlay={false} priority />
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-[#001b29]/60 via-[#001b29]/35 to-[#001b29]/80" />
      <div className="relative z-10 flex flex-col items-center">
        <LiveNow />
        <h1 className="rise rise-2 mt-6 max-w-[860px] font-display text-[40px] leading-[1.02] text-white sm:text-[68px]">
          One app for the whole
          <br className="hidden sm:block" /> group trip
        </h1>
        <p className="rise rise-3 mt-5 max-w-[560px] text-[17px] font-medium text-white/85 sm:text-lg">
          Plan the route together, track every rupee as you go, and settle up in the fewest payments, even when friends join late or leave early.
        </p>
        <button
          onClick={onDemo}
          disabled={demoLoading}
          className="rise rise-4 press mt-8 inline-flex h-[60px] items-center gap-3 rounded-full bg-white pl-2 pr-6 text-[17px] font-extrabold text-[#00293d] shadow-[0_14px_40px_rgba(0,0,0,.35)] disabled:opacity-70"
        >
          <span className="grid size-11 place-items-center rounded-full bg-[#f11f4c]">
            {demoLoading ? <span className="size-5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Logo size={30} />}
          </span>
          Try the live demo
        </button>
        <p className="rise rise-4 mt-4 text-sm font-semibold text-white/75">
          or{" "}
          <Link href="/new" className="text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">
            plan your own trip
          </Link>{" "}
          ·{" "}
          <Link href="/join" className="text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">
            join with a code
          </Link>
        </p>
        <p className="rise rise-4 mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-white/65">
          <UserCircle size={15} weight="fill" /> No sign-up. You enter as a guest.
        </p>
      </div>
      <HeroPhone onOpen={onDemo} />
      {/* Sand wedge the phone sits over */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-16 bg-bg [clip-path:polygon(0_100%,100%_10%,100%_100%)] sm:h-24" />
      <div className="absolute bottom-24 right-4 z-10 hidden sm:block">
        <PhotoCredit name="Udaipur" />
      </div>
    </section>
  );
}
