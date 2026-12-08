"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AccountButton } from "@/components/account";
import { Logo } from "@/components/icons";
import { Button, cx } from "@/components/ui";
import type { DemoProps } from "./types";

/** Floating pill nav: transparent over the hero, solid white once the page scrolls. */
export function LandingNav({ onDemo, demoLoading }: DemoProps) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-6">
      <div
        className={cx(
          "mx-auto flex h-14 max-w-[1100px] items-center justify-between rounded-full pl-4 pr-2 transition-[background-color,box-shadow] duration-300",
          scrolled ? "bg-white shadow-[0_8px_30px_rgba(0,41,61,.14)]" : "bg-white/0",
        )}
      >
        <Link href="/" className="flex items-center gap-2">
          <Logo size={30} />
          <span className={cx("font-display text-[21px] tracking-tight", scrolled ? "text-[#00293d]" : "text-white")}>tripsplit</span>
        </Link>
        <div className="flex items-center gap-1.5">
          <span className="hidden sm:block">
            <AccountButton variant={scrolled ? "outline" : "glass"} />
          </span>
          <Link href="/join" className={cx("hidden rounded-full px-4 py-2 text-sm font-bold sm:block", scrolled ? "text-[#00293d] hover:bg-surface-2" : "text-white hover:bg-white/10")}>
            Join a trip
          </Link>
          <Button size="sm" onClick={onDemo} loading={demoLoading} className="h-10 px-5">
            Try the demo
          </Button>
        </div>
      </div>
    </header>
  );
}
