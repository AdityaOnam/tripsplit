"use client";
import { Moon, Sun, SignOut, ClockCounterClockwise, ChartBar, Compass } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AccountCard } from "@/components/account";
import { useAuth } from "@/components/providers";
import { PageTitle, useTripUI } from "@/components/trip-shell";
import { Button, Card, Input, Segmented } from "@/components/ui";
import { markLeft, updateTrip } from "@/lib/db";
import { todayIn } from "@/lib/dates";
import { useLoadedTrip } from "@/lib/useTrip";

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "THB", "SGD", "JPY", "NPR", "LKR"];

export default function SettingsPage() {
  const { trip, me, isAdmin, expenses, members } = useLoadedTrip();
  const { user } = useAuth();
  const { startTour } = useTripUI();
  const router = useRouter();
  const actor = { uid: user?.uid ?? "", name: me?.name ?? "Someone" };
  const [v, setV] = useState({ name: trip.name, origin: trip.origin, destination: trip.destination, startDate: trip.startDate, endDate: trip.endDate, baseCurrency: trip.baseCurrency });
  const [saving, setSaving] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => setTheme((document.documentElement.dataset.theme as "light" | "dark") ?? "light"), []);
  const hasExpenses = expenses.some((e) => !e.deleted);

  async function save() {
    if (v.endDate < v.startDate) return toast.error("End date is before the start date");
    setSaving(true);
    try {
      await updateTrip(trip.id, v, actor, "updated trip details");
      toast("Saved");
    } catch {
      toast.error("Couldn't save the trip details. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-[640px] space-y-4">
      <PageTitle title="Settings" />
      <div className="grid grid-cols-2 gap-2 lg:hidden">
        <Link href={`/t/${trip.id}/insights`}>
          <Button full variant="outline">
            <ChartBar size={18} /> Insights
          </Button>
        </Link>
        <Link href={`/t/${trip.id}/activity`}>
          <Button full variant="outline">
            <ClockCounterClockwise size={18} /> Activity
          </Button>
        </Link>
        <Link href={`/t/${trip.id}/members`} className="col-span-2">
          <Button full variant="outline">
            Members &amp; invite
          </Button>
        </Link>
      </div>

      <Card className="space-y-4 p-5">
        <p className="font-semibold text-ink">Trip details {!isAdmin && <span className="text-sm font-normal text-ink-3">(only admins can edit)</span>}</p>
        <fieldset disabled={!isAdmin} className="space-y-4">
          <Input label="Name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="From" value={v.origin} onChange={(e) => setV({ ...v, origin: e.target.value })} />
            <Input label="To" value={v.destination} onChange={(e) => setV({ ...v, destination: e.target.value })} />
            <Input label="Starts" type="date" value={v.startDate} onChange={(e) => setV({ ...v, startDate: e.target.value })} />
            <Input label="Ends" type="date" value={v.endDate} onChange={(e) => setV({ ...v, endDate: e.target.value })} />
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-ink">Base currency</span>
            <select disabled={hasExpenses || !isAdmin} value={v.baseCurrency} onChange={(e) => setV({ ...v, baseCurrency: e.target.value })} className="h-12 w-full rounded-[10px] border border-hairline bg-surface px-3 text-ink disabled:opacity-60">
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            {hasExpenses && <span className="mt-1.5 block text-sm text-ink-3">Locked once expenses exist, so balances never change underneath you.</span>}
          </label>
          {isAdmin && (
            <Button onClick={save} loading={saving}>
              Save changes
            </Button>
          )}
        </fieldset>
        <p className="text-xs text-ink-3">Edit the route&apos;s start and end on the Route screen.</p>
      </Card>

      {isAdmin && (
        <Card className="p-5">
          <p className="font-semibold text-ink">{trip.status === "active" ? "Close the trip" : "Trip is closed"}</p>
          <p className="mt-1 text-sm text-ink-3">
            {trip.status === "active" ? "Locks expenses and the route, then shows everyone the final analysis and settlement." : "Reopen if you forgot an expense. Settlement recalculates automatically."}
          </p>
          <Button
            className="mt-3"
            variant={trip.status === "active" ? "primary" : "outline"}
            onClick={async () => {
              const closing = trip.status === "active";
              try {
                await updateTrip(trip.id, { status: closing ? "closed" : "active", closedAt: closing ? Date.now() : null }, actor, closing ? "closed the trip" : "reopened the trip");
              } catch {
                return toast.error(`Couldn't ${closing ? "close" : "reopen"} the trip. Only admins can, and you need a connection.`);
              }
              if (closing) router.push(`/t/${trip.id}/insights`);
            }}
          >
            {trip.status === "active" ? "Close trip & settle" : "Reopen trip"}
          </Button>
        </Card>
      )}

      <AccountCard />

      <Card className="flex items-center justify-between gap-3 p-5">
        <div>
          <p className="font-semibold text-ink">Guided tour</p>
          <p className="text-sm text-ink-3">A one-minute walk through routes, expenses and settling up.</p>
        </div>
        <Button size="sm" variant="secondary" onClick={startTour}>
          <Compass size={16} weight="bold" /> Take the tour
        </Button>
      </Card>

      <Card className="flex items-center justify-between p-5">
        <p className="font-semibold text-ink">Appearance</p>
        <Segmented
          value={theme}
          onChange={(t) => {
            setTheme(t);
            document.documentElement.dataset.theme = t;
            localStorage.setItem("ts-theme", t);
          }}
          options={[
            { value: "light", label: <Sun size={18} aria-label="Light" /> },
            { value: "dark", label: <Moon size={18} aria-label="Dark" /> },
          ]}
        />
      </Card>

      {me && me.status === "active" && !(isAdmin && members.filter((m) => m.role === "admin" && m.status === "active").length <= 1) && (
        <Card className="p-5">
          <p className="font-semibold text-ink">Leaving early?</p>
          <p className="mt-1 text-sm text-ink-3">You won&apos;t be included in expenses after today. You stay in the settlement for what you already owe or are owed.</p>
          <Button
            className="mt-3"
            variant="danger"
            onClick={async () => {
              if (!confirm("Mark yourself as leaving the trip after today?")) return;
              const t = todayIn(trip.timezone);
              try {
                await markLeft(trip.id, me, t < trip.startDate ? trip.startDate : t, actor);
                toast("Marked as left after today");
              } catch {
                toast.error("Couldn't mark you as left. Check your connection and try again.");
              }
            }}
          >
            <SignOut size={18} /> I&apos;m leaving after today
          </Button>
        </Card>
      )}
    </div>
  );
}
