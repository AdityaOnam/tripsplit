"use client";
import { MagnifyingGlass, Receipt } from "@phosphor-icons/react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import { CAT_LABEL } from "@/components/icons";
import { ExpenseRow } from "@/components/money-bits";
import { CountUp, moneyStep, rowSpring, useFreshIds } from "@/components/motion";
import { PageTitle, useTripUI } from "@/components/trip-shell";
import { Button, Card, cx, EmptyState } from "@/components/ui";
import { diffDays, fmtDay } from "@/lib/dates";
import { useDerived } from "@/lib/derived";
import { CATEGORIES, formatMoney, type Category } from "@/lib/money";
import { useLoadedTrip } from "@/lib/useTrip";

type Filter = "all" | "mine" | "involves" | "fixed" | Category;

export default function ExpensesPage() {
  const { trip, me } = useLoadedTrip();
  const { live, shareOf, total } = useDerived();
  const { addExpense } = useTripUI();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const base = trip.baseCurrency;
  const reduce = useReducedMotion();
  const spring = reduce ? { duration: 0 } : rowSpring;
  const fresh = useFreshIds(useMemo(() => live.map((e) => e.id), [live]));

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return live.filter((e) => {
      if (qq && !e.title.toLowerCase().includes(qq)) return false;
      if (filter === "all") return true;
      if (filter === "mine") return e.payerId === me?.id;
      if (filter === "involves") return e.payerId === me?.id || (shareOf(e)[me?.id ?? ""] ?? 0) > 0;
      if (filter === "fixed") return e.isFixed;
      return e.category === filter;
    });
  }, [live, filter, q, me, shareOf]);

  const groups = useMemo(() => {
    const m = new Map<string, typeof filtered>();
    for (const e of filtered) {
      const k = e.date;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(e);
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  return (
    <div className="mx-auto max-w-[760px]">
      <PageTitle
        title="Expenses"
        sub={
          <span className="tnum">
            {formatMoney(total, base)} total · {live.length} expense{live.length === 1 ? "" : "s"}
          </span>
        }
      />
      <div className="sticky top-14 z-10 -mx-4 bg-bg px-4 pb-3 pt-1 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <label className="mb-3 flex h-11 items-center gap-2 rounded-full border border-hairline bg-surface px-4 focus-within:border-sky">
          <MagnifyingGlass size={18} className="text-ink-3" />
          <input type="search" aria-label="Search expenses" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search expenses" className="h-full flex-1 bg-transparent text-ink outline-none placeholder:text-ink-4" />
        </label>
        <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4">
          {(["all", "involves", "mine", "fixed"] as Filter[]).map((f) => (
            <FilterChip key={f} active={filter === f} onClick={() => setFilter(f)}>
              {{ all: "All", involves: "Involves me", mine: "Paid by me", fixed: "Fixed costs" }[f as "all"]}
            </FilterChip>
          ))}
          {CATEGORIES.map((c) => (
            <FilterChip key={c} active={filter === c} onClick={() => setFilter(c)}>
              {CAT_LABEL[c]}
            </FilterChip>
          ))}
        </div>
      </div>

      {live.length === 0 ? (
        <EmptyState
          art={<Receipt size={72} weight="thin" />}
          title="No expenses yet. The first chai counts too."
          action={trip.status === "active" && <Button variant="accent" onClick={() => addExpense()}>Add expense</Button>}
        />
      ) : filtered.length === 0 ? (
        <EmptyState title="Nothing matches this filter." action={<Button variant="outline" onClick={() => { setFilter("all"); setQ(""); }}>Clear filter</Button>} />
      ) : (
        <LayoutGroup>
          <AnimatePresence initial={false} mode="popLayout">
            {groups.map(([date, list]) => {
              const day = diffDays(trip.startDate, date) + 1;
              const dayTotal = list.reduce((a, e) => a + e.amount, 0);
              return (
                <motion.section
                  key={date}
                  layout="position"
                  className="mt-4"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={reduce ? { duration: 0 } : { duration: 0.2 }}
                >
                  <div className="flex items-center justify-between px-1 pb-2">
                    <h3 className="text-xs font-semibold tracking-[0.04em] text-ink-3 uppercase">
                      {day >= 1 ? `Day ${day} · ` : day < 1 ? "Before trip · " : ""}
                      {fmtDay(date)}
                    </h3>
                    <CountUp value={dayTotal} format={(n) => formatMoney(n, base)} step={moneyStep(base)} fromZero={false} className="text-xs font-semibold text-ink-3" />
                  </div>
                  <Card className="divide-y divide-hairline overflow-hidden">
                    <AnimatePresence initial={false}>
                      {[...list]
                        .sort((a, b) => Number(Boolean(b.isFixed)) - Number(Boolean(a.isFixed)))
                        .map((e) => (
                          <motion.div
                            key={e.id}
                            layout
                            className="overflow-hidden"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={spring}
                          >
                            <ExpenseRow e={e} fresh={fresh.has(e.id)} />
                          </motion.div>
                        ))}
                    </AnimatePresence>
                  </Card>
                </motion.section>
              );
            })}
          </AnimatePresence>
        </LayoutGroup>
      )}
    </div>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        "press relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors duration-200",
        active ? "text-bg" : "bg-surface text-ink-2 shadow-[0_1px_3px_rgba(0,41,61,.08)] hover:bg-surface-2",
      )}
    >
      {active && (
        <motion.span
          layoutId="expense-filter-pill"
          className="absolute inset-0 rounded-full bg-ink"
          transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 40 }}
        />
      )}
      <span className="relative">{children}</span>
    </button>
  );
}
