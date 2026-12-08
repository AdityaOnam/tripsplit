"use client";
import { ArrowLeft, ArrowRight, CaretRight, CornersOut, DotsThreeOutline, FlagCheckered, HouseLine, Lock, Pause, Play, ShareNetwork } from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ModeIcon } from "@/components/icons";
import { MapSheet } from "@/components/map-sheet";
import { BalanceHero, ExpenseRow } from "@/components/money-bits";
import { CountUp } from "@/components/motion";
import { HereNow } from "@/components/live";
import { PlaceDot, PlaceImage, WeatherChip } from "@/components/travel";
import { useTripUI } from "@/components/trip-shell";
import { Avatar, AvatarStack, Button, Card, cx, SectionLabel } from "@/components/ui";
import { addDays, diffDays, fmtDateTime, fmtDay, fmtDuration, fmtRange, fmtStay, minutesBetween, nowLocalIn, todayIn } from "@/lib/dates";
import { useDerived } from "@/lib/derived";
import { formatMoney, formatShort } from "@/lib/money";
import { MODE_LABEL, type Stop } from "@/lib/types";
import { useLoadedTrip } from "@/lib/useTrip";

const RouteMap = dynamic(() => import("@/components/route-map"), { ssr: false, loading: () => <div className="h-full w-full animate-pulse bg-[#0d2230]" /> });

