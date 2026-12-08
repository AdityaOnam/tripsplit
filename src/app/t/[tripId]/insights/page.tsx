"use client";
import { DownloadSimple, Lock, Table, ChartBar as ChartIcon, Printer } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { CAT_LABEL, CategoryTile } from "@/components/icons";
import { CountUp, moneyStep } from "@/components/motion";
import { useAuth } from "@/components/providers";
import { SettleUp } from "@/components/settle-up";
import { PageTitle, useTripUI } from "@/components/trip-shell";
import { Avatar, Button, Card, EmptyState } from "@/components/ui";
import { updateTrip } from "@/lib/db";
import { fmtDay, fmtShort } from "@/lib/dates";
import { usableExpenses, useDerived } from "@/lib/derived";
import { CATEGORIES, computeShares, formatMoney, formatShort, toMajorString, tripAnalytics } from "@/lib/money";
import { toExpenseLite, useLoadedTrip } from "@/lib/useTrip";

export default function InsightsPage() {
  const { trip, members, settlements, stops, me, isAdmin } = useLoadedTrip();
  const { live, transfers, name } = useDerived();
  const { user } = useAuth();
  const { addExpense } = useTripUI();
  const base = trip.baseCurrency;
  const fmt = (n: number) => formatMoney(n, base);
  const fmtSigned = (n: number) => formatMoney(n, base, { sign: true });
  const step = moneyStep(base);
  const a = useMemo(
    () => tripAnalytics(members.map((m) => m.id), usableExpenses(members.map((m) => m.id), live.map(toExpenseLite)), settlements, trip.startDate, trip.endDate),
    [members, live, settlements, trip.startDate, trip.endDate],
  );

  if (live.length < 1)
    return (
      <EmptyState title="Add a few expenses to see where the money went." action={trip.status === "active" && <Button variant="accent" onClick={() => addExpense()}>Add expense</Button>} />
    );

  const cats = CATEGORIES.map((c) => ({ c, label: CAT_LABEL[c], v: a.byCategory[c] })).filter((x) => x.v > 0).sort((x, y) => y.v - x.v);
  const top = cats[0];
  const daily = a.byDay.map((d) => ({ ...d, label: `D${d.day}` }));
  const avg = a.total / Math.max(1, daily.filter((d) => d.total > 0).length);
  const peak = [...daily].sort((x, y) => y.total - x.total)[0];
  const people = members.map((m) => ({ id: m.id, name: m.name, paid: a.ledger[m.id]?.paid ?? 0, consumed: a.ledger[m.id]?.consumed ?? 0, net: a.ledger[m.id]?.net ?? 0, color: m.color }));
  const activePeople = people.filter((p) => p.paid || p.consumed);
  const byStop = stops
    .map((s) => ({ s, v: live.filter((e) => e.stopId === s.id).reduce((x, e) => x + e.amount, 0) }))
    .filter((x) => x.v > 0);

  function exportCsv() {
    const rows = [["Date", "Title", "Category", `Amount (${base})`, "Paid by", "Split", ...members.map((m) => m.name)]];
    for (const e of [...live].sort((x, y) => x.date.localeCompare(y.date))) {
      const sh = toExpenseLite(e);
      let shares: Record<string, number> = {};
      try {
        shares = computeShares(sh);
      } catch {}
      rows.push([e.date, e.title, e.category, toMajorString(e.amount, base), name(e.payerId), e.splitType, ...members.map((m) => toMajorString(shares[m.id] ?? 0, base))]);
    }
    rows.push([]);
    rows.push(["Settlement plan"]);
    transfers.forEach((t) => rows.push([name(t.from), "pays", name(t.to), toMajorString(t.amount, base)]));
    // Quote every cell, and defuse titles a spreadsheet would run as a formula (=, +, @, or - followed by text).
    const cell = (c: unknown) => {
      const v = String(c ?? "");
      return `"${(/^[=+@\t\r]|^-(?![\d.])/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    };
    const csv = rows.map((r) => r.map(cell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const el = document.createElement("a");
    el.href = url;
    el.download = `${trip.name.replace(/\W+/g, "-")}-tripsplit.csv`;
    el.click();
    URL.revokeObjectURL(url);
  }

  async function closeTrip() {
    if (!confirm("Close the trip? Expenses and route get locked and the final settlement is shown to everyone. You can reopen it later.")) return;
    await updateTrip(trip.id, { status: "closed", closedAt: Date.now() }, { uid: user!.uid, name: me?.name ?? "Admin" }, "closed the trip");
    toast("Trip closed. Final settlement is ready.");
  }

  return (
    <div className="mx-auto max-w-[1040px]">
      <PageTitle
        title={trip.status === "closed" ? "Final trip analysis" : "Insights"}
        sub={trip.status === "closed" ? `Closed · ${fmtShort(trip.endDate)}` : "Live. Updates with every expense."}
        right={
          <div className="flex gap-1 print:hidden">
            <Button size="sm" variant="outline" onClick={exportCsv}>
              <DownloadSimple size={16} /> CSV
            </Button>
            <Button size="sm" variant="outline" onClick={() => window.print()} aria-label="Print or save as PDF">
              <Printer size={16} />
            </Button>
          </div>
        }
      />
      {trip.status === "active" && isAdmin && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[14px] bg-surface-2 p-4 print:hidden">
          <Lock size={20} className="text-ink-2" />
          <p className="flex-1 text-sm text-ink-2">Trip over? Close it to lock expenses and publish the final settlement.</p>
          <Button size="sm" onClick={closeTrip}>
            Close trip
          </Button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Total */}
        <Card className="p-5 lg:col-span-2">
          <p className="text-sm font-semibold text-ink-3">Total trip cost</p>
          <p className="tnum font-display text-[44px] font-bold leading-[48px] tracking-tight text-ink">
            <CountUp value={a.total} format={fmt} step={step} />
          </p>
          <p className="mt-1 text-sm text-ink-3">
            <CountUp value={Math.round(a.total / Math.max(1, activePeople.length))} format={fmt} step={step} /> per person on average ·{" "}
            <CountUp value={a.perDay} format={fmt} step={step} />/day · {a.tripDays} days · {live.length} expenses
          </p>
        </Card>

        <ChartCard title={top ? `${top.label} was ${Math.round((top.v / a.total) * 100)}% of the trip` : "By category"} sub="Category-wise breakdown" table={cats.map((x) => [x.label, formatMoney(x.v, base), `${Math.round((x.v / a.total) * 100)}%`])}>
          <ResponsiveContainer width="100%" height={Math.max(160, cats.length * 44)}>
            <BarChart data={cats} layout="vertical" margin={{ left: 8, right: 56, top: 4, bottom: 4 }}>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="label" width={84} tickLine={false} axisLine={false} tick={{ fill: "var(--ink-2)", fontSize: 13 }} />
              <Tooltip content={<Tip base={base} />} cursor={{ fill: "var(--surface-2)" }} />
              <Bar dataKey="v" radius={[0, 4, 4, 0]} barSize={22} label={{ position: "right", formatter: (v: unknown) => formatShort(Number(v), base), fill: "var(--ink-2)", fontSize: 12 }}>
                {cats.map((x) => (
                  <Cell key={x.c} fill={`var(--cat-${x.c})`} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title={peak && peak.total > 0 ? `Biggest day: Day ${peak.day}, ${formatMoney(peak.total, base)}` : "Day by day"}
          sub="Day-wise spending · dashed line = daily average"
          table={daily.map((d) => [`Day ${d.day} · ${fmtDay(d.date)}`, formatMoney(d.total, base)])}
        >
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={daily} margin={{ left: -8, right: 8, top: 8, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--hairline)" strokeDasharray="3 3" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--ink-3)", fontSize: 12 }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--ink-3)", fontSize: 12 }} tickFormatter={(v) => formatShort(v, base)} width={56} />
              <Tooltip content={<Tip base={base} days />} cursor={{ fill: "var(--surface-2)" }} />
              {CATEGORIES.map((c, i) => (
                <Bar key={c} dataKey={c} stackId="d" fill={`var(--cat-${c})`} radius={i === CATEGORIES.length - 1 ? [4, 4, 0, 0] : 0} name={CAT_LABEL[c]} />
              ))}
              <ReferenceLine y={avg} stroke="var(--ink-3)" strokeDasharray="4 4" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Paid vs consumed"
          sub="What each person paid for the group vs. their actual share"
          table={people.map((p) => [p.name, `paid ${formatMoney(p.paid, base)}`, `share ${formatMoney(p.consumed, base)}`, `net ${formatMoney(p.paid - p.consumed, base, { sign: true })}`])}
          wide
        >
          <ResponsiveContainer width="100%" height={Math.max(180, people.length * 56)}>
            <BarChart data={people} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }} barGap={2}>
              <CartesianGrid horizontal={false} stroke="var(--hairline)" strokeDasharray="3 3" />
              <XAxis type="number" tickLine={false} axisLine={false} tick={{ fill: "var(--ink-3)", fontSize: 12 }} tickFormatter={(v) => formatShort(v, base)} />
              <YAxis type="category" dataKey="name" width={72} tickLine={false} axisLine={false} tick={{ fill: "var(--ink-2)", fontSize: 13 }} />
              <Tooltip content={<Tip base={base} />} cursor={{ fill: "var(--surface-2)" }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 13, color: "var(--ink-2)" }} />
              <Bar dataKey="paid" name="Paid" fill="var(--ink)" radius={[0, 4, 4, 0]} barSize={14} />
              <Bar dataKey="consumed" name="Consumed" fill="var(--accent)" radius={[0, 4, 4, 0]} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {people.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-[10px] bg-surface-2 px-3 py-2 text-sm">
                <Avatar name={p.name} color={p.color} size={24} />
                <span className="flex-1 truncate font-medium text-ink">{p.name}</span>
                <span className={`tnum font-semibold ${p.paid - p.consumed > 0 ? "text-owed" : p.paid - p.consumed < 0 ? "text-owe" : "text-ink-3"}`}>
                  <CountUp value={p.paid - p.consumed} format={fmtSigned} step={step} />
                </span>
              </li>
            ))}
          </ul>
        </ChartCard>

        <Card className="p-5">
          <p className="font-semibold text-ink">Biggest expenses</p>
          <ul className="mt-3 divide-y divide-hairline">
            {a.biggest.map((e) => {
              const full = live.find((x) => x.id === e.id)!;
              return (
                <li key={e.id} className="flex items-center gap-3 py-2.5">
                  <CategoryTile category={e.category} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink">{full.title}</span>
                    <span className="text-xs text-ink-3">
                      {name(e.payerId)} · {fmtDay(e.date)}
                    </span>
                  </span>
                  <span className="tnum font-semibold text-ink">{formatMoney(e.amount, base)}</span>
                </li>
              );
            })}
          </ul>
        </Card>

        {byStop.length > 0 && (
          <Card className="p-5">
            <p className="font-semibold text-ink">Spend by stop</p>
            <ul className="mt-3 space-y-2.5">
              {byStop
                .sort((x, y) => y.v - x.v)
                .map(({ s, v }) => (
                  <li key={s.id}>
                    <div className="flex justify-between text-sm">
                      <span className="font-medium text-ink">{s.name}</span>
                      <span className="tnum font-semibold text-ink-2">{formatMoney(v, base)}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-surface-2">
                      <div className="h-full rounded-full bg-ink" style={{ width: `${(v / a.total) * 100}%` }} />
                    </div>
                  </li>
                ))}
            </ul>
          </Card>
        )}

        <Card className="p-5 lg:col-span-2">
          <p className="font-display text-xl font-semibold text-ink">Settlement plan</p>
          <p className="mb-4 mt-0.5 text-sm text-ink-3">
            {transfers.length} payment{transfers.length === 1 ? "" : "s"} instead of up to {Math.max(0, activePeople.filter((p) => p.net !== 0).length - 1)}. Debts are combined (circular debts
            cancel), and the fewest transfers are found exactly.
          </p>
          <SettleUp compact />
        </Card>
      </div>
    </div>
  );
}

function ChartCard({ title, sub, children, table, wide }: { title: string; sub: string; children: React.ReactNode; table: string[][]; wide?: boolean }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card className={`p-5 ${wide ? "lg:col-span-2" : ""}`}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-ink">{title}</p>
          <p className="text-sm text-ink-3">{sub}</p>
        </div>
        <button onClick={() => setAsTable(!asTable)} className="press grid size-9 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-surface-2 print:hidden" aria-label={asTable ? "View as chart" : "View as table"}>
          {asTable ? <ChartIcon size={18} /> : <Table size={18} />}
        </button>
      </div>
      {asTable ? (
        <table className="w-full text-sm">
          <tbody className="divide-y divide-hairline">
            {table.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j} className={`tnum py-2 ${j ? "text-right text-ink-2" : "font-medium text-ink"}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        children
      )}
    </Card>
  );
}

function Tip({ active, payload, label, base, days }: { active?: boolean; payload?: { name?: string; value?: number; color?: string; dataKey?: string; payload?: Record<string, unknown> }[]; label?: string; base: string; days?: boolean }) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => (p.value ?? 0) > 0);
  const total = days ? Number(payload[0]?.payload?.total ?? 0) : null;
  return (
    <div className="rounded-[10px] bg-surface p-3 text-sm shadow-[var(--shadow-float)]">
      {label && <p className="mb-1 font-semibold text-ink">{days ? `${label} · ${formatMoney(total ?? 0, base)}` : label}</p>}
      {rows.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-ink-2">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          {p.name === "v" ? "" : `${p.name}: `}
          <span className="tnum font-semibold">{formatMoney(p.value ?? 0, base)}</span>
        </p>
      ))}
    </div>
  );
}
