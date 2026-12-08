import { Sparkle } from "@phosphor-icons/react";
import { Logo } from "@/components/icons";

export function LandingFooter() {
  return (
    <footer className="bg-[#001b29] text-white/60">
      <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-3 px-4 py-8 text-sm">
        <span className="flex items-center gap-2 font-semibold text-white">
          <Logo size={24} /> tripsplit
        </span>
        <span className="flex items-center gap-2">
          <Sparkle size={16} /> Built for GDG IIT Patna × Hack2Skill. Money maths is deterministic code; AI only suggests travel tips.
        </span>
      </div>
    </footer>
  );
}
