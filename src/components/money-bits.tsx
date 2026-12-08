"use client";
import { PushPin, Path as PathIcon, ShieldWarning } from "@phosphor-icons/react";
import Link from "next/link";
import { useDerived } from "@/lib/derived";
import { formatMoney } from "@/lib/money";
import type { Expense } from "@/lib/types";
import { useLoadedTrip } from "@/lib/useTrip";
import { CategoryTile } from "./icons";
import { CountUp, moneyStep } from "./motion";
import { useTripUI } from "./trip-shell";
import { cx } from "./ui";

export function ExpenseRow({ e, fresh }: { e: Expense; fresh?: boolean }) {
  const { trip, me } = useLoadedTrip();
  const { shareOf, name } = useDerived();
  const { addExpense } = useTripUI();
  const base = trip.baseCurrency;
  const shares = shareOf(e);
  const mine = shares[me?.id ?? ""] ?? 0;
  const iPaid = e.payerId === me?.id;
  const rel = iPaid ? e.amount - mine : -mine;
  const n = Object.keys(shares).length;
  return (
    <button
      onClick={() => addExpense({ edit: e })}
      className={cx("press flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2", fresh && "flash")}
      aria-label={`${e.title}, ${formatMoney(e.amount, base)}`}
    >
      <CategoryTile category={e.category} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-bold text-ink">{e.title}</span>
          {e.isFixed && <PushPin size={14} weight="fill" className="shrink-0 text-ink-3" aria-label="Fixed cost" />}
          {e.splitType === "route" && <PathIcon size={14} className="shrink-0 text-ink-3" aria-label="Route split" />}
          {(e.overridden?.length ?? 0) > 0 && <ShieldWarning size={14} className="shrink-0 text-warning" aria-label="Admin override" />}
        </span>
        <span className="block truncate text-[13px] font-medium text-ink-3">
          {iPaid ? "You" : name(e.payerId)} paid · {n === 1 ? `for ${shares[e.payerId] ? "themself" : name(Object.keys(shares)[0])}` : `split ${n} ways`}
          {e.originalCurrency ? ` · ${formatMoney(e.originalAmount ?? 0, e.originalCurrency)}` : ""}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="tnum block text-[15px] font-extrabold text-ink">{formatMoney(e.amount, base)}</span>
        <span className={cx("tnum block text-xs font-medium", rel > 0 ? "text-owed" : rel < 0 ? "text-owe" : "text-ink-3")}>
          {rel > 0 ? `you lent ${formatMoney(rel, base)}` : rel < 0 ? `you owe ${formatMoney(-rel, base)}` : "not involved"}
        </span>
      </span>
    </button>
  );
}

export function NetText({ net, currency, className }: { net: number; currency: string; className?: string }) {
  if (net === 0) return <span className={cx("text-ink-3", className)}>settled up</span>;
  return (
    <span className={cx(net > 0 ? "text-owed" : "text-owe", className)}>
      {net > 0 ? "gets back " : "owes "}
      {formatMoney(Math.abs(net), currency)}
    </span>
  );
}

export function BalanceHero({ link = true }: { link?: boolean }) {
  const { trip, me } = useLoadedTrip();
  const { ledger, total } = useDerived();
  const l = me ? ledger[me.id] : undefined;
  const net = l?.net ?? 0;
  const base = trip.baseCurrency;
  const fmt = (n: number) => formatMoney(n, base);
  const step = moneyStep(base);
  const body = (
    <div className="relative overflow-hidden rounded-[24px] bg-[#00293d] p-5 text-white shadow-[0_10px_30px_rgba(0,41,61,.25)]">
      <svg className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 text-white/[0.06]" viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r="48" fill="currentColor" />
      </svg>
      <svg className="pointer-events-none absolute -bottom-16 right-16 h-32 w-32 text-[#f11f4c]/25" viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r="48" fill="currentColor" />
      </svg>
      <div className="relative">
        <p className="eyebrow !text-[#ffb21e]">{net > 0 ? "You get back" : net < 0 ? "You owe" : "Your balance"}</p>
        <p className={cx("tnum mt-2 font-display text-[44px] leading-[48px]", net > 0 ? "text-[#3ed69b]" : net < 0 ? "text-[#ff6b85]" : "text-white")}>
          {net === 0 ? "Settled up" : <CountUp value={Math.abs(net)} format={fmt} step={step} />}
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
          {[
            ["Trip total", total],
            ["You paid", l?.paid ?? 0],
            ["Your share", l?.consumed ?? 0],
          ].map(([k, v]) => (
            <div key={k as string}>
              <p className="tnum text-[15px] font-extrabold">
                <CountUp value={v as number} format={fmt} step={step} />
              </p>
              <p className="text-[11px] font-semibold text-white/55 uppercase">{k}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
  return link ? (
    <Link href={`/t/${trip.id}/balances`} className="press block">
      {body}
    </Link>
  ) : (
    body
  );
}
