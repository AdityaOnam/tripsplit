"use client";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowLeft, CaretRight, Clock, CornersOut, DotsSixVertical, Minus, Plus, Sparkle, Trash, Warning } from "@phosphor-icons/react";
import Link from "next/link";
import { MapSheet } from "@/components/map-sheet";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ModeIcon } from "@/components/icons";
import { useAuth } from "@/components/providers";
import { PlaceInput } from "@/components/place-input";
import { Button, cx, Input, Sheet, Textarea } from "@/components/ui";
import { addStop, ConflictError, keyBetween, moveStop, patchStopSilently, setLegMode, setStopDeleted, updateStop } from "@/lib/db";
import { addDays, diffDays, fmtDateTime, fmtDay, fmtDuration, fmtStay, minutesBetween } from "@/lib/dates";
import { geocode, legEstimate } from "@/lib/geo";
import { MODE_LABEL, MODES, type Mode, type Stop } from "@/lib/types";
import { useLoadedTrip } from "@/lib/useTrip";
import { StopSuggestions } from "@/components/stop-suggestions";
import { PlaceDot, PlaceImage, PhotoCredit, WeatherChip } from "@/components/travel";

const RouteMap = dynamic(() => import("@/components/route-map"), { ssr: false, loading: () => <div className="h-full w-full animate-pulse bg-[#0d2230]" /> });

/** Fill in coordinates and leg distances in the background. Failures are silent: the route still works. */
function useEnrichRoute(tripId: string, stops: Stop[]) {
  const busy = useRef(false);
  useEffect(() => {
    if (busy.current) return;
    const missingGeo = stops.find((s) => s.lat == null && s.name && !s.geoFailed);
    const legIdx = stops.findIndex((s, i) => i > 0 && s.legKm == null && s.lat != null && stops[i - 1].lat != null && s.arrivalMode);
    if (!missingGeo && legIdx < 0) return;
    busy.current = true;
    (async () => {
      try {
        if (missingGeo) {
          const g = await geocode(missingGeo.name);
          await patchStopSilently(tripId, missingGeo.id, g ? { lat: g.lat, lng: g.lng, geoFailed: false } : { geoFailed: true });
          if (!g) return; // give up quietly on unknown places
          await new Promise((r) => setTimeout(r, 1100)); // Nominatim fair use: 1 req/s
        } else if (legIdx > 0) {
          const a = stops[legIdx - 1];
          const b = stops[legIdx];
          const est = await legEstimate({ lat: a.lat!, lng: a.lng! }, { lat: b.lat!, lng: b.lng! }, b.arrivalMode!);
          await patchStopSilently(tripId, b.id, { legKm: est.km, legMinutes: est.minutes });
        }
      } catch {
        /* offline or rate-limited: try again on the next change */
      } finally {
        busy.current = false;
      }
    })();
  }, [tripId, stops]);
}

