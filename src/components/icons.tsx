"use client";
import {
  AirplaneTilt,
  Bed,
  Boat,
  Bus,
  Car,
  DotsThreeCircle,
  ForkKnife,
  Motorcycle,
  PersonSimpleWalk,
  ShoppingBag,
  Taxi,
  Ticket,
  Train,
  Van,
  type Icon,
} from "@phosphor-icons/react";
import type { Category } from "@/lib/money/types";
import type { Mode } from "@/lib/types";
import { cx } from "./ui";

export const MODE_ICON: Record<Mode, Icon> = {
  car: Car,
  cab: Taxi,
  bus: Bus,
  train: Train,
  flight: AirplaneTilt,
  bike: Motorcycle,
  walk: PersonSimpleWalk,
  ferry: Boat,
};

export const CAT_ICON: Record<Category, Icon> = {
  stay: Bed,
  food: ForkKnife,
  transport: Van,
  activities: Ticket,
  shopping: ShoppingBag,
  other: DotsThreeCircle,
};

export const CAT_LABEL: Record<Category, string> = {
  stay: "Stay",
  food: "Food",
  transport: "Transport",
  activities: "Activities",
  shopping: "Shopping",
  other: "Other",
};

export function CategoryTile({ category, size = 36 }: { category: Category; size?: number }) {
  const I = CAT_ICON[category];
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-[10px]"
      style={{ width: size, height: size, background: `var(--cat-${category}-soft)`, color: `var(--cat-${category})` }}
    >
      <I size={size * 0.52} weight="duotone" />
    </span>
  );
}

export function ModeIcon({ mode, size = 18, className }: { mode: Mode; size?: number; className?: string }) {
  const I = MODE_ICON[mode] ?? Car;
  return <I size={size} className={cx(className)} />;
}

/** Brand mark: a route line with three stops, ink on marigold. */
export function Logo({ size = 28 }: { size?: number }) {
  // Round badge with a dotted route between two pins: our own mark.
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <circle cx="16" cy="16" r="16" fill="var(--accent)" />
      <path d="M9.5 22.5c2.5-.5 3.5-3 6-6.5s4.5-5.2 7-5.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="0.1 3.6" />
      <circle cx="9.5" cy="22.5" r="2.6" fill="#fff" />
      <circle cx="22.5" cy="10.5" r="2.6" fill="#fff" />
    </svg>
  );
}
