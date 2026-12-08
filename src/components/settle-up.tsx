"use client";
import { ArrowRight, Check, CheckCircle, QrCode, ShareNetwork, WhatsappLogo, ArrowCounterClockwise } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { celebrate, rowSpring } from "@/components/motion";
import { useAuth } from "@/components/providers";
import { Avatar, Button, Card, cx, EmptyState, Input, Sheet } from "@/components/ui";
import { recordSettlement, setSettlementDeleted } from "@/lib/db";
import { relTime } from "@/lib/dates";
import { useDerived } from "@/lib/derived";
import { formatMoney, parseAmount, toMajorString, type Transfer } from "@/lib/money";
import { useLoadedTrip } from "@/lib/useTrip";

export function upiLink(pa: string, pn: string, amountMinor: number, note: string) {
  const p = new URLSearchParams({ pa, pn, am: toMajorString(amountMinor, "INR"), cu: "INR", tn: note.slice(0, 50) });
  return `upi://pay?${p.toString()}`;
}

export function SettleUp({ compact }: { compact?: boolean }) {
  const { trip, members, me, settlements } = useLoadedTrip();
  const { transfers, name, byId, live } = useDerived();
  const { user } = useAuth();
  const actor = { uid: user?.uid ?? "", name: me?.name ?? "Someone" };
  const base = trip.baseCurrency;
  const [paying, setPaying] = useState<Transfer | null>(null);
  const [qr, setQr] = useState<Transfer | null>(null);
  const [partial, setPartial] = useState("");
  const [saving, setSaving] = useState(false);
  const reduce = useReducedMotion();

  const sortedTransfers = useMemo(
    () => [...transfers].sort((a, b) => Number(b.from === me?.id || b.to === me?.id) - Number(a.from === me?.id || a.to === me?.id)),
    [transfers, me],
  );
  const done = settlements.filter((s) => !s.deleted).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));

  async function markPaid() {
    if (!paying) return;
    const amt = partial ? parseAmount(partial, base) : paying.amount;
    if (!amt || amt <= 0 || amt > paying.amount) {
      toast.error(`Enter an amount up to ${formatMoney(paying.amount, base)}`);
      return;
    }
    setSaving(true);
    try {
      const id = await recordSettlement(trip.id, { fromId: paying.from, toId: paying.to, amount: amt, method: "upi" }, actor, `recorded ${name(paying.from)} paid ${name(paying.to)} ${formatMoney(amt, base)}`);
      toast(`Recorded ${formatMoney(amt, base)} to ${name(paying.to)}`, {
        action: { label: "Undo", onClick: () => setSettlementDeleted(trip.id, id, true, actor, `undid a payment of ${formatMoney(amt, base)}`) },
      });
      celebrate();
      setPaying(null);
      setPartial("");
    } finally {
      setSaving(false);
    }
  }

  function shareText() {
    const lines = [`${trip.name}: settle-up plan (TripSplit)`, ""];
    transfers.forEach((t) => lines.push(`• ${name(t.from)} → ${name(t.to)}: ${formatMoney(t.amount, base)}`));
    if (!transfers.length) lines.push("Everyone is settled up.");
    lines.push("", `${location.origin}/t/${trip.id}/balances`);
    return lines.join("\n");
  }

  async function share() {
    const text = shareText();
    if (navigator.share) await navigator.share({ text }).catch(() => {});
    else {
      await navigator.clipboard.writeText(text);
      toast("Copied the plan");
    }
  }

  if (live.length === 0 && !compact) return <EmptyState title="Nothing to settle yet." />;

  return (
    <div className="space-y-4">
      {!compact && (
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-display text-xl font-semibold text-ink">
              {transfers.length === 0 ? "All square" : `${transfers.length} payment${transfers.length === 1 ? "" : "s"} settle everything`}
            </p>
            <p className="mt-0.5 text-sm text-ink-3">We combined debts so you make the fewest payments. Totals don&apos;t change.</p>
          </div>
          <div className="flex gap-1">
            <a href={`https://wa.me/?text=${encodeURIComponent(typeof window === "undefined" ? "" : shareText())}`} target="_blank" rel="noreferrer" aria-label="Share on WhatsApp" className="press grid size-11 place-items-center rounded-full text-ink-2 hover:bg-surface-2">
              <WhatsappLogo size={22} />
            </a>
            <button onClick={share} aria-label="Share plan" className="press grid size-11 place-items-center rounded-full text-ink-2 hover:bg-surface-2">
              <ShareNetwork size={22} />
            </button>
          </div>
        </div>
      )}

      {transfers.length === 0 ? (
        <motion.div
          initial={reduce ? false : { opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 22 }}
          className="flex flex-col items-center px-6 py-10 text-center"
        >
          <motion.div
            initial={reduce ? false : { scale: 0.4, rotate: -12 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 16, delay: 0.08 }}
            className="grid size-20 place-items-center rounded-full bg-owed text-white shadow-[0_10px_30px_rgba(0,168,107,.3)]"
          >
            <Check size={44} weight="bold" />
          </motion.div>
          <p className="eyebrow mt-5">Nice one</p>
          <p className="mt-2 font-display text-[28px] font-extrabold leading-8 text-ink">All square!</p>
          <p className="mt-1 max-w-[300px] text-sm text-ink-3">Nobody owes anybody. Every bill is evened out.</p>
          {!compact && (
            <Link href={`/t/${trip.id}/insights`} className="mt-5">
              <Button variant="outline">See trip analysis</Button>
            </Link>
          )}
        </motion.div>
      ) : (
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
          {sortedTransfers.map((t) => {
            const mine = t.from === me?.id || t.to === me?.id;
            const to = byId.get(t.to);
            const from = byId.get(t.from);
            return (
              <motion.li
                key={`${t.from}-${t.to}`}
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0, scale: 0.96, marginTop: 0 }}
                transition={reduce ? { duration: 0 } : rowSpring}
                className="overflow-hidden"
              >
                <Card className={cx("p-4", mine && "border-l-4 border-l-accent")}>
                  <div className="flex items-center gap-3">
                    <Avatar name={from?.name ?? "?"} color={from?.color} />
                    <ArrowRight size={18} className="text-ink-3" />
                    <Avatar name={to?.name ?? "?"} color={to?.color} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink">
                        {t.from === me?.id ? "You" : name(t.from)} → {t.to === me?.id ? "you" : name(t.to)}
                      </p>
                      <p className="text-xs text-ink-3">{to?.upiId ? `UPI: ${to.upiId}` : "No UPI ID added"}</p>
                    </div>
                    <p className="tnum font-display text-2xl font-bold text-ink">{formatMoney(t.amount, base)}</p>
                  </div>
                  {!compact && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => setPaying(t)}>
                        <CheckCircle size={18} /> Mark as paid
                      </Button>
                      {to?.upiId && base === "INR" && (
                        <>
                          <motion.a
                            href={upiLink(to.upiId, to.name, t.amount, `TripSplit ${trip.name}`)}
                            whileHover={reduce ? undefined : { y: -1 }}
                            whileTap={reduce ? undefined : { scale: 0.93 }}
                            transition={{ type: "spring", stiffness: 600, damping: 30 }}
                            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-accent px-3 text-sm font-semibold text-accent-ink shadow-[0_4px_14px_rgba(241,31,76,.28)]"
                          >
                            Pay via UPI
                          </motion.a>
                          <Button size="sm" variant="secondary" onClick={() => setQr(t)}>
                            <QrCode size={18} /> QR
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </Card>
              </motion.li>
            );
          })}
          </AnimatePresence>
        </ul>
      )}

      {!compact && done.length > 0 && (
        <section>
          <h3 className="px-1 pb-2 pt-4 text-xs font-semibold tracking-[0.04em] text-ink-3 uppercase">Settled</h3>
          <Card className="divide-y divide-hairline">
            {done.map((s) => (
              <div key={s.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <CheckCircle size={20} weight="fill" className="text-ink-3" />
                <span className="flex-1 text-ink-2">
                  {name(s.fromId)} paid {name(s.toId)} <span className="text-ink-3">· {relTime(s.createdAt)}</span>
                </span>
                <span className="tnum font-semibold text-ink-3">{formatMoney(s.amount, base)}</span>
                <button aria-label="Undo payment" className="press grid size-9 place-items-center rounded-full text-ink-3 hover:bg-surface-2" onClick={() => setSettlementDeleted(trip.id, s.id, true, actor, `undid ${name(s.fromId)} → ${name(s.toId)} ${formatMoney(s.amount, base)}`)}>
                  <ArrowCounterClockwise size={18} />
                </button>
              </div>
            ))}
          </Card>
        </section>
      )}

      <Sheet
        open={Boolean(paying)}
        onOpenChange={(o) => !o && setPaying(null)}
        title="Record a payment"
        description={paying ? `${name(paying.from)} pays ${name(paying.to)} ${formatMoney(paying.amount, base)}` : ""}
        footer={
          <Button full onClick={markPaid} loading={saving}>
            Record payment
          </Button>
        }
      >
        <Input label="Paid partly? Amount" placeholder={paying ? toMajorString(paying.amount, base) : ""} inputMode="decimal" value={partial} onChange={(e) => setPartial(e.target.value)} hint="Leave empty if the full amount was paid." />
      </Sheet>

      <Sheet open={Boolean(qr)} onOpenChange={(o) => !o && setQr(null)} title="Scan to pay" description={qr ? `${formatMoney(qr.amount, base)} to ${name(qr.to)}` : ""}>
        {qr && byId.get(qr.to)?.upiId && (
          <div className="grid place-items-center gap-3 py-4">
            <div className="rounded-[14px] bg-white p-4">
              <QRCodeSVG value={upiLink(byId.get(qr.to)!.upiId!, name(qr.to), qr.amount, `TripSplit ${trip.name}`)} size={220} />
            </div>
            <p className="text-sm text-ink-3">Works with any UPI app: GPay, PhonePe, Paytm, BHIM.</p>
          </div>
        )}
      </Sheet>
      {members.length === 0 && null}
    </div>
  );
}