export default function Overview() {
  const { trip, members, stops, me } = useLoadedTrip();
  const { live, total } = useDerived();
  const { addExpense } = useTripUI();
  const base = trip.baseCurrency;
  const today = todayIn(trip.timezone);
  const now = nowLocalIn(trip.timezone);
  const days = diffDays(trip.startDate, trip.endDate) + 1;
  const dayN = diffDays(trip.startDate, today) + 1;
  const progress = Math.min(1, Math.max(0, dayN / days));
  const closed = trip.status === "closed";

  // Where are we? The last stop we've arrived at, and the next one coming up.
  const arrivedIdx = stops.reduce((acc, s, i) => ((s.arriveAt ?? (i === 0 ? trip.startDate : "9999")) <= now ? i : acc), 0);
  const here = stops[arrivedIdx];
  const next = stops[arrivedIdx + 1] ?? null;
  const [clock] = useState(() => Date.now());
  const online = members.filter((m) => m.lastSeen && clock - m.lastSeen < 120_000);
  const km = Math.round(stops.reduce((a, s) => a + (s.legKm ?? 0), 0));
  const status = closed ? "Trip closed" : dayN < 1 ? `Starts in ${1 - dayN} day${1 - dayN > 1 ? "s" : ""}` : dayN > days ? "Trip complete" : `Day ${dayN} of ${days}`;

  // Day carousel: where the group is each day, and what was spent.
  const dayList = useMemo(
    () =>
      Array.from({ length: Math.min(days, 60) }, (_, i) => {
        const date = addDays(trip.startDate, i);
        const at = stops.reduce<Stop | undefined>((acc, s, k) => ((s.arriveAt?.slice(0, 10) ?? (k === 0 ? trip.startDate : "9999")) <= date ? s : acc), stops[0]);
        const spent = live.filter((e) => e.date === date).reduce((a, e) => a + e.amount, 0);
        return { i, date, at, spent };
      }),
    [days, trip.startDate, stops, live],
  );

  // ---- Map ⇄ list sync ----
  const [focus, setFocus] = useState<string | null>(null);
  const [cover, setCover] = useState(0);
  const [collapse, setCollapse] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [playIdx, setPlayIdx] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const quietUntil = useRef(0);
  const userScrolled = useRef(false);

  const scrollToStop = useCallback((id: string) => {
    const row = scroller.current?.querySelector<HTMLElement>(`[data-stop="${id}"]`);
    if (!row || !scroller.current) return;
    quietUntil.current = performance.now() + 1000;
    scroller.current.scrollTo({ top: row.offsetTop - 64, behavior: "smooth" });
  }, []);

  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const onScroll = () => {
      userScrolled.current = true;
      if (root.scrollTop < 40 && performance.now() > quietUntil.current && !playing) setFocus(null);
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    const io = new IntersectionObserver(
      (entries) => {
        if (!userScrolled.current || playing || performance.now() < quietUntil.current) return;
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        const id = hit?.target.getAttribute("data-stop");
        if (id) setFocus(id);
      },
      { root, rootMargin: "-8% 0px -70% 0px" },
    );
    root.querySelectorAll("[data-stop]").forEach((el) => io.observe(el));
    return () => {
      root.removeEventListener("scroll", onScroll);
      io.disconnect();
    };
  }, [stops, playing]);

  // Replay: fly through the stops one by one.
  useEffect(() => {
    if (!playing) return;
    const located = stops.filter((s) => s.lat != null);
    if (located.length === 0) return setPlaying(false);
    let i = 0;
    const step = () => {
      if (i >= located.length) {
        setPlaying(false);
        setFocus(null);
        return;
      }
      setPlayIdx(i);
      setFocus(located[i].id);
      scrollToStop(located[i].id);
      i++;
    };
    step();
    const t = setInterval(step, 2400);
    return () => clearInterval(t);
  }, [playing, stops, scrollToStop]);

  async function shareInvite() {
    const url = `${location.origin}/join/${trip.joinCode}`;
    const text = `Join "${trip.name}" on TripSplit. Code ${trip.joinCode}`;
    if (navigator.share) await navigator.share({ title: trip.name, text, url }).catch(() => {});
    else {
      await navigator.clipboard.writeText(`${text}: ${url}`);
      toast("Invite link copied");
    }
  }

  const located = stops.filter((s) => s.lat != null);
  const activeId = focus ?? next?.id ?? here?.id;

  return (
    <MapSheet
      scrollerRef={scroller}
      onCover={setCover}
      collapseKey={collapse}
      map={
        <RouteMap
          stops={stops}
          padBottom={cover}
          focusId={focus}
          activeId={activeId}
          onStopClick={(id) => {
            setPlaying(false);
            setFocus(id);
            scrollToStop(id);
          }}
        />
      }
      overlay={
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[800] bg-gradient-to-b from-[#001b29]/70 via-[#001b29]/25 to-transparent px-3 pb-14 pt-3 lg:px-5 lg:pt-5">
          <div className="flex items-center gap-2">
            <Link href="/" aria-label="All trips" className="press pointer-events-auto grid size-11 place-items-center rounded-full bg-white text-[#00293d] shadow-lg lg:hidden">
              <ArrowLeft size={20} weight="bold" />
            </Link>
            <div className="min-w-0 flex-1 text-center lg:text-left">
              <p className="truncate text-xs font-semibold text-white/80">
                {trip.origin} → {trip.destination}
              </p>
              <p className="truncate font-display text-[19px] text-white drop-shadow lg:text-2xl">{trip.name}</p>
            </div>
            <Link href={`/t/${trip.id}/settings`} aria-label="Trip menu" className="press pointer-events-auto grid size-11 place-items-center rounded-full bg-white text-[#00293d] shadow-lg">
              <DotsThreeOutline size={20} weight="fill" />
            </Link>
          </div>
          {!playing && (
            <div className="pointer-events-auto mt-3 flex justify-center lg:justify-start">
              <HereNow size={24} />
            </div>
          )}
          {playing && (
            <div className="mx-auto mt-3 max-w-xs rounded-full bg-white/95 px-4 py-2 text-center text-sm font-bold text-[#00293d] shadow-lg">
              Replaying · {playIdx + 1}/{located.length} · {located[playIdx]?.name}
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#00293d]/10">
                <div className="h-full rounded-full bg-[#f11f4c] transition-[width] duration-700" style={{ width: `${((playIdx + 1) / Math.max(1, located.length)) * 100}%` }} />
              </div>
            </div>
          )}
        </div>
      }
      floating={
        <>
          {focus && !playing && (
            <button onClick={() => setFocus(null)} aria-label="Show whole route" className="press grid size-11 place-items-center rounded-full bg-white text-[#00293d] shadow-lg">
              <CornersOut size={20} weight="bold" />
            </button>
          )}
          {located.length > 1 && (
            <button
              onClick={() => {
                setPlaying((p) => !p);
                setCollapse((c) => c + 1);
              }}
              data-tour="replay"
              className="press inline-flex h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-[#00293d] shadow-lg"
            >
              {playing ? <Pause size={18} weight="fill" /> : <Play size={18} weight="fill" className="text-[#f11f4c]" />}
              {playing ? "Pause" : "Replay trip"}
            </button>
          )}
        </>
      }
    >
      {/* ---------- Header ---------- */}
      <div className="flex items-start gap-3 pt-1">
        <div className="min-w-0 flex-1">
          <p className="eyebrow flex items-center gap-2">
            {status}
            {online.length > 0 && (
              <span className="inline-flex items-center gap-1.5 font-sans text-[11px] font-bold tracking-normal text-owed normal-case">
                <span className="live-dot" /> {online.length === 1 && online[0].id === me?.id ? "you're live" : `${online.length} live`}
              </span>
            )}
          </p>
          <h1 className="mt-1.5 font-display text-[28px] leading-[1.1] text-ink">{trip.name}</h1>
          <p className="mt-1 text-sm font-medium text-ink-3">
            {fmtRange(trip.startDate, trip.endDate)} · {members.length} travellers
          </p>
        </div>
        <button onClick={shareInvite} className="press mt-1 flex flex-col items-center gap-1" aria-label="Invite friends">
          <AvatarStack people={members.filter((m) => m.status === "active")} max={3} size={30} />
          <span className="text-xs font-bold text-sky">Invite</span>
        </button>
      </div>

      {/* Day progress with the traveller knob */}
      {!closed && dayN >= 1 && dayN <= days && (
        <div className="mt-4">
          <div className="relative h-2 rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-accent transition-[width] duration-1000" style={{ width: `${progress * 100}%` }} />
            <span
              className="absolute top-1/2 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-surface bg-accent text-white shadow-md"
              style={{ left: `${progress * 100}%` }}
            >
              <ModeIcon mode={next?.arrivalMode ?? "car"} size={14} />
            </span>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="mt-5 grid grid-cols-4 divide-x divide-hairline rounded-[20px] bg-surface-2 py-3">
        {(
          [
            [days, days === 1 ? "day" : "days", (n: number) => String(n)],
            [km, "km", (n: number) => (n ? n.toLocaleString("en-IN") : "–")],
            [stops.length, "stops", (n: number) => String(n)],
            [total, "spent", (n: number) => formatShort(n, base)],
          ] as const
        ).map(([v, l, f]) => (
          <div key={l} className="text-center">
            <p className="tnum font-display text-[20px] leading-6 text-ink">
              <CountUp value={v} format={f} />
            </p>
            <p className="text-[11px] font-bold text-ink-3 uppercase">{l}</p>
          </div>
        ))}
      </div>

      {closed && (
        <Link href={`/t/${trip.id}/insights`} className="press mt-4 flex items-center gap-3 rounded-[20px] bg-ink p-4 text-bg">
          <Lock size={22} />
          <span className="flex-1">
            <b>Trip closed.</b> See the final analysis and settlement.
          </span>
          <ArrowRight size={20} />
        </Link>
      )}

      {/* Day carousel */}
      <SectionLabel>Day by day</SectionLabel>
      <div className="scrollbar-none -mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 sm:-mx-5 sm:px-5 lg:-mx-6 lg:px-6">
        {dayList.map((d) => {
          const isToday = d.date === today;
          const on = d.at && focus === d.at.id;
          return (
            <button
              key={d.date}
              onClick={() => {
                if (!d.at) return;
                setPlaying(false);
                setFocus(d.at.id);
                setCollapse((c) => c + 1);
              }}
              className={cx(
                "press relative w-[112px] shrink-0 snap-start overflow-hidden rounded-[18px] text-left",
                isToday && "ring-2 ring-accent ring-offset-2 ring-offset-surface",
              )}
            >
              <PlaceImage name={d.at?.name ?? trip.destination} size="thumb" className="h-[132px]">
                <div className={cx("flex h-full flex-col justify-between p-2.5", on && "bg-[#00293d]/40")}>
                  <span className="eyebrow !text-[13px] !text-white">Day {d.i + 1}</span>
                  <div>
                    <p className="truncate text-[15px] font-extrabold leading-tight text-white">{d.at?.name ?? "—"}</p>
                    <p className="text-[11px] font-semibold text-white/80">{fmtDay(d.date).replace(/,.*$/, "")}</p>
                    <p className="tnum mt-1 text-xs font-bold text-white">{d.spent ? formatMoney(d.spent, base) : "No spends"}</p>
                  </div>
                </div>
              </PlaceImage>
            </button>
          );
        })}
      </div>

      {next && !closed && (
        <div className="mt-5">
          <NextLeg from={here} to={next} />
        </div>
      )}

      <div className="mt-5">
        <BalanceHero />
      </div>

      {/* ---------- Itinerary ---------- */}
      <SectionLabel right={<Link href={`/t/${trip.id}/route`} className="text-sm font-bold text-sky">Edit route</Link>}>Itinerary</SectionLabel>
      <ol className="relative">
        <li className="flex items-center gap-3 pb-1">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-ink text-bg">
            <HouseLine size={24} weight="fill" />
          </span>
          <span>
            <span className="block font-extrabold text-ink">Trip starts</span>
            <span className="block text-xs font-bold tracking-wide text-ink-3 uppercase">{fmtDay(trip.startDate)}</span>
          </span>
        </li>
        {stops.map((s, i) => {
          const on = activeId === s.id;
          const mins = i > 0 ? (minutesBetween(stops[i - 1].departAt, s.arriveAt) ?? s.legMinutes) : null;
          return (
            <li key={s.id} data-stop={s.id}>
              {i > 0 && (
                <Link href={`/t/${trip.id}/route`} className="group flex items-center gap-3 py-1">
                  <span className="flex w-14 justify-center">
                    <span className="flex h-12 flex-col items-center justify-center">
                      <span className="h-3 border-l-2 border-dotted border-ink-4" />
                      <span className="grid size-7 place-items-center rounded-full bg-sky-soft text-sky">
                        <ModeIcon mode={s.arrivalMode ?? "car"} size={14} />
                      </span>
                      <span className="h-3 border-l-2 border-dotted border-ink-4" />
                    </span>
                  </span>
                  <span className="text-[13px] font-bold text-ink-3 group-hover:text-ink">
                    {MODE_LABEL[s.arrivalMode ?? "car"]}
                    {mins ? ` · ${fmtDuration(mins)}` : ""}
                    {s.legKm ? ` · ${Math.round(s.legKm)} km` : ""}
                  </span>
                </Link>
              )}
              {i === 0 && <div className="ml-7 h-3 border-l-2 border-dotted border-ink-4" />}
              <button
                onClick={() => {
                  setPlaying(false);
                  setFocus(s.id);
                  setCollapse((c) => c + 1);
                }}
                className={cx("press -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-[18px] p-2 text-left transition-colors", on ? "bg-sky-soft" : "hover:bg-surface-2")}
              >
                <span className="relative">
                  <span className="block overflow-hidden rounded-[16px]">
                    <PlaceDot name={s.name} size={56} square />
                  </span>
                  <span className="absolute -bottom-1 -left-1 grid size-6 place-items-center rounded-full border-2 border-surface bg-ink text-[11px] font-extrabold text-bg">{i + 1}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-[17px] font-extrabold text-ink">
                    <span className="truncate">{s.name}</span>
                    <CaretRight size={14} weight="bold" className="shrink-0 text-ink-4" />
                  </span>
                  <span className="block truncate text-[13px] font-semibold text-ink-3">
                    {s.arriveAt ? fmtDay(s.arriveAt) : s.departAt ? `Leaves ${fmtDay(s.departAt)}` : "Add dates"}
                    {fmtStay(s.arriveAt, s.departAt) ? ` · ${fmtStay(s.arriveAt, s.departAt)}` : ""}
                  </span>
                </span>
                <WeatherChip lat={s.lat} lng={s.lng} />
              </button>
            </li>
          );
        })}
        <li className="flex items-center gap-3 pt-1">
          <span className="flex w-14 flex-col items-center">
            <span className="h-3 border-l-2 border-dotted border-ink-4" />
            <span className="grid size-14 place-items-center rounded-full bg-accent text-white">
              <FlagCheckered size={24} weight="fill" />
            </span>
          </span>
          <span className="pt-3">
            <span className="block font-extrabold text-ink">Trip ends</span>
            <span className="block text-xs font-bold tracking-wide text-ink-3 uppercase">{fmtDay(trip.endDate)}</span>
          </span>
        </li>
      </ol>

      {/* ---------- Money ---------- */}
      <SectionLabel right={live.length > 0 && <Link href={`/t/${trip.id}/expenses`} className="text-sm font-bold text-sky">See all</Link>}>Recent expenses</SectionLabel>
      {live.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="font-bold text-ink">No expenses yet. The first chai counts too.</p>
          <p className="mt-1 text-sm text-ink-3">Add bookings like hotels and tickets up front, then add as you go.</p>
          {!closed && (
            <div className="mt-4 flex justify-center gap-2">
              <Button onClick={() => addExpense()}>Add expense</Button>
              <Button variant="secondary" onClick={() => addExpense({ preset: { isFixed: true, category: "stay", date: trip.startDate } })}>
                Add a booking
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <Card className="divide-y divide-hairline overflow-hidden">
          {live.slice(0, 4).map((e) => (
            <ExpenseRow key={e.id} e={e} />
          ))}
        </Card>
      )}

      {/* ---------- People ---------- */}
      <SectionLabel right={<Link href={`/t/${trip.id}/members`} className="text-sm font-bold text-sky">Manage</Link>}>Travel companions</SectionLabel>
      <Card className="p-4">
        <ul className="space-y-3">
          {members.map((m) => {
            const on = m.lastSeen && clock - m.lastSeen < 120_000;
            const joinedLate = m.intervals?.[0]?.from > trip.startDate;
            const left = m.status === "left";
            return (
              <li key={m.id} className="flex items-center gap-3">
                <span className="relative">
                  <Avatar name={m.name} color={m.color} size={40} faded={left} />
                  {on && <span className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-surface bg-owed" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold text-ink">
                    {m.name}
                    {m.id === me?.id && <span className="font-semibold text-ink-3"> (you)</span>}
                  </span>
                  <span className="block text-xs font-semibold text-ink-3">
                    {left ? `Left after ${fmtDay(m.intervals[m.intervals.length - 1].to!)}` : joinedLate ? `Joined ${fmtDay(m.intervals[0].from)}` : m.role === "admin" ? "Admin · whole trip" : "Whole trip"}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 flex items-center gap-3 rounded-[16px] bg-surface-2 p-3">
          <div className="flex-1">
            <p className="text-[11px] font-bold text-ink-3 uppercase">Join code</p>
            <p className="font-display text-xl tracking-[0.12em] text-ink">{trip.joinCode}</p>
          </div>
          <Button size="sm" onClick={shareInvite}>
            <ShareNetwork size={16} weight="bold" /> Invite
          </Button>
        </div>
      </Card>
    </MapSheet>
  );
}

/** Up-next card: destination photo, then a boarding-pass row for the leg. */
function NextLeg({ from, to }: { from: Stop; to: Stop }) {
  const mode = to.arrivalMode ?? "car";
  const mins = minutesBetween(from.departAt, to.arriveAt) ?? to.legMinutes;
  return (
    <div className="overflow-hidden rounded-[24px] bg-surface shadow-[var(--shadow-float)]">
      <PlaceImage name={to.name} className="h-32">
        <div className="flex h-full items-end justify-between p-4">
          <div>
            <p className="eyebrow !text-white">Up next</p>
            <p className="mt-1 font-display text-[26px] leading-none text-white">{to.name}</p>
          </div>
          <WeatherChip lat={to.lat} lng={to.lng} dark />
        </div>
      </PlaceImage>
      <div className="flex items-center gap-3 px-4 py-3.5">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-extrabold text-ink">{from.name}</p>
          <p className="tnum text-xs font-semibold text-ink-3">{from.departAt ? fmtDateTime(from.departAt) : "Depart"}</p>
        </div>
        <div className="flex flex-1 items-center gap-1.5 text-ink-3">
          <span className="h-px flex-1 border-t-2 border-dotted border-ink-4" />
          <span className="flex flex-col items-center">
            <span className="grid size-9 place-items-center rounded-full bg-sky-soft text-sky">
              <ModeIcon mode={mode} size={18} />
            </span>
            <span className="mt-0.5 text-[11px] font-bold">{mins ? fmtDuration(mins) : MODE_LABEL[mode]}</span>
          </span>
          <span className="h-px flex-1 border-t-2 border-dotted border-ink-4" />
        </div>
        <div className="min-w-0 text-right">
          <p className="truncate text-[15px] font-extrabold text-ink">{to.name}</p>
          <p className="tnum text-xs font-semibold text-ink-3">{to.arriveAt ? fmtDateTime(to.arriveAt) : "Arrive"}</p>
        </div>
      </div>
    </div>
  );
}