export default function RoutePage() {
  const { trip, stops, me } = useLoadedTrip();
  const { user } = useAuth();
  const actor = { uid: user?.uid ?? "", name: me?.name ?? "Someone" };
  const [editing, setEditing] = useState<Stop | null>(null);
  const [inserting, setInserting] = useState<{ prev: Stop | null; next: Stop | null } | null>(null);
  const [modeFor, setModeFor] = useState<Stop | null>(null);
  const [order, setOrder] = useState(stops.map((s) => s.id));
  const closed = trip.status === "closed";

  useEffect(() => setOrder(stops.map((s) => s.id)), [stops]);
  useEnrichRoute(trip.id, stops);

  const byId = new Map(stops.map((s) => [s.id, s]));
  const ordered = order.map((id) => byId.get(id)).filter(Boolean) as Stop[];
  const middle = ordered.filter((s) => s.kind === "stop");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function onDragEnd(ev: DragEndEvent) {
    const { active, over } = ev;
    if (!over || active.id === over.id) return;
    const ids = middle.map((s) => s.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    const next = arrayMove(ids, from, to);
    const origin = ordered[0];
    const dest = ordered[ordered.length - 1];
    setOrder([origin.id, ...next, dest.id]);
    const moved = byId.get(String(active.id))!;
    const pos = next.indexOf(moved.id);
    const prevKey = pos === 0 ? origin.orderKey : byId.get(next[pos - 1])!.orderKey;
    const nextKey = pos === next.length - 1 ? dest.orderKey : byId.get(next[pos + 1])!.orderKey;
    const oldKey = moved.orderKey;
    // Stops that now follow a different stop: the one after the old slot and the one after the new slot.
    const oldNext = ordered[ordered.findIndex((s) => s.id === moved.id) + 1]?.id;
    const newNext = pos === next.length - 1 ? dest.id : next[pos + 1];
    const stale = [oldNext, newNext];
    navigator.vibrate?.(10);
    try {
      await moveStop(trip.id, moved, keyBetween(prevKey, nextKey), actor, stale);
      toast(`Moved ${moved.name}`, { action: { label: "Undo", onClick: () => moveStop(trip.id, moved, oldKey, actor, stale) } });
    } catch {
      toast.error("Couldn't move the stop. Try again.");
      setOrder(stops.map((s) => s.id));
    }
  }

  const totalKm = Math.round(ordered.reduce((a, s) => a + (s.legKm ?? 0), 0));
  const [focus, setFocus] = useState<string | null>(null);
  const [cover, setCover] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  async function setNights(s: Stop, n: number) {
    if (!s.arriveAt) return void toast("Add an arrival date first", { action: { label: "Edit", onClick: () => setEditing(s) } });
    const t = s.departAt?.slice(11) || "10:00";
    const departAt = `${addDays(s.arriveAt.slice(0, 10), Math.max(0, n))}T${t}`;
    try {
      await updateStop(trip.id, s.id, s.version, { departAt }, actor, `set ${s.name} to ${n} night${n === 1 ? "" : "s"}`);
      navigator.vibrate?.(8);
    } catch {
      toast.error("Couldn't update. Try again.");
    }
  }

  return (
    <MapSheet
      scrollerRef={scroller}
      onCover={setCover}
      map={
        <RouteMap
          stops={ordered}
          padBottom={cover}
          focusId={focus}
          activeId={focus}
          onStopClick={(id) => {
            setFocus(id);
            scroller.current?.querySelector<HTMLElement>(`[data-stop="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
          }}
        />
      }
      overlay={
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[800] bg-gradient-to-b from-[#001b29]/70 to-transparent px-3 pb-12 pt-3 lg:px-5 lg:pt-5">
          <div className="flex items-center gap-2">
            <Link href={`/t/${trip.id}`} aria-label="Back to trip" className="press pointer-events-auto grid size-11 place-items-center rounded-full bg-white text-[#00293d] shadow-lg lg:hidden">
              <ArrowLeft size={20} weight="bold" />
            </Link>
            <div className="min-w-0 flex-1 text-center lg:text-left">
              <p className="truncate text-xs font-semibold text-white/80">Plan your route</p>
              <p className="truncate font-display text-[19px] text-white drop-shadow lg:text-2xl">{trip.name}</p>
            </div>
            <span className="size-11 lg:hidden" />
          </div>
        </div>
      }
      floating={
        focus ? (
          <button onClick={() => setFocus(null)} aria-label="Show whole route" className="press grid size-11 place-items-center rounded-full bg-white text-[#00293d] shadow-lg">
            <CornersOut size={20} weight="bold" />
          </button>
        ) : undefined
      }
    >
      <div className="pt-1">
        <p className="eyebrow">Plan</p>
        <h1 className="mt-1.5 font-display text-[28px] leading-tight text-ink">Your route</h1>
        <p className="mt-1 text-sm font-semibold text-ink-3">
          {ordered.length} stops · {ordered.length - 1} legs{totalKm ? ` · ~${totalKm.toLocaleString("en-IN")} km` : ""}
        </p>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd}>
        <SortableContext items={middle.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <ol className="relative mt-5">
            {ordered.map((s, i) => (
              <li key={s.id} data-stop={s.id}>
                {i > 0 && (
                  <Leg
                    prev={ordered[i - 1]}
                    stop={s}
                    onMode={() => !closed && setModeFor(s)}
                    onInsert={() => !closed && setInserting({ prev: ordered[i - 1], next: s })}
                    closed={closed}
                  />
                )}
                <StopNode
                  stop={s}
                  index={i}
                  prev={ordered[i - 1]}
                  active={focus === s.id}
                  onFocus={() => setFocus(s.id)}
                  onOpen={() => setEditing(s)}
                  onNights={closed ? undefined : (n) => setNights(s, n)}
                  sortable={s.kind === "stop" && !closed}
                />
              </li>
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      {middle.length === 0 && (
        <p className="mt-4 rounded-[18px] bg-surface-2 p-4 text-sm text-ink-3">
          {trip.origin} → {trip.destination}, nothing in between yet. Tap <b>+</b> on the leg to add the places you&apos;ll stop at.
        </p>
      )}
      <p className="mt-6 text-xs text-ink-4">Imagery © Esri. Distances from OSRM, or estimated by mode when routing is unavailable. Photos from Wikipedia.</p>

      {editing && <StopSheet stop={editing} index={ordered.findIndex((s) => s.id === editing.id)} onClose={() => setEditing(null)} />}
      {inserting && <InsertSheet prev={inserting.prev} next={inserting.next} onClose={() => setInserting(null)} />}
      <Sheet open={Boolean(modeFor)} onOpenChange={(o) => !o && setModeFor(null)} title="How are you travelling?" description={modeFor ? `${ordered[ordered.findIndex((s) => s.id === modeFor.id) - 1]?.name} → ${modeFor.name}` : ""}>
        <div className="grid grid-cols-4 gap-2 pb-2">
          {MODES.map((m) => (
            <button
              key={m}
              onClick={async () => {
                const s = modeFor!;
                const prev = ordered[ordered.findIndex((x) => x.id === s.id) - 1];
                setModeFor(null);
                await setLegMode(trip.id, s, m, prev?.name ?? "", actor);
                toast(`${prev?.name} → ${s.name} is now by ${MODE_LABEL[m].toLowerCase()}`);
              }}
              className={cx("press flex flex-col items-center gap-1.5 rounded-[18px] py-4 text-sm font-bold", modeFor?.arrivalMode === m ? "bg-ink text-bg" : "bg-surface-2 text-ink-2")}
            >
              <ModeIcon mode={m} size={26} />
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
      </Sheet>
    </MapSheet>
  );
}

function Leg({ prev, stop, onMode, onInsert, closed }: { prev: Stop; stop: Stop; onMode: () => void; onInsert: () => void; closed: boolean }) {
  const mode = stop.arrivalMode ?? "car";
  const gap = minutesBetween(prev.departAt, stop.arriveAt);
  // The scheduled depart→arrive gap is the travel time only when it's plausible; a new trip's default
  // times span the whole trip (Tue 08:00 → Sat 18:00), which would read as "4d 10h" on the train.
  const plausible = gap != null && gap > 0 && (stop.legMinutes == null ? gap <= 36 * 60 : gap <= stop.legMinutes * 2 + 180);
  const timed = plausible ? gap : null;
  const dur = timed ?? stop.legMinutes;
  return (
    <div className="relative flex min-h-[60px] items-center gap-2 pl-[64px]">
      <span className="absolute bottom-0 left-[37px] top-0 border-l-2 border-dotted border-ink-4" aria-hidden />
      <button
        onClick={onMode}
        disabled={closed}
        className="press inline-flex h-9 items-center gap-2 rounded-full bg-sky-soft px-3.5 text-sm font-bold text-sky"
        aria-label={`Travel mode ${MODE_LABEL[mode]}, change`}
      >
        <ModeIcon mode={mode} size={17} />
        {MODE_LABEL[mode]}
        {dur ? (
          <span className="font-semibold opacity-80">
            · {fmtDuration(dur)}
            {timed == null || timed <= 0 ? " est." : ""}
          </span>
        ) : null}
        {stop.legKm ? <span className="font-semibold opacity-80">· {Math.round(stop.legKm)} km</span> : null}
      </button>
      {!closed && (
        <button onClick={onInsert} className="press ml-auto grid size-9 place-items-center rounded-full bg-surface-2 text-ink hover:bg-surface-3" aria-label={`Add stop between ${prev.name} and ${stop.name}`}>
          <Plus size={16} weight="bold" />
        </button>
      )}
    </div>
  );
}

function nightsOf(s: Stop) {
  if (!s.arriveAt || !s.departAt) return null;
  return Math.max(0, diffDays(s.arriveAt.slice(0, 10), s.departAt.slice(0, 10)));
}

function StopNode({
  stop,
  index,
  prev,
  active,
  onFocus,
  onOpen,
  onNights,
  sortable,
}: {
  stop: Stop;
  index: number;
  prev?: Stop;
  active: boolean;
  onFocus: () => void;
  onOpen: () => void;
  onNights?: (n: number) => void;
  sortable: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: stop.id, disabled: !sortable });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const overlap = prev?.departAt && stop.arriveAt && stop.arriveAt < prev.departAt;
  const nights = nightsOf(stop);
  const showStepper = stop.kind === "stop" && onNights;
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cx(
        "relative flex items-center gap-3 rounded-[20px] p-2 transition-colors",
        active ? "bg-sky-soft" : "bg-surface",
        isDragging && "z-10 scale-[1.02] shadow-[var(--shadow-float)]",
      )}
    >
      <button onClick={onFocus} className="relative shrink-0" aria-label={`Show ${stop.name} on the map`}>
        <PlaceDot name={stop.name} size={56} square />
        <span className={cx("absolute -bottom-1 -left-1 grid size-6 place-items-center rounded-full border-2 border-surface text-[11px] font-extrabold text-white", stop.kind === "stop" ? "bg-ink" : "bg-accent")}>
          {index + 1}
        </span>
      </button>
      <button onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className="flex items-center gap-1 text-[17px] font-extrabold text-ink">
          <span className="truncate">{stop.name}</span>
          <CaretRight size={14} weight="bold" className="shrink-0 text-ink-4" />
        </span>
        <span className="block truncate text-[13px] font-semibold text-ink-3">
          {stop.kind === "origin" ? "Start · " : stop.kind === "destination" ? "End · " : ""}
          {stop.arriveAt ? fmtDay(stop.arriveAt) : stop.departAt ? `Leaves ${fmtDateTime(stop.departAt)}` : "Add dates"}
          {!showStepper && fmtStay(stop.arriveAt, stop.departAt) ? ` · ${fmtStay(stop.arriveAt, stop.departAt)}` : ""}
        </span>
        {(overlap || stop.ai) && (
          <span className="mt-1 flex flex-wrap gap-1.5">
            {overlap && (
              <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-bold text-warning">
                <Warning size={12} /> Overlaps {prev!.name}
              </span>
            )}
            {stop.ai && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent">
                <Sparkle size={12} weight="fill" /> Tips
              </span>
            )}
          </span>
        )}
      </button>
      {showStepper && (
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-surface-2 p-1">
          <button onClick={() => onNights!((nights ?? 1) - 1)} disabled={!nights} className="press grid size-7 place-items-center rounded-full bg-surface text-ink shadow-sm disabled:opacity-40" aria-label="One night less">
            <Minus size={12} weight="bold" />
          </button>
          <span className="tnum w-9 text-center text-xs leading-tight font-extrabold text-ink">
            {nights ?? "–"}
            <span className="block text-[10px] font-bold text-ink-3">{nights === 1 ? "night" : "nights"}</span>
          </span>
          <button onClick={() => onNights!((nights ?? 0) + 1)} className="press grid size-7 place-items-center rounded-full bg-surface text-ink shadow-sm" aria-label="One more night">
            <Plus size={12} weight="bold" />
          </button>
        </span>
      )}
      {sortable && (
        <button {...attributes} {...listeners} aria-label={`Reorder ${stop.name}`} className="grid h-11 w-6 shrink-0 cursor-grab touch-none place-items-center text-ink-4 hover:text-ink active:cursor-grabbing">
          <DotsSixVertical size={20} weight="bold" />
        </button>
      )}
    </div>
  );
}

type Geo = { name: string; lat: number; lng: number } | null;

function StopFields({ v, set, onPick }: { v: { name: string; arriveAt: string; departAt: string; notes: string }; set: (k: string, val: string) => void; onPick: (g: Geo) => void }) {
  return (
    <div className="space-y-4">
      <PlaceInput
        label="Place"
        value={v.name}
        onChange={(name) => {
          set("name", name);
          onPick(null);
        }}
        onPick={(h) => onPick({ name: h.name, lat: h.lat, lng: h.lng })}
        placeholder="e.g. Ajmer"
        autoFocus
      />
      <div className="grid grid-cols-2 gap-3">
        <Input label="Arrive" type="datetime-local" value={v.arriveAt} onChange={(e) => set("arriveAt", e.target.value)} />
        <Input label="Depart" type="datetime-local" value={v.departAt} onChange={(e) => set("departAt", e.target.value)} />
      </div>
      {v.arriveAt && v.departAt && (
        <p className="-mt-2 flex items-center gap-1.5 text-sm text-ink-3">
          <Clock size={14} /> {v.departAt < v.arriveAt ? "Departure is before arrival" : `Staying ${fmtStay(v.arriveAt, v.departAt) || fmtDuration(minutesBetween(v.arriveAt, v.departAt))}`}
        </p>
      )}
      <Textarea label="Notes" value={v.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Hotel name, things to do, booking refs…" />
    </div>
  );
}

function InsertSheet({ prev, next, onClose }: { prev: Stop | null; next: Stop | null; onClose: () => void }) {
  const { trip, me } = useLoadedTrip();
  const { user } = useAuth();
  const [v, setV] = useState({ name: "", arriveAt: "", departAt: "", notes: "" });
  const [mode, setMode] = useState<Mode>(next?.arrivalMode ?? "car");
  const [geo, setGeo] = useState<Geo>(null);
  const [saving, setSaving] = useState(false);
  async function save() {
    if (!v.name.trim()) return toast.error("Name the place first");
    setSaving(true);
    try {
      await addStop(
        trip.id,
        { name: v.name.trim(), arrivalMode: mode, arriveAt: v.arriveAt || null, departAt: v.departAt || null, notes: v.notes, ...(geo?.name === v.name.trim() ? { lat: geo.lat, lng: geo.lng } : {}) },
        prev?.orderKey ?? null,
        next?.orderKey ?? null,
        { uid: user!.uid, name: me?.name ?? "Someone" },
        prev && next ? `between ${prev.name} and ${next.name}` : undefined,
        next?.id,
      );
      toast(`Added ${v.name.trim()}. Check the travel mode for the next leg too.`);
      onClose();
    } catch {
      toast.error("Couldn't add the stop. Try again.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title="Add a stop" description={prev && next ? `Between ${prev.name} and ${next.name}` : undefined} footer={<Button full loading={saving} onClick={save}>Add stop</Button>}>
      <StopFields v={v} set={(k, val) => setV((s) => ({ ...s, [k]: val }))} onPick={setGeo} />
      <p className="mb-2 mt-4 text-sm font-semibold text-ink">Getting here from {prev?.name}</p>
      <div className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5">
        {MODES.map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)} className={cx("press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold", mode === m ? "border-ink bg-ink text-bg" : "border-hairline text-ink-2")}>
            <ModeIcon mode={m} size={16} /> {MODE_LABEL[m]}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function StopSheet({ stop, index, onClose }: { stop: Stop; index: number; onClose: () => void }) {
  const { trip, me, stops } = useLoadedTrip();
  // The leg into the following stop starts here, so it goes stale when this stop is renamed or removed.
  const nextId = stops[stops.findIndex((s) => s.id === stop.id) + 1]?.id ?? null;
  const { user } = useAuth();
  const actor = { uid: user!.uid, name: me?.name ?? "Someone" };
  const [v, setV] = useState({ name: stop.name, arriveAt: stop.arriveAt ?? "", departAt: stop.departAt ?? "", notes: stop.notes ?? "" });
  const [saving, setSaving] = useState(false);
  const [geo, setGeo] = useState<Geo>(null);
  const [base, setBase] = useState(stop.version);
  // The header previews the edited place: a picked suggestion at once, a typed name after a pause.
  const typed = v.name.trim();
  const [settled, setSettled] = useState(stop.name);
  useEffect(() => {
    const t = setTimeout(() => setSettled(typed || stop.name), 700);
    return () => clearTimeout(t);
  }, [typed, stop.name]);
  const preview = geo?.name === typed ? typed : settled;
  const previewAt = preview === stop.name ? { lat: stop.lat, lng: stop.lng } : geo?.name === preview ? { lat: geo.lat, lng: geo.lng } : { lat: null, lng: null };
  async function save(force = false) {
    if (!v.name.trim()) return toast.error("Name can't be empty");
    setSaving(true);
    const patch: Partial<Stop> = { name: v.name.trim(), arriveAt: v.arriveAt || null, departAt: v.departAt || null, notes: v.notes };
    const renamed = v.name.trim() !== stop.name;
    // A picked suggestion carries exact coordinates; a typed name is geocoded by the route page.
    const at = geo?.name === v.name.trim() ? { lat: geo.lat, lng: geo.lng } : { lat: null, lng: null };
    if (renamed) Object.assign(patch, { ...at, legKm: null, legMinutes: null, ai: null, geoFailed: false });
    try {
      await updateStop(trip.id, stop.id, base, patch, actor, `edited stop ${v.name.trim()}`, force);
      if (renamed && nextId) await patchStopSilently(trip.id, nextId, { legKm: null, legMinutes: null });
      onClose();
    } catch (e) {
      if (e instanceof ConflictError && e.reason === "stale") {
        const r = e.remote as Stop;
        toast("Someone else just edited this stop", {
          description: `Theirs: ${r.name}${r.notes ? ` · “${r.notes.slice(0, 40)}”` : ""}`,
          action: { label: "Overwrite", onClick: () => { setBase(r.version); save(true); } },
          cancel: { label: "Keep theirs", onClick: onClose },
          duration: 12000,
        });
      } else if (e instanceof ConflictError) {
        toast.error("This stop was removed by someone else.");
        onClose();
      } else toast.error("Couldn't save. Check your connection.");
    } finally {
      setSaving(false);
    }
  }
  async function remove() {
    await setStopDeleted(trip.id, stop, true, actor, nextId);
    onClose();
    toast(`Removed ${stop.name}`, { action: { label: "Undo", onClick: () => setStopDeleted(trip.id, stop, false, actor, nextId) } });
  }
  const closed = trip.status === "closed";
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={stop.kind === "origin" ? "Start" : stop.kind === "destination" ? "Destination" : `Stop ${index}`}
      footer={
        <div className="flex gap-2">
          {stop.kind === "stop" && !closed && (
            <Button variant="danger" onClick={remove} aria-label="Remove stop" className="px-4">
              <Trash size={18} />
            </Button>
          )}
          <Button full loading={saving} onClick={() => save()} disabled={closed}>
            Save
          </Button>
        </div>
      }
    >
      <PlaceImage name={preview} className="-mx-5 -mt-2 mb-4 h-44 sm:mx-0 sm:rounded-[18px]">
        <div className="flex h-full items-end justify-between p-4">
          <div>
            <p className="font-display text-2xl font-bold text-white">{preview}</p>
            <PhotoCredit name={preview} />
          </div>
          {previewAt.lat != null && <WeatherChip key={`${previewAt.lat},${previewAt.lng}`} lat={previewAt.lat} lng={previewAt.lng} dark />}
        </div>
      </PlaceImage>
      <StopFields v={v} set={(k, val) => setV((s) => ({ ...s, [k]: val }))} onPick={setGeo} />
      <StopSuggestions stop={stop} />
    </Sheet>
  );
}
