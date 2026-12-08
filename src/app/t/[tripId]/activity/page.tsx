"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ClockCounterClockwise, HandCoins, MapPin, Path, PencilSimple, Receipt, Suitcase, UsersThree } from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import { PageTitle } from "@/components/trip-shell";
import { Avatar, Badge, Card, EmptyState } from "@/components/ui";
import { useNow } from "@/components/live";
import { relTime } from "@/lib/dates";
import type { Activity } from "@/lib/types";
import { useLoadedTrip } from "@/lib/useTrip";

const KINDS: Record<string, { icon: Icon; tone: string; label: string }> = {
  expense: { icon: Receipt, tone: "bg-sky-soft text-sky", label: "Expense" },
  settlement: { icon: HandCoins, tone: "bg-owed-soft text-owed", label: "Settlement" },
  stop: { icon: MapPin, tone: "bg-accent-soft text-accent", label: "Stop" },
  leg: { icon: Path, tone: "bg-accent-soft text-accent", label: "Route" },
  member: { icon: UsersThree, tone: "bg-surface-2 text-ink-2", label: "Member" },
  trip: { icon: Suitcase, tone: "bg-surface-2 text-ink-2", label: "Trip" },
};
const OTHER = { icon: PencilSimple, tone: "bg-surface-2 text-ink-3", label: "Change" };

const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

function dayLabel(ms: number, now: number): string {
  if (dayKey(ms) === dayKey(now)) return "Today";
  if (dayKey(ms) === dayKey(now - 86_400_000)) return "Yesterday";
  const d = new Date(ms);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

function group(activity: Activity[], now: number) {
  const out: { key: string; label: string; items: Activity[] }[] = [];
  for (const a of activity) {
    const at = a.at ?? now;
    const key = dayKey(at);
    const last = out[out.length - 1];
    if (last?.key === key) last.items.push(a);
    else out.push({ key, label: dayLabel(at, now), items: [a] });
  }
  return out;
}

export default function ActivityPage() {
  const { activity, members, me } = useLoadedTrip();
  const now = useNow(30_000);
  const reduce = useReducedMotion();
  const color = (id: string) => members.find((m) => m.id === id)?.color ?? 0;
  const groups = group(activity, now);

  return (
    <div className="mx-auto max-w-[760px]">
      <PageTitle
        title="Activity"
        sub="Every change, by everyone, as it happens."
        right={
          <Badge tone="owed" className="gap-2 pl-2.5">
            <span className="live-dot" aria-hidden />
            Live
          </Badge>
        }
      />
      {activity.length === 0 ? (
        <EmptyState art={<ClockCounterClockwise size={64} weight="thin" />} title="Nothing has happened yet.">
          Add a stop or an expense and it will show up here for everyone.
        </EmptyState>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.key} aria-label={g.label}>
              <h2 className="eyebrow mb-2.5 px-1">{g.label}</h2>
              <Card className="overflow-hidden">
                <ul className="divide-y divide-hairline">
                  <AnimatePresence initial={false}>
                    {g.items.map((a) => {
                      const kind = KINDS[a.type.split(".")[0]] ?? OTHER;
                      const Ico = kind.icon;
                      const who = a.onBehalf ?? a.actorId;
                      const mine = who === me?.id;
                      return (
                        <motion.li
                          key={a.id}
                          layout={!reduce}
                          initial={reduce ? { opacity: 0 } : { opacity: 0, y: -12, height: 0 }}
                          animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, height: "auto" }}
                          exit={{ opacity: 0 }}
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                          className="overflow-hidden"
                        >
                          <div className="flex items-start gap-3 px-4 py-3.5">
                            <span className="relative shrink-0">
                              <Avatar name={a.actorName} color={color(who)} size={36} />
                              <span
                                className={`absolute -bottom-1 -right-1 grid size-[18px] place-items-center rounded-full ring-2 ring-surface ${kind.tone}`}
                                title={kind.label}
                              >
                                <Ico size={11} weight="bold" aria-hidden />
                              </span>
                            </span>
                            <p className="min-w-0 flex-1 pt-0.5 text-sm leading-snug text-ink-2">
                              <b className="font-bold text-ink">{mine ? "You" : a.actorName}</b> {a.summary}
                              <span className="mt-0.5 block text-xs text-ink-3">
                                <time dateTime={a.at ? new Date(a.at).toISOString() : undefined} title={a.at ? new Date(a.at).toLocaleString("en-GB") : undefined}>
                                  {relTime(a.at)}
                                </time>
                                <span aria-hidden> · </span>
                                {kind.label}
                              </span>
                            </p>
                          </div>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
