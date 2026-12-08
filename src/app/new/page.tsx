"use client";
import { ArrowLeft, Copy, ShareNetwork } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GuestNote } from "@/components/account";
import { useAuth } from "@/components/providers";
import { NotConfigured } from "@/components/not-configured";
import { PlaceInput } from "@/components/place-input";
import { Button, Input } from "@/components/ui";
import { createTrip } from "@/lib/db";
import { addDays, todayIn } from "@/lib/dates";

const CURRENCIES: [string, string][] = [
  ["INR", "Indian rupee"],
  ["USD", "US dollar"],
  ["EUR", "Euro"],
  ["GBP", "British pound"],
  ["AED", "UAE dirham"],
  ["THB", "Thai baht"],
  ["SGD", "Singapore dollar"],
  ["NPR", "Nepalese rupee"],
  ["LKR", "Sri Lankan rupee"],
  ["JPY", "Japanese yen"],
];

export default function NewTrip() {
  const { user, name: savedName, setName, error } = useAuth();
  const router = useRouter();
  const today = todayIn();
  const [step, setStep] = useState(1);
  const [v, setV] = useState({ name: "", origin: "", destination: "", startDate: today, endDate: addDays(today, 4), baseCurrency: "INR", you: savedName });
  // Auth restores the saved name after the first render on a fresh page load: fill it in unless they've typed one.
  const [seenName, setSeenName] = useState(savedName);
  if (savedName !== seenName) {
    setSeenName(savedName);
    if (savedName && !v.you) setV((s) => ({ ...s, you: savedName }));
  }
  const [nameTouched, setNameTouched] = useState(false);
  const [geo, setGeo] = useState<{ origin: { lat: number; lng: number } | null; destination: { lat: number; lng: number } | null }>({ origin: null, destination: null });
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ id: string; code: string } | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  // Dates depend on "today", so set them after mount (the page is prerendered at build time).
  useEffect(() => {
    const t = todayIn();
    setV((s) => ({ ...s, startDate: t, endDate: addDays(t, 4) }));
  }, []);

  if (error === "not-configured") return <NotConfigured />;

  function next() {
    const e: Record<string, string> = {};
    if (step === 1) {
      if (!v.origin.trim()) e.origin = "Where does the trip start?";
      if (!v.destination.trim()) e.destination = "Where does it end?";
      if (v.endDate < v.startDate) e.endDate = "Ends before it starts";
    }
    if (step === 2 && !v.you.trim()) e.you = "Your trip-mates need a name to see";
    setErrs(e);
    if (Object.keys(e).length) return;
    if (step === 1) setStep(2);
    else create();
  }

  async function create() {
    if (!user) return toast.error("Still connecting. Try again in a second.");
    setBusy(true);
    try {
      await setName(v.you);
      const tripName = v.name.trim() || `${v.destination.trim()} trip`;
      const { id, joinCode } = await createTrip({ ...v, name: tripName, originGeo: geo.origin, destinationGeo: geo.destination }, { uid: user.uid, name: v.you.trim() });
      setCreated({ id, code: joinCode });
      setStep(3);
    } catch (e) {
      toast.error(`Couldn't create the trip. ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  const link = created && typeof window !== "undefined" ? `${location.origin}/join/${created.code}` : "";

  return (
    <main className="mx-auto min-h-dvh max-w-[520px] px-4 pb-16 pt-4">
      <div className="mb-6 flex items-center gap-2">
        {step < 3 ? (
          <button onClick={() => (step === 1 ? router.push("/") : setStep(step - 1))} className="press grid size-11 place-items-center rounded-full text-ink hover:bg-surface-2" aria-label="Back">
            <ArrowLeft size={22} />
          </button>
        ) : (
          <span className="size-11" />
        )}
        <div className="flex flex-1 gap-1.5">
          {[1, 2, 3].map((i) => (
            <span key={i} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-ink" : "bg-surface-3"}`} />
          ))}
        </div>
        <span className="w-11 text-right text-sm font-semibold text-ink-3">{step} of 3</span>
      </div>

      {step === 1 && (
        <section className="space-y-4">
          <h1 className="font-display text-[28px] font-semibold">Where &amp; when</h1>
          <div className="grid grid-cols-2 gap-3">
            <PlaceInput
              label="From"
              placeholder="Delhi"
              value={v.origin}
              error={errs.origin}
              autoFocus
              onChange={(origin) => {
                setV((s) => ({ ...s, origin }));
                setGeo((g) => ({ ...g, origin: null }));
              }}
              onPick={(h) => setGeo((g) => ({ ...g, origin: { lat: h.lat, lng: h.lng } }))}
            />
            <PlaceInput
              label="To"
              placeholder="Udaipur"
              value={v.destination}
              error={errs.destination}
              onChange={(d) => {
                setV((s) => ({ ...s, destination: d, name: nameTouched ? s.name : d ? `${d} trip` : "" }));
                setGeo((g) => ({ ...g, destination: null }));
              }}
              onPick={(h) => setGeo((g) => ({ ...g, destination: { lat: h.lat, lng: h.lng } }))}
            />
          </div>
          <p className="-mt-1 text-sm text-ink-3">You can add stops in between on the next screen&apos;s route.</p>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Starts" type="date" value={v.startDate} onChange={(e) => setV({ ...v, startDate: e.target.value, endDate: v.endDate < e.target.value ? e.target.value : v.endDate })} />
            <Input label="Ends" type="date" value={v.endDate} min={v.startDate} error={errs.endDate} onChange={(e) => setV({ ...v, endDate: e.target.value })} />
          </div>
          <Input
            label="Trip name"
            placeholder="Rajasthan trip"
            value={v.name}
            onChange={(e) => {
              setNameTouched(true);
              setV({ ...v, name: e.target.value });
            }}
          />
          <Button full onClick={next}>
            Continue
          </Button>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-4">
          <h1 className="font-display text-[28px] font-semibold">Money</h1>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-ink">Base currency</span>
            <select value={v.baseCurrency} onChange={(e) => setV({ ...v, baseCurrency: e.target.value })} className="h-12 w-full rounded-[10px] border border-hairline bg-surface px-3 text-ink">
              {CURRENCIES.map(([c, n]) => (
                <option key={c} value={c}>
                  {c} · {n}
                </option>
              ))}
            </select>
            <span className="mt-1.5 block text-sm text-ink-3">Balances and the settlement are in this currency. Expenses in other currencies are converted at that day&apos;s rate.</span>
          </label>
          <div>
            <Input label="Your name" placeholder="Aman" value={v.you} error={errs.you} onChange={(e) => setV({ ...v, you: e.target.value })} />
            <GuestNote />
          </div>
          <p className="text-sm text-ink-3">You&apos;ll be the trip admin: you manage members and trip settings.</p>
          <Button full onClick={next} loading={busy}>
            Create trip
          </Button>
        </section>
      )}

      {step === 3 && created && (
        <section>
          <h1 className="font-display text-[28px] font-semibold">Invite your friends</h1>
          <p className="mt-1 text-ink-3">Share the link or code. Friends who join later are only charged from the day they join.</p>
          <div className="mt-6 rounded-[20px] border border-hairline bg-surface p-5 text-center">
            <p className="text-xs font-semibold tracking-[0.04em] text-ink-3 uppercase">Join code</p>
            <p className="mt-1 font-display text-[40px] font-bold tracking-[0.1em] text-ink">{created.code}</p>
            <div className="mx-auto mt-4 w-fit rounded-[12px] bg-white p-3">
              <QRCodeSVG value={link} size={160} />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                onClick={async () => {
                  await navigator.clipboard.writeText(link);
                  toast("Link copied");
                }}
              >
                <Copy size={18} /> Copy link
              </Button>
              <Button
                variant="secondary"
                onClick={async () => {
                  const text = `Join "${v.name || v.destination + " trip"}" on TripSplit with code ${created.code}`;
                  if (navigator.share) await navigator.share({ text, url: link }).catch(() => {});
                  else window.open(`https://wa.me/?text=${encodeURIComponent(`${text}: ${link}`)}`, "_blank");
                }}
              >
                <ShareNetwork size={18} /> Share
              </Button>
            </div>
          </div>
          <Link href={`/t/${created.id}/route`}>
            <Button full className="mt-4" variant="accent">
              Open trip &amp; add stops
            </Button>
          </Link>
        </section>
      )}
    </main>
  );
}
