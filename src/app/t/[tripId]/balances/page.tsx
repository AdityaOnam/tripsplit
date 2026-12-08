"use client";
import { ArrowRight, CurrencyInr } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { BalanceHero } from "@/components/money-bits";
import { CountUp, moneyStep } from "@/components/motion";
import { PageTitle, useTripUI } from "@/components/trip-shell";
import { Avatar, Badge, Button, Card, cx, EmptyState, Segmented } from "@/components/ui";
import { fmtShort } from "@/lib/dates";
import { useDerived } from "@/lib/derived";
import { formatMoney } from "@/lib/money";
import { useLoadedTrip } from "@/lib/useTrip";

export default function BalancesPage() {
  const [tab, setTab] = useState<"balances" | "settle">("balances");
  return (
    <div className="mx-auto max-w-[760px]">
      <PageTitle title={tab === "balances" ? "Balances" : "Settle up"} right={<Segmented value={tab} onChange={setTab} options={[{ value: "balances", label: "Balances" }, { value: "settle", label: "Settle up" }]} />} />
      {tab === "balances" ? <Balances onSettle={() => setTab("settle")} /> : <SettleUp />}
    </div>
  );
}

function Balances({ onSettle }: { onSettle: () => void }) {
  const { trip, members, me } = useLoadedTrip();
  const { ledger, live, transfers } = useDerived();
  const { addExpense } = useTripUI();
  const [open, setOpen] = useState<string | null>(null);
  const base = trip.baseCurrency;
  const reduce = useReducedMotion();
  const step = moneyStep(base);
  const max = Math.max(1, ...Object.values(ledger).map((l) => Math.abs(l.net)));
  const sorted = [...members].sort((a, b) => (ledger[b.id]?.net ?? 0) - (ledger[a.id]?.net ?? 0));
  const furthest = [...members].filter((m) => m.status === "active").sort((a, b) => (ledger[a.id]?.net ?? 0) - (ledger[b.id]?.net ?? 0))[0];

  if (live.length === 0)
    return <EmptyState title="Balances show up after the first expense." action={trip.status === "active" && <Button variant="accent" onClick={() => addExpense()}>Add expense</Button>} />;

  return (
    <div className="space-y-4">
      <BalanceHero link={false} />
      {furthest && (ledger[furthest.id]?.net ?? 0) < 0 && trip.status === "active" && (
        <div className="flex items-center gap-3 rounded-[14px] bg-accent-soft p-4 text-sm text-ink">
          <CurrencyInr size={22} className="shrink-0" />
          <span>
            <b>{furthest.id === me?.id ? "You are" : `${furthest.name} is`} furthest behind.</b> {furthest.id === me?.id ? "Pay" : "Let them pay"} for the next thing to even it out without any transfers.
          </span>
        </div>
      )}
      <Card className="divide-y divide-hairline">
        {sorted.map((m) => {
          const l = ledger[m.id] ?? { net: 0, paid: 0, consumed: 0, sent: 0, received: 0 };
          const w = (Math.abs(l.net) / max) * 50;
          return (
            <div key={m.id}>
              <button className="press flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(open === m.id ? null : m.id)} aria-expanded={open === m.id}>
                <Avatar name={m.name} color={m.color} faded={m.status === "left"} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate font-medium text-ink">
                      {m.name}
                      {m.id === me?.id && " (you)"}
                    </span>
                    {m.status === "left" && <Badge>Left</Badge>}
                    {m.intervals?.[0]?.from > trip.startDate && <Badge tone="info">Joined {fmtShort(m.intervals[0].from)}</Badge>}
                  </span>
                  <span className="relative mt-2 block h-1.5 rounded-full bg-surface-2">
                    <span className="absolute left-1/2 top-[-3px] h-3 w-px bg-ink-4" />
                    <motion.span
                      className={cx("absolute top-0 h-full rounded-full", l.net >= 0 ? "bg-owed" : "bg-owe")}
                      style={l.net >= 0 ? { left: "50%" } : { right: "50%" }}
                      initial={reduce ? false : { width: "0%" }}
                      animate={{ width: `${w}%` }}
                      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 120, damping: 20, delay: 0.05 }}
                    />
                  </span>
                </span>
                <span className="tnum w-28 shrink-0 text-right text-sm font-semibold">
                  {l.net === 0 ? <span className="text-ink-3">₹0 settled</span> : <span className={l.net > 0 ? "text-owed" : "text-owe"}><CountUp value={l.net} format={(n) => formatMoney(n, base, { sign: true })} step={step} /></span>}
                  <span className="block text-xs font-medium text-ink-3">{l.net > 0 ? "gets back" : l.net < 0 ? "owes" : ""}</span>
                </span>
              </button>
              {open === m.id && (
                <div className="grid grid-cols-3 gap-2 px-4 pb-4 text-center text-sm">
                  <Stat label="Paid" v={formatMoney(l.paid, base)} />
                  <Stat label="Share (consumed)" v={formatMoney(l.consumed, base)} />
                  <Stat label="Settled" v={`${formatMoney(l.sent, base)} / ${formatMoney(l.received, base)}`} hint="sent / received" />
                </div>
              )}
            </div>
          );
        })}
      </Card>
      {transfers.length > 0 && (
        <Button full variant="outline" onClick={onSettle}>
          See the {transfers.length}-payment settle-up plan <ArrowRight size={18} />
        </Button>
      )}
    </div>
  );
}

function Stat({ label, v, hint }: { label: string; v: string; hint?: string }) {
  return (
    <div className="rounded-[10px] bg-surface-2 px-2 py-2.5">
      <p className="text-xs text-ink-3">{label}</p>
      <p className="tnum font-semibold text-ink">{v}</p>
      {hint && <p className="text-[11px] text-ink-4">{hint}</p>}
    </div>
  );
}


import { SettleUp } from "@/components/settle-up";
