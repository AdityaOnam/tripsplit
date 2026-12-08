"use client";
import {
  ArrowLeft,
  ChartBar,
  CloudCheck,
  CloudArrowUp,
  CloudSlash,
  GearSix,
  House,
  ListBullets,
  Path,
  Plus,
  Scales,
  UsersThree,
  ClockCounterClockwise,
  type Icon,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { fmtRange } from "@/lib/dates";
import type { Expense } from "@/lib/types";
import { useLoadedTrip } from "@/lib/useTrip";
import { ExpenseSheet } from "./expense-sheet";
import { TripTour } from "./tour";
import { Logo } from "./icons";
import { AvatarStack, Badge, Button, cx, Skeleton } from "./ui";

interface UI {
  addExpense: (opts?: { edit?: Expense; date?: string; preset?: Partial<Expense> }) => void;
  startTour: () => void;
}
const UICtx = createContext<UI>({ addExpense: () => {}, startTour: () => {} });
export const useTripUI = () => useContext(UICtx);

const NAV: { href: string; label: string; icon: Icon; mobile?: boolean }[] = [
  { href: "", label: "Overview", icon: House, mobile: true },
  { href: "/route", label: "Route", icon: Path, mobile: true },
  { href: "/expenses", label: "Expenses", icon: ListBullets, mobile: true },
  { href: "/balances", label: "Balances", icon: Scales, mobile: true },
  { href: "/insights", label: "Insights", icon: ChartBar },
  { href: "/members", label: "Members", icon: UsersThree },
  { href: "/activity", label: "Activity", icon: ClockCounterClockwise },
  { href: "/settings", label: "Settings", icon: GearSix },
];

function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

function SyncDot() {
  const { pending } = useLoadedTrip();
  const online = useOnline();
  const [label, I, tone] = !online
    ? (["Offline", CloudSlash, "text-warning"] as const)
    : pending
      ? (["Saving…", CloudArrowUp, "text-info"] as const)
      : (["Synced", CloudCheck, "text-ink-3"] as const);
  return (
    <span className={cx("inline-flex items-center gap-1 text-xs font-medium", tone)} title={label} aria-live="polite">
      <I size={16} />
      <span className="hidden sm:inline">{label}</span>
    </span>
  );
}

export function TripShell({ children }: { children: React.ReactNode }) {
  const { trip, members, isAdmin } = useLoadedTrip();
  const path = usePathname();
  const base = `/t/${trip.id}`;
  const online = useOnline();
  const [sheet, setSheet] = useState<{ open: boolean; edit?: Expense; date?: string; preset?: Partial<Expense>; key: number }>({ open: false, key: 0 });
  const addExpense = useCallback<UI["addExpense"]>((opts) => setSheet((s) => ({ open: true, ...opts, key: s.key + 1 })), []);
  const [tour, setTour] = useState(false);
  const startTour = useCallback(() => setTour(true), []);

  // The demo opens with ?tour=1: start the tour once and drop the flag from the URL.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("tour") !== "1") return;
    q.delete("tour");
    window.history.replaceState(null, "", window.location.pathname + (q.size ? `?${q}` : ""));
    setTour(true);
  }, []);

  // Desktop shortcut: N = new expense
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tour) return;
      if (e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && tag !== "INPUT" && tag !== "TEXTAREA" && trip.status === "active") {
        e.preventDefault();
        addExpense();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [addExpense, trip.status, tour]);

  const active = (href: string) => (href === "" ? path === base : path.startsWith(base + href));
  const activeMembers = members.filter((m) => m.status === "active");
  const closed = trip.status === "closed";
  // The trip view is a full-screen map with its own top bar.
  const immersive = path === base || path === `${base}/route`;

  return (
    <UICtx.Provider value={{ addExpense, startTour }}>
      <div className="min-h-dvh lg:pl-[248px]">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:font-semibold focus:text-ink focus:shadow-lg">
          Skip to content
        </a>
        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-hairline bg-surface px-3 py-4 lg:flex">
          <Link href="/" className="flex items-center gap-2 px-2 pb-4">
            <Logo />
            <span className="font-display text-xl text-ink">tripsplit</span>
          </Link>
          <div className="mb-3 rounded-[18px] bg-surface-2 px-4 py-3">
            <p className="truncate font-extrabold text-ink">{trip.name}</p>
            <p className="text-xs text-ink-3">
              {fmtRange(trip.startDate, trip.endDate)} · {members.length} people
            </p>
          </div>
          {!closed && (
            <Button variant="accent" full onClick={() => addExpense()} className="mb-3" data-tour="add-expense">
              <Plus size={18} weight="bold" /> Add expense
              <kbd className="ml-auto rounded bg-black/10 px-1.5 text-xs">N</kbd>
            </Button>
          )}
          <nav className="flex flex-col gap-0.5">
            {NAV.map((n) => {
              const on = active(n.href);
              return (
                <Link
                  key={n.href}
                  href={base + n.href}
                  data-tour={`nav${n.href || "/"}`}
                  className={cx("flex h-11 items-center gap-3 rounded-full px-4 text-[15px] font-bold", on ? "bg-surface-2 text-ink" : "text-ink-3 hover:bg-surface-2 hover:text-ink")}
                >
                  <n.icon size={20} weight={on ? "fill" : "bold"} className={on ? "text-accent" : "text-ink-3"} />
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="mt-auto flex items-center justify-between px-2 text-xs text-ink-3">
            <SyncDot />
            <span className="flex gap-3">
              <button onClick={startTour} className="font-medium hover:text-ink">
                Take the tour
              </button>
              <Link href="/" className="hover:text-ink">
                All trips
              </Link>
            </span>
          </div>
        </aside>

        {/* Header */}
        <header className={cx("sticky top-0 z-20 border-b border-hairline bg-surface/95 backdrop-blur-md", immersive && "hidden")}>
          <div className="mx-auto flex h-14 max-w-[1120px] items-center gap-1 px-2 sm:px-4 lg:px-8">
            <Link href="/" className="press grid size-11 place-items-center rounded-full text-ink hover:bg-surface-2 lg:hidden" aria-label="All trips">
              <ArrowLeft size={22} />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-[17px] text-ink">{trip.name}</p>
              <p className="truncate text-xs text-ink-3 lg:hidden">
                {trip.origin} → {trip.destination}
              </p>
            </div>
            {closed && <Badge>Closed</Badge>}
            {isAdmin && <span className="hidden sm:block"><Badge tone="accent">Admin</Badge></span>}
            <span className="px-2 lg:hidden">
              <SyncDot />
            </span>
            <Link href={`${base}/members`} className="press rounded-full p-1" aria-label="Members">
              <AvatarStack people={activeMembers} max={3} />
            </Link>
            <Link href={`${base}/settings`} className="press grid size-11 place-items-center rounded-full text-ink-2 hover:bg-surface-2 lg:hidden" aria-label="More">
              <GearSix size={22} />
            </Link>
          </div>
          {!online && (
            <div className="flex items-center justify-center gap-2 bg-warning-soft px-4 py-1.5 text-sm text-warning">
              <CloudSlash size={16} /> You&apos;re offline. Changes will sync when you&apos;re back.
            </div>
          )}
        </header>

        {immersive ? <main id="main" tabIndex={-1}>{children}</main> : <main id="main" tabIndex={-1} className="mx-auto max-w-[1120px] px-4 pb-32 pt-4 sm:px-6 lg:px-8 lg:pb-16">{children}</main>}

        {/* Mobile bottom nav: floating pill */}
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 px-3 pb-3 lg:hidden" aria-label="Trip">
          <div className="mx-auto grid h-[66px] max-w-md grid-cols-5 items-center rounded-full bg-surface px-1 shadow-[0_8px_30px_rgba(0,41,61,.22)] ring-1 ring-black/5">
            {NAV.filter((n) => n.mobile)
              .slice(0, 2)
              .map((n) => (
                <NavItem key={n.href} href={base + n.href} label={n.label} icon={n.icon} on={active(n.href)} />
              ))}
            <div className="grid place-items-center">
              {!closed ? (
                <button
                  onClick={() => addExpense()}
                  aria-label="Add expense"
                  data-tour="add-expense"
                  className="press grid size-[52px] place-items-center rounded-full bg-accent text-accent-ink shadow-[0_6px_18px_rgba(241,31,76,.45)]"
                >
                  <Plus size={26} weight="bold" />
                </button>
              ) : (
                <NavItem href={`${base}/insights`} label="Insights" icon={ChartBar} on={active("/insights")} />
              )}
            </div>
            {NAV.filter((n) => n.mobile)
              .slice(2)
              .map((n) => (
                <NavItem key={n.href} href={base + n.href} label={n.label} icon={n.icon} on={active(n.href)} />
              ))}
          </div>
        </nav>
      </div>
      {tour && <TripTour base={base} onClose={() => setTour(false)} />}
      <ExpenseSheet
        key={sheet.key}
        open={sheet.open}
        onOpenChange={(o) => setSheet((s) => ({ ...s, open: o }))}
        edit={sheet.edit}
        initialDate={sheet.date}
        preset={sheet.preset}
      />
    </UICtx.Provider>
  );
}

function NavItem({ href, label, icon: I, on }: { href: string; label: string; icon: Icon; on: boolean }) {
  return (
    <Link href={href} data-tour={`nav${href.replace(/^\/t\/[^/]+/, "") || "/"}`} className="relative flex h-[56px] flex-col items-center justify-center gap-0.5 rounded-full" aria-current={on ? "page" : undefined}>
      {on && <motion.span layoutId="tab-ind" transition={{ type: "spring", stiffness: 500, damping: 38 }} className="absolute inset-x-1 inset-y-0 rounded-full bg-surface-2" />}
      <I size={23} weight={on ? "fill" : "bold"} className={cx("relative", on ? "text-accent" : "text-ink-3")} />
      <span className={cx("relative text-[11px] font-bold", on ? "text-ink" : "text-ink-3")}>{label}</span>
    </Link>
  );
}

export function TripShellSkeleton() {
  return (
    <div className="min-h-dvh lg:pl-[248px]">
      <div className="h-14 border-b border-hairline" />
      <div className="mx-auto max-w-[1120px] space-y-4 px-4 pt-4 lg:px-8">
        <Skeleton className="h-40 w-full rounded-[20px]" />
        <Skeleton className="h-28 w-full rounded-[20px]" />
        <Skeleton className="h-56 w-full rounded-[14px]" />
      </div>
    </div>
  );
}

export function PageTitle({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-[26px] leading-tight text-ink sm:text-[30px]">{title}</h1>
        {sub && <p className="mt-0.5 text-sm text-ink-3">{sub}</p>}
      </div>
      {right}
    </div>
  );
}
