"use client";
import { Check, Lock, PushPin, Trash, Warning, Path as PathIcon } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { addExpense, ConflictError, setExpenseDeleted, updateExpense, type ExpenseInput } from "@/lib/db";
import { addDays, diffDays, fmtDay, todayIn } from "@/lib/dates";
import { guessCategory } from "@/lib/derived";
import {
  apportion,
  CATEGORIES,
  computeShares,
  currencyExponent,
  formatMoney,
  inactiveReason,
  isActiveOn,
  parseAmount,
  splitByRoute,
  toMajorString,
  type Category,
  type SplitType,
} from "@/lib/money";
import type { Expense } from "@/lib/types";
import { toMemberLite, useLoadedTrip } from "@/lib/useTrip";
import { useAuth } from "./providers";
import { CAT_ICON, CAT_LABEL } from "./icons";
import { Avatar, Button, Chip, cx, Input, Sheet, Textarea } from "./ui";

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "THB", "SGD", "JPY", "NPR", "LKR", "IDR", "MYR", "AUD", "CHF"];

type Step = "main" | "payer" | "people" | "split";

export function ExpenseSheet({
  open,
  onOpenChange,
  edit,
  initialDate,
  preset,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  edit?: Expense;
  initialDate?: string;
  preset?: Partial<Expense>;
}) {
  const { trip, members, stops, me, isAdmin } = useLoadedTrip();
  const { user, name: myName } = useAuth();
  const actor = { uid: user?.uid ?? "", name: me?.name ?? myName ?? "Someone" };
  const base = trip.baseCurrency;
  const src = edit ?? preset;

  const defaultDate = (() => {
    if (initialDate) return initialDate;
    const t = todayIn(trip.timezone);
    if (t < trip.startDate) return trip.startDate;
    if (t > trip.endDate) return trip.endDate;
    return t;
  })();

  const [title, setTitle] = useState(src?.title ?? "");
  const [category, setCategory] = useState<Category>(src?.category ?? "food");
  const [catTouched, setCatTouched] = useState(Boolean(src?.category));
  const [currency, setCurrency] = useState(edit?.originalCurrency ?? base);
  const [amountStr, setAmountStr] = useState(() => {
    if (edit?.originalAmount && edit.originalCurrency) return toMajorString(edit.originalAmount, edit.originalCurrency);
    if (src?.amount) return toMajorString(src.amount, base);
    return "";
  });
  const [rateMicros, setRateMicros] = useState<number | null>(edit?.rateMicros ?? null);
  const [rateState, setRateState] = useState<"idle" | "loading" | "ok" | "fail">(edit?.rateMicros ? "ok" : "idle");
  const [date, setDate] = useState(src?.date ?? defaultDate);
  const [payerId, setPayerId] = useState(src?.payerId ?? me?.id ?? members[0]?.id);
  const [splitType, setSplitType] = useState<SplitType>(src?.splitType ?? "equal");
  const memberLites = useMemo(() => members.map(toMemberLite), [members]);
  const eligibleOn = (d: string) => memberLites.filter((m) => isActiveOn(m, d)).map((m) => m.id);
  const [participants, setParticipants] = useState<string[]>(src?.participants ?? eligibleOn(src?.date ?? defaultDate));
  const [peopleTouched, setPeopleTouched] = useState(Boolean(edit));
  const [exactStr, setExactStr] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(edit?.exact ?? {}).map(([k, v]) => [k, toMajorString(v, base)])),
  );
  const [locked, setLocked] = useState<Record<string, boolean>>({});
  const [weights, setWeights] = useState<Record<string, number>>(edit?.weights ?? {});
  const [isFixed, setIsFixed] = useState(Boolean(src?.isFixed));
  const [stopId, setStopId] = useState<string | null>(src?.stopId ?? null);
  const [notes, setNotes] = useState(edit?.notes ?? "");
  const [step, setStep] = useState<Step>("main");
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<Expense | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Route split state: indices into the route stops
  const [routeFrom, setRouteFrom] = useState(0);
  const [routeTo, setRouteTo] = useState(Math.max(1, stops.length - 1));
  const [riders, setRiders] = useState<Record<string, [number, number]>>(edit?.route?.riders ?? {});

  useEffect(() => {
    if (edit?.route) {
      const fi = stops.findIndex((s) => s.id === edit.route!.fromStopId);
      const ti = stops.findIndex((s) => s.id === edit.route!.toStopId);
      if (fi >= 0) setRouteFrom(fi);
      if (ti >= 0) setRouteTo(ti);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Late-joiner rule: when the date changes, default participants follow who is on the trip that day.
  useEffect(() => {
    if (!peopleTouched) setParticipants(eligibleOn(date));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, peopleTouched, members]);

  // Category auto-suggest from title.
  useEffect(() => {
    if (catTouched) return;
    const g = guessCategory(title);
    if (g) setCategory(g);
  }, [title, catTouched]);

  // Exchange rate for foreign-currency expenses, frozen at save.
  useEffect(() => {
    if (currency === base) {
      setRateMicros(null);
      setRateState("idle");
      return;
    }
    if (edit?.originalCurrency === currency && edit.rateMicros) return;
    let cancelled = false;
    setRateState("loading");
    const day = date > todayIn(trip.timezone) ? "latest" : date;
    fetch(`https://api.frankfurter.dev/v1/${day}?base=${currency}&symbols=${base}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j) => {
        if (cancelled) return;
        const rate = j?.rates?.[base];
        if (typeof rate !== "number") throw new Error("no rate");
        setRateMicros(Math.round(rate * 1e6));
        setRateState("ok");
      })
      .catch(() => {
        if (!cancelled) setRateState("fail");
      });
    return () => {
      cancelled = true;
    };
  }, [currency, base, date, trip.timezone, edit]);

  const origMinor = parseAmount(amountStr, currency);
  const amount = useMemo(() => {
    if (origMinor == null) return null;
    if (currency === base) return origMinor;
    if (!rateMicros) return null;
    // integer conversion: orig (minor) * rate / 1e6 * 10^(expBase - expOrig), rounded half-up once
    const diff = currencyExponent(base) - currencyExponent(currency);
    const B = BigInt;
    const num = B(origMinor) * B(rateMicros) * B(10 ** Math.max(0, diff));
    const den = B(1_000_000) * B(10 ** Math.max(0, -diff));
    return Number((num * B(2) + den) / (B(2) * den));
  }, [origMinor, currency, base, rateMicros]);

  const exactMinor = useMemo(() => {
    const out: Record<string, number> = {};
    for (const id of participants) {
      const v = parseAmount(exactStr[id] ?? "", base);
      out[id] = v ?? 0;
    }
    return out;
  }, [exactStr, participants, base]);
  const assigned = Object.values(exactMinor).reduce((a, b) => a + b, 0);
  const remainder = (amount ?? 0) - assigned;

  const routeSegments = useMemo(() => {
    const segs: { from: number; to: number; weight: number }[] = [];
    for (let i = routeFrom; i < routeTo; i++) segs.push({ from: i, to: i + 1, weight: Math.round((stops[i + 1]?.legKm ?? 0) * 1000) || 1 });
    return segs;
  }, [routeFrom, routeTo, stops]);

  const routeShares = useMemo(() => {
    if (splitType !== "route" || !amount) return null;
    const rs = participants.map((id) => {
      const [b, a] = riders[id] ?? [routeFrom, routeTo];
      return { id, boardAt: Math.max(0, b - routeFrom), alightAt: Math.min(routeTo - routeFrom, a - routeFrom) };
    });
    try {
      return splitByRoute(
        amount,
        routeSegments.map((s) => s.weight),
        rs.filter((r) => r.alightAt > r.boardAt),
      );
    } catch {
      return null;
    }
  }, [splitType, amount, participants, riders, routeFrom, routeTo, routeSegments]);

  const outside = participants.filter((id) => {
    const m = memberLites.find((x) => x.id === id);
    return m && !isActiveOn(m, date);
  });

  const preview = useMemo(() => {
    if (!amount || participants.length === 0) return null;
    try {
      if (splitType === "equal") {
        const parts = apportion(amount, participants.map(() => 1));
        const hi = Math.max(...parts);
        const lo = Math.min(...parts);
        if (hi === lo) return `${formatMoney(hi, base, { exact: true })} each`;
        const nHi = parts.filter((p) => p === hi).length;
        return `${formatMoney(hi, base, { exact: true })} × ${nHi}, ${formatMoney(lo, base, { exact: true })} × ${parts.length - nHi} (rounding keeps the total exact)`;
      }
    } catch {
      return null;
    }
    return null;
  }, [amount, participants, splitType, base]);

  function validate(): string | null {
    if (!title.trim()) return "Give it a title, like “Dinner at Chokhi Dhani”";
    if (origMinor == null || origMinor <= 0) return `Amount must be more than ${formatMoney(0, currency)}`;
    if (amount == null) return rateState === "loading" ? "Fetching the exchange rate…" : "Enter the exchange rate";
    if (participants.length === 0) return "Pick at least one person to split with";
    if (outside.length && !isAdmin && !(edit && sameSet(outside, edit.overridden ?? []))) return "Only admins can include people outside their trip dates";
    if (splitType === "exact" && remainder !== 0)
      return remainder > 0 ? `Assign ${formatMoney(remainder, base, { exact: true })} more` : `${formatMoney(-remainder, base, { exact: true })} over the total`;
    if (splitType === "shares" && participants.every((id) => (weights[id] ?? 1) === 0)) return "Shares can't all be zero";
    if (splitType === "route" && !routeShares) return "Pick a route section and at least one rider";
    return null;
  }

  function buildInput(): ExpenseInput {
    const input: ExpenseInput = {
      title: title.trim(),
      category,
      amount: amount!,
      originalAmount: currency === base ? null : origMinor,
      originalCurrency: currency === base ? null : currency,
      rateMicros: currency === base ? null : rateMicros,
      date,
      payerId: payerId!,
      splitType,
      participants,
      exact: splitType === "exact" ? exactMinor : splitType === "route" ? (routeShares ?? {}) : {},
      weights: splitType === "shares" ? Object.fromEntries(participants.map((id) => [id, weights[id] ?? 1])) : {},
      route:
        splitType === "route"
          ? { fromStopId: stops[routeFrom].id, toStopId: stops[routeTo].id, riders: Object.fromEntries(participants.map((id) => [id, riders[id] ?? [routeFrom, routeTo]])) }
          : null,
      overridden: outside,
      isFixed,
      stopId,
      notes,
    };
    // Final guard: shares must sum exactly to the amount.
    computeShares({ id: "check", ...input, exact: input.exact, weights: input.weights });
    return input;
  }

  async function save(force = false) {
    const v = validate();
    if (v) {
      setError(v);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const input = buildInput();
      const payer = members.find((m) => m.id === payerId)?.name ?? "Someone";
      const summary = `${edit ? "edited" : "added"} ${input.title} · ${formatMoney(input.amount, base)} paid by ${payer}`;
      if (edit) await updateExpense(trip.id, edit.id, conflict ? conflict.version : edit.version, input, actor, summary, force);
      else await addExpense(trip.id, input, actor, summary);
      const myShare = computeShares({ id: "x", ...input })[me?.id ?? ""] ?? 0;
      const lent = payerId === me?.id ? input.amount - myShare : -myShare;
      toast(edit ? "Saved" : "Added", {
        description: lent > 0 ? `You lent ${formatMoney(lent, base)}` : lent < 0 ? `You borrowed ${formatMoney(-lent, base)}` : "You're not involved",
      });
      onOpenChange(false);
    } catch (e) {
      if (e instanceof ConflictError && e.reason === "stale") {
        setConflict(e.remote as Expense);
      } else if (e instanceof ConflictError) {
        toast.error("Someone deleted this expense while you were editing.");
        onOpenChange(false);
      } else {
        setError((e as Error).message || "Couldn't save. Check your connection and try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!edit) return;
    try {
      await setExpenseDeleted(trip.id, edit, true, actor);
    } catch {
      return toast.error("Couldn't delete the expense. Check your connection and try again.");
    }
    onOpenChange(false);
    toast(`Deleted ${edit.title}`, { action: { label: "Undo", onClick: () => setExpenseDeleted(trip.id, edit, false, actor) } });
  }

  const tripDays = Math.max(1, diffDays(trip.startDate, trip.endDate) + 1);
  const payer = members.find((m) => m.id === payerId);
  const splitLabel = { equal: "equally", exact: "by exact amounts", shares: "by shares", route: "by route" }[splitType];
  const closed = trip.status === "closed";

  const footer =
    step === "main" ? (
      <div className="space-y-2">
        {error && (
          <p className="flex items-center gap-1.5 text-sm text-owe" role="alert">
            <Warning size={16} /> {error}
          </p>
        )}
        <div className="flex gap-2">
          {edit && (
            <Button variant="danger" onClick={remove} aria-label="Delete expense" className="px-4" disabled={closed}>
              <Trash size={18} />
            </Button>
          )}
          <Button full onClick={() => save()} loading={saving} disabled={closed}>
            {splitType === "exact" && amount && remainder !== 0
              ? remainder > 0
                ? `Assign ${formatMoney(remainder, base)} more`
                : `${formatMoney(-remainder, base)} over`
              : edit
                ? "Save changes"
                : "Save expense"}
          </Button>
        </div>
      </div>
    ) : (
      <Button full onClick={() => setStep("main")}>
        Done
      </Button>
    );

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={step === "main" ? (edit ? "Edit expense" : "Add expense") : { payer: "Who paid?", people: "Split among", split: "How to split" }[step]} footer={footer}>
      {conflict && (
        <div className="mb-4 rounded-[14px] border border-warning bg-warning-soft p-3 text-sm text-ink">
          <p className="font-semibold">Someone else saved this expense while you were editing.</p>
          <p className="mt-1 text-ink-2">
            Their version: {conflict.title} · {formatMoney(conflict.amount, base)} · {conflict.participants?.length} people. Nothing has been lost; choose what to keep.
          </p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant="outline" onClick={() => onOpenChange(false)}>
              Keep theirs
            </Button>
            <Button size="sm" onClick={() => save(true)}>
              Overwrite with mine
            </Button>
          </div>
        </div>
      )}

      {step === "main" && (
        <div className="space-y-5">
          {/* Amount */}
          <div className="flex items-end gap-2 border-b border-hairline pb-3 focus-within:border-sky">
            <select
              aria-label="Currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="h-10 rounded-full bg-surface-2 px-3 text-sm font-semibold text-ink"
            >
              {Array.from(new Set([base, ...CURRENCIES])).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input
              autoFocus={!edit}
              inputMode="decimal"
              aria-label="Amount"
              placeholder="0"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value.replace(/[^\d.,+\-]/g, ""))}
              className="tnum min-w-0 flex-1 bg-transparent text-right font-display text-[44px] font-bold leading-none text-ink outline-none placeholder:text-ink-4"
            />
          </div>
          {currency !== base && (
            <div className="-mt-3 flex items-center justify-between text-sm text-ink-3">
              {rateState === "loading" && <span>Fetching rate for {fmtDay(date)}…</span>}
              {rateState === "ok" && amount != null && (
                <span>
                  ≈ {formatMoney(amount, base)} at {(rateMicros! / 1e6).toFixed(4)} (rate frozen on save)
                </span>
              )}
              {rateState === "fail" && (
                <label className="flex items-center gap-2">
                  Rate service unavailable. 1 {currency} =
                  <input
                    inputMode="decimal"
                    className="h-8 w-20 rounded-md border border-hairline bg-surface px-2"
                    onChange={(e) => {
                      const r = Number(e.target.value);
                      setRateMicros(r > 0 ? Math.round(r * 1e6) : null);
                    }}
                  />
                  {base}
                </label>
              )}
            </div>
          )}

          <Input placeholder="What was it for? e.g. Dinner at Chokhi Dhani" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title" maxLength={80} />

          <div className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5">
            {CATEGORIES.map((c) => {
              const I = CAT_ICON[c];
              return (
                <Chip
                  key={c}
                  active={category === c}
                  onClick={() => {
                    setCategory(c);
                    setCatTouched(true);
                  }}
                >
                  <I size={16} /> {CAT_LABEL[c]}
                </Chip>
              );
            })}
          </div>

          {/* The sentence */}
          <p className="text-[17px] leading-[2.4] text-ink-2">
            Paid by{" "}
            <Token onClick={() => setStep("payer")}>
              {payer && <Avatar name={payer.name} color={payer.color} size={22} />} {payer?.id === me?.id ? "you" : payer?.name}
            </Token>{" "}
            split <Token onClick={() => setStep("split")}>{splitLabel}</Token> among{" "}
            <Token onClick={() => setStep("people")} tone={outside.length ? "warning" : undefined}>
              {participants.length === members.length ? "everyone" : `${participants.length} ${participants.length === 1 ? "person" : "people"}`}
            </Token>{" "}
            on{" "}
            <Token>
              <input
                type="date"
                aria-label="Date"
                value={date}
                onChange={(e) => e.target.value && setDate(e.target.value)}
                className="bg-transparent outline-none"
              />
            </Token>
          </p>
          <div className="scrollbar-none -mx-5 -mt-3 flex gap-1.5 overflow-x-auto px-5">
            {Array.from({ length: Math.min(tripDays, 21) }, (_, i) => addDays(trip.startDate, i)).map((d, i) => (
              <button
                key={d}
                type="button"
                onClick={() => setDate(d)}
                className={cx("h-8 shrink-0 rounded-full px-3 text-xs font-semibold", d === date ? "bg-ink text-bg" : "bg-surface-2 text-ink-3")}
              >
                Day {i + 1}
              </button>
            ))}
          </div>

          {preview && <p className="-mt-2 text-sm text-ink-3">{preview}</p>}
          {outside.length > 0 && (
            <p className="flex gap-1.5 rounded-[10px] bg-warning-soft p-3 text-sm text-warning">
              <Warning size={18} className="shrink-0" />
              Charging {outside.map((id) => members.find((m) => m.id === id)?.name).join(", ")} outside their trip dates.{" "}
              {isAdmin ? "Admin override, this will be logged." : "Only an admin can do this."}
            </p>
          )}

          {splitType === "exact" && ExactEditor()}
          {splitType === "shares" && SharesEditor()}
          {splitType === "route" && RouteEditor()}

          <div className="space-y-3 border-t border-hairline pt-4">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span>
                <span className="flex items-center gap-1.5 font-semibold text-ink">
                  <PushPin size={16} /> Fixed / pre-booked cost
                </span>
                <span className="text-sm text-ink-3">Hotel booking, tickets, rentals known in advance</span>
              </span>
              <input type="checkbox" checked={isFixed} onChange={(e) => setIsFixed(e.target.checked)} className="size-5 accent-[var(--ink)]" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-ink">Where</span>
              <select value={stopId ?? ""} onChange={(e) => setStopId(e.target.value || null)} className="h-12 w-full rounded-[10px] border border-hairline bg-surface px-3 text-ink">
                <option value="">Not linked to a stop</option>
                {stops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" className="min-h-16" />
          </div>
        </div>
      )}

      {step === "payer" && (
        <ul className="-mx-2">
          {members.map((m) => (
            <li key={m.id}>
              <button
                onClick={() => {
                  setPayerId(m.id);
                  setStep("main");
                }}
                className="press flex w-full items-center gap-3 rounded-[12px] px-2 py-2.5 text-left hover:bg-surface-2"
              >
                <Avatar name={m.name} color={m.color} />
                <span className="flex-1 font-medium text-ink">
                  {m.name}
                  {m.id === me?.id && <span className="text-ink-3"> (you)</span>}
                </span>
                {payerId === m.id && <Check size={20} weight="bold" className="text-ink" />}
              </button>
            </li>
          ))}
        </ul>
      )}

      {step === "people" && (
        <div>
          <div className="mb-2 flex gap-2">
            <Chip
              onClick={() => {
                setParticipants(eligibleOn(date));
                setPeopleTouched(false);
              }}
            >
              Everyone on {fmtDay(date)}
            </Chip>
            <Chip
              onClick={() => {
                setParticipants([]);
                setPeopleTouched(true);
              }}
            >
              Clear
            </Chip>
          </div>
          <ul className="-mx-2">
            {members.map((m) => {
              const reason = inactiveReason(toMemberLite(m), date);
              const on = participants.includes(m.id);
              const disabled = Boolean(reason) && !isAdmin && !on;
              return (
                <li key={m.id}>
                  <button
                    disabled={disabled}
                    onClick={() => {
                      setPeopleTouched(true);
                      setParticipants((p) => (on ? p.filter((x) => x !== m.id) : members.filter((x) => p.includes(x.id) || x.id === m.id).map((x) => x.id)));
                    }}
                    className="press flex w-full items-center gap-3 rounded-[12px] px-2 py-2.5 text-left enabled:hover:bg-surface-2 disabled:cursor-not-allowed"
                  >
                    <Avatar name={m.name} color={m.color} faded={Boolean(reason)} />
                    <span className="flex-1">
                      <span className={cx("block font-medium", reason ? "text-ink-3" : "text-ink")}>{m.name}</span>
                      {reason && (
                        <span className="text-xs text-ink-3">
                          {reason.replace(/(\d{4}-\d{2}-\d{2})/, (d) => fmtDay(d))} · {isAdmin ? "tap to include anyway" : "only admins can include"}
                        </span>
                      )}
                    </span>
                    <span className={cx("grid size-6 place-items-center rounded-md border", on ? "border-ink bg-ink text-bg" : "border-hairline")}>
                      {on && <Check size={14} weight="bold" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {step === "split" && (
        <ul className="space-y-2">
          {(
            [
              ["equal", "Equally", "Everyone selected pays the same. Leftover paise go to the first people so the total is exact."],
              ["exact", "Exact amounts", "Type what each person owes. Must add up to the total."],
              ["shares", "By shares", "E.g. 2 shares for a couple, 1 for everyone else."],
              ["route", "By route (shared ride)", "For a cab or rental: each leg is split among the people on board for that leg."],
            ] as [SplitType, string, string][]
          ).map(([v, l, d]) => (
            <li key={v}>
              <button
                onClick={() => {
                  setSplitType(v);
                  setStep("main");
                }}
                className={cx("press w-full rounded-[14px] border p-4 text-left", splitType === v ? "border-ink bg-surface-2" : "border-hairline")}
              >
                <span className="flex items-center gap-2 font-semibold text-ink">
                  {v === "route" && <PathIcon size={18} />} {l}
                </span>
                <span className="mt-0.5 block text-sm text-ink-3">{d}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );

  function ExactEditor() {
    const pct = amount ? Math.min(100, (assigned / amount) * 100) : 0;
    const fillRest = () => {
      if (!amount) return;
      const unlocked = participants.filter((id) => !locked[id]);
      const lockedSum = participants.filter((id) => locked[id]).reduce((a, id) => a + exactMinor[id], 0);
      const rest = amount - lockedSum;
      if (rest < 0 || unlocked.length === 0) return;
      const parts = apportion(rest, unlocked.map(() => 1));
      setExactStr((s) => ({ ...s, ...Object.fromEntries(unlocked.map((id, i) => [id, toMajorString(parts[i], base)])) }));
    };
    return (
      <div className="rounded-[14px] border border-hairline p-3">
        <ul className="space-y-1">
          {participants.map((id) => {
            const m = members.find((x) => x.id === id)!;
            return (
              <li key={id} className="flex items-center gap-2">
                <Avatar name={m.name} color={m.color} size={28} />
                <span className="flex-1 truncate text-sm font-medium text-ink">{m.name}</span>
                {locked[id] && <Lock size={14} className="text-ink-3" />}
                <input
                  inputMode="decimal"
                  aria-label={`${m.name}'s amount`}
                  value={exactStr[id] ?? ""}
                  placeholder="0"
                  onChange={(e) => {
                    setExactStr((s) => ({ ...s, [id]: e.target.value.replace(/[^\d.]/g, "") }));
                    setLocked((l) => ({ ...l, [id]: true }));
                  }}
                  className="tnum h-10 w-28 rounded-[10px] border border-hairline bg-surface px-2 text-right font-semibold text-ink outline-none focus:border-ink"
                />
              </li>
            );
          })}
        </ul>
        <div className="mt-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div className={cx("h-full transition-[width,background-color]", remainder === 0 ? "bg-owed" : remainder < 0 ? "bg-owe" : "bg-warning")} style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-2 flex items-center justify-between text-sm">
            <span className={cx("font-semibold", remainder === 0 ? "text-owed" : remainder < 0 ? "text-owe" : "text-warning")}>
              {!amount
                ? "Enter the total first"
                : remainder === 0
                  ? `${formatMoney(amount, base)} of ${formatMoney(amount, base)} assigned`
                  : remainder > 0
                    ? `${formatMoney(remainder, base, { exact: true })} left to assign`
                    : `${formatMoney(-remainder, base, { exact: true })} over`}
            </span>
            <button type="button" onClick={fillRest} className="font-semibold text-ink underline underline-offset-4">
              Split the rest equally
            </button>
          </div>
        </div>
      </div>
    );
  }

  function SharesEditor() {
    let parts: Record<string, number> = {};
    try {
      if (amount) parts = computeShares({ id: "p", amount, date, payerId: payerId!, category, splitType: "shares", participants, weights: Object.fromEntries(participants.map((id) => [id, weights[id] ?? 1])) });
    } catch {}
    return (
      <ul className="space-y-1 rounded-[14px] border border-hairline p-3">
        {participants.map((id) => {
          const m = members.find((x) => x.id === id)!;
          const w = weights[id] ?? 1;
          return (
            <li key={id} className="flex items-center gap-2">
              <Avatar name={m.name} color={m.color} size={28} />
              <span className="flex-1 truncate text-sm font-medium text-ink">{m.name}</span>
              <span className="tnum w-20 text-right text-sm text-ink-3">{parts[id] != null ? formatMoney(parts[id], base) : ""}</span>
              <div className="flex items-center rounded-full bg-surface-2">
                <button type="button" aria-label="Fewer shares" className="size-9 text-lg font-semibold text-ink" onClick={() => setWeights((s) => ({ ...s, [id]: Math.max(0, w - 1) }))}>
                  −
                </button>
                <span className="tnum w-6 text-center font-semibold text-ink">{w}</span>
                <button type="button" aria-label="More shares" className="size-9 text-lg font-semibold text-ink" onClick={() => setWeights((s) => ({ ...s, [id]: w + 1 }))}>
                  +
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  function RouteEditor() {
    if (stops.length < 2) return <p className="text-sm text-ink-3">Add stops to the route first.</p>;
    return (
      <div className="space-y-3 rounded-[14px] border border-hairline p-3">
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm">
            <span className="mb-1 block font-semibold text-ink">Ride from</span>
            <select value={routeFrom} onChange={(e) => setRouteFrom(Math.min(Number(e.target.value), routeTo - 1))} className="h-10 w-full rounded-[10px] border border-hairline bg-surface px-2 text-ink">
              {stops.slice(0, -1).map((s, i) => (
                <option key={s.id} value={i}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold text-ink">to</span>
            <select value={routeTo} onChange={(e) => setRouteTo(Math.max(Number(e.target.value), routeFrom + 1))} className="h-10 w-full rounded-[10px] border border-hairline bg-surface px-2 text-ink">
              {stops.map((s, i) =>
                i > routeFrom ? (
                  <option key={s.id} value={i}>
                    {s.name}
                  </option>
                ) : null,
              )}
            </select>
          </label>
        </div>
        <p className="text-xs text-ink-3">
          Each leg costs {routeSegments.some((s) => s.weight > 1) ? "in proportion to its distance" : "the same"} and is split among whoever is on board. Fair-division rule
          from the airport game (Littlechild &amp; Owen).
        </p>
        <ul className="space-y-2">
          {participants.map((id) => {
            const m = members.find((x) => x.id === id)!;
            const [b, a] = riders[id] ?? [routeFrom, routeTo];
            return (
              <li key={id} className="flex flex-wrap items-center gap-2 text-sm">
                <Avatar name={m.name} color={m.color} size={26} />
                <span className="w-20 truncate font-medium text-ink">{m.name}</span>
                <select
                  aria-label={`${m.name} gets on at`}
                  value={b}
                  onChange={(e) => setRiders((r) => ({ ...r, [id]: [Number(e.target.value), Math.max(a, Number(e.target.value) + 1)] }))}
                  className="h-9 min-w-0 flex-1 rounded-[8px] border border-hairline bg-surface px-1.5 text-ink"
                >
                  {stops.slice(routeFrom, routeTo).map((s, i) => (
                    <option key={s.id} value={routeFrom + i}>
                      {s.name}
                    </option>
                  ))}
                </select>
                →
                <select
                  aria-label={`${m.name} gets off at`}
                  value={a}
                  onChange={(e) => setRiders((r) => ({ ...r, [id]: [Math.min(b, Number(e.target.value) - 1), Number(e.target.value)] }))}
                  className="h-9 min-w-0 flex-1 rounded-[8px] border border-hairline bg-surface px-1.5 text-ink"
                >
                  {stops.slice(routeFrom + 1, routeTo + 1).map((s, i) => (
                    <option key={s.id} value={routeFrom + 1 + i}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <span className="tnum w-16 text-right font-semibold text-ink">{routeShares?.[id] != null ? formatMoney(routeShares[id], base) : ""}</span>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }
}

function sameSet(a: string[], b: string[]) {
  return a.length === b.length && a.every((x) => b.includes(x));
}

function Token({ children, onClick, tone }: { children: React.ReactNode; onClick?: () => void; tone?: "warning" }) {
  const cls = cx(
    "press mx-0.5 inline-flex h-9 items-center gap-1.5 rounded-full border px-3 align-middle text-[15px] font-semibold focus-within:border-sky",
    tone === "warning" ? "border-warning bg-warning-soft text-warning" : "border-hairline bg-surface-2 text-ink",
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {children}
    </button>
  ) : (
    <span className={cls}>{children}</span>
  );
}
