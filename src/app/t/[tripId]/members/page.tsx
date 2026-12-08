"use client";
import { ArrowsClockwise, Copy, DotsThree, QrCode, ShareNetwork, UserPlus } from "@phosphor-icons/react";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers";
import { PageTitle } from "@/components/trip-shell";
import { Avatar, Badge, Button, Card, Input, Sheet } from "@/components/ui";
import { addPlaceholderMember, markLeft, markRejoined, rotateJoinCode, updateMember, updateTrip } from "@/lib/db";
import { fmtShort, todayIn } from "@/lib/dates";
import { useDerived } from "@/lib/derived";
import { formatMoney } from "@/lib/money";
import type { Member } from "@/lib/types";
import { useLoadedTrip } from "@/lib/useTrip";

function windowLabel(m: Member, start: string) {
  const ivs = m.intervals ?? [];
  if (!ivs.length) return "";
  return ivs
    .map((iv) => (iv.from <= start && iv.to === null ? "Whole trip" : `${iv.from <= start ? "Start" : fmtShort(iv.from)} – ${iv.to ? fmtShort(iv.to) : "now"}`))
    .join(", ");
}

export default function MembersPage() {
  const { trip, members, me, isAdmin } = useLoadedTrip();
  const { ledger } = useDerived();
  const { user } = useAuth();
  const actor = { uid: user?.uid ?? "", name: me?.name ?? "Someone" };
  const [qr, setQr] = useState(false);
  const [adding, setAdding] = useState(false);
  const [managing, setManaging] = useState<Member | null>(null);
  const [profile, setProfile] = useState(false);
  const link = typeof window === "undefined" ? "" : `${location.origin}/join/${trip.joinCode}`;

  async function share() {
    const text = `Join "${trip.name}" on TripSplit with code ${trip.joinCode}`;
    if (navigator.share) await navigator.share({ title: trip.name, text, url: link }).catch(() => {});
    else {
      await navigator.clipboard.writeText(`${text}: ${link}`);
      toast("Invite link copied");
    }
  }

  return (
    <div className="mx-auto max-w-[760px] space-y-4">
      <PageTitle title="Members" sub={`${members.filter((m) => m.status === "active").length} on the trip · ${members.length} total`} />

      <Card className="p-5" data-tour="invite">
        <p className="text-xs font-semibold tracking-[0.04em] text-ink-3 uppercase">Invite with code</p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <p className="font-display text-[32px] font-bold tracking-[0.08em] text-ink">{trip.joinCode}</p>
          {!trip.joinEnabled && <Badge tone="warning">Joining paused</Badge>}
        </div>
        <p className="mt-1 text-sm text-ink-3">People who join mid-trip are only included in expenses from their join date onwards.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" onClick={share}>
            <ShareNetwork size={16} /> Share link
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              await navigator.clipboard.writeText(link);
              toast("Copied");
            }}
          >
            <Copy size={16} /> Copy
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setQr(true)}>
            <QrCode size={16} /> QR
          </Button>
          {isAdmin && (
            <>
              <Button size="sm" variant="ghost" onClick={() => rotateJoinCode(trip, actor).then((c) => toast(`New code: ${c}`)).catch(() => toast.error("Couldn't save that change. Check your connection and try again."))}>
                <ArrowsClockwise size={16} /> New code
              </Button>
              <Button size="sm" variant="ghost" onClick={() => updateTrip(trip.id, { joinEnabled: !trip.joinEnabled }, actor, trip.joinEnabled ? "paused joining" : "re-opened joining")}>
                {trip.joinEnabled ? "Pause joining" : "Allow joining"}
              </Button>
            </>
          )}
        </div>
      </Card>

      <Card className="divide-y divide-hairline">
        {members.map((m) => {
          const net = ledger[m.id]?.net ?? 0;
          return (
            <div key={m.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={m.name} color={m.color} faded={m.status === "left"} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-ink">
                    {m.name}
                    {m.id === me?.id && " (you)"}
                  </span>
                  {m.role === "admin" && <Badge tone="accent">Admin</Badge>}
                  {m.status === "left" && <Badge>Left</Badge>}
                  {!m.uid && <Badge tone="info">Added by admin</Badge>}
                </p>
                <p className="text-sm text-ink-3">
                  {windowLabel(m, trip.startDate)}
                  {m.upiId ? ` · ${m.upiId}` : ""}
                </p>
              </div>
              <span className={`tnum text-right text-sm font-semibold ${net > 0 ? "text-owed" : net < 0 ? "text-owe" : "text-ink-3"}`}>
                {net === 0 ? "settled" : formatMoney(net, trip.baseCurrency, { sign: true })}
              </span>
              {(isAdmin || m.id === me?.id) && (
                <button aria-label={`Manage ${m.name}`} className="press grid size-10 place-items-center rounded-full text-ink-3 hover:bg-surface-2" onClick={() => (m.id === me?.id && !isAdmin ? setProfile(true) : setManaging(m))}>
                  <DotsThree size={22} weight="bold" />
                </button>
              )}
            </div>
          );
        })}
      </Card>

      <div className="flex flex-wrap gap-2">
        {isAdmin && (
          <Button variant="outline" onClick={() => setAdding(true)}>
            <UserPlus size={18} /> Add someone without the app
          </Button>
        )}
        <Button variant="ghost" onClick={() => setProfile(true)}>
          Edit my name &amp; UPI ID
        </Button>
      </div>

      <Sheet open={qr} onOpenChange={setQr} title="Scan to join" description={`${trip.name} · code ${trip.joinCode}`}>
        <div className="grid place-items-center py-4">
          <div className="rounded-[14px] bg-white p-4">
            <QRCodeSVG value={link} size={220} />
          </div>
        </div>
      </Sheet>
      {adding && <AddPerson onClose={() => setAdding(false)} />}
      {managing && <ManageMember m={managing} onClose={() => setManaging(null)} />}
      {profile && me && <Profile m={me} onClose={() => setProfile(false)} />}
    </div>
  );
}

function AddPerson({ onClose }: { onClose: () => void }) {
  const { trip, me } = useLoadedTrip();
  const { user } = useAuth();
  const today = todayIn(trip.timezone);
  const [name, setName] = useState("");
  const [from, setFrom] = useState(today < trip.startDate ? trip.startDate : today > trip.endDate ? trip.startDate : today);
  const [saving, setSaving] = useState(false);
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title="Add a person"
      description="For friends who haven't opened the app. They're charged from the date they join."
      footer={
        <Button
          full
          loading={saving}
          onClick={async () => {
            if (!name.trim()) return toast.error("Enter a name");
            setSaving(true);
            await addPlaceholderMember(trip.id, name, from, { uid: user!.uid, name: me?.name ?? "Admin" });
            toast(`Added ${name.trim()}`);
            onClose();
          }}
        >
          Add person
        </Button>
      }
    >
      <div className="space-y-4">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Neha" autoFocus />
        <Input label="Joins the trip on" type="date" value={from} min={trip.startDate} max={trip.endDate} onChange={(e) => setFrom(e.target.value)} />
      </div>
    </Sheet>
  );
}

function ManageMember({ m, onClose }: { m: Member; onClose: () => void }) {
  const { trip, me, members } = useLoadedTrip();
  const { ledger } = useDerived();
  const { user } = useAuth();
  const actor = { uid: user!.uid, name: me?.name ?? "Admin" };
  const today = todayIn(trip.timezone);
  const clamp = (d: string) => (d < trip.startDate ? trip.startDate : d > trip.endDate ? trip.endDate : d);
  const [lastDay, setLastDay] = useState(clamp(today));
  const [joinFrom, setJoinFrom] = useState(m.intervals?.[0]?.from ?? trip.startDate);
  const net = ledger[m.id]?.net ?? 0;
  const admins = members.filter((x) => x.role === "admin" && x.status === "active");
  const lastAdmin = m.role === "admin" && admins.length <= 1;

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={m.name} description={windowLabel(m, trip.startDate)}>
      <div className="space-y-5">
        <section>
          <p className="mb-2 text-sm font-semibold text-ink">Role</p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={m.role === "admin" ? "primary" : "outline"}
              disabled={!m.uid}
              onClick={() => updateMember(trip.id, m, { role: "admin" }, actor, `made ${m.name} an admin`).then(onClose).catch(() => toast.error("Couldn't save that change. Check your connection and try again."))}
            >
              Admin
            </Button>
            <Button
              size="sm"
              variant={m.role === "member" ? "primary" : "outline"}
              disabled={lastAdmin}
              onClick={() => updateMember(trip.id, m, { role: "member" }, actor, `made ${m.name} a member`).then(onClose).catch(() => toast.error("Couldn't save that change. Check your connection and try again."))}
            >
              Member
            </Button>
          </div>
          {lastAdmin && <p className="mt-1.5 text-xs text-ink-3">A trip needs at least one admin.</p>}
        </section>

        <section>
          <p className="mb-2 text-sm font-semibold text-ink">Joined the trip on</p>
          <div className="flex gap-2">
            <Input type="date" value={joinFrom} min={trip.startDate} max={trip.endDate} onChange={(e) => setJoinFrom(e.target.value)} />
            <Button
              variant="secondary"
              onClick={() => {
                const ivs = [...(m.intervals ?? [])];
                ivs[0] = { ...ivs[0], from: joinFrom };
                updateMember(trip.id, m, { intervals: ivs }, actor, `set ${m.name}'s join date to ${joinFrom}`).then(() => {
                  toast("Join date updated. New expenses default to this.");
                  onClose();
                });
              }}
            >
              Save
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-ink-3">Existing expenses keep their participants. Only new expenses use the new dates.</p>
        </section>

        {m.status === "active" ? (
          <section>
            <p className="mb-2 text-sm font-semibold text-ink">Mark as left</p>
            <div className="flex gap-2">
              <Input type="date" aria-label="Last day on the trip" value={lastDay} min={m.intervals?.[m.intervals.length - 1]?.from} max={trip.endDate} onChange={(e) => setLastDay(e.target.value)} />
              <Button
                variant="danger"
                disabled={lastAdmin}
                onClick={() =>
                  markLeft(trip.id, m, lastDay, actor)
                    .then(() => {
                      toast(`${m.name} won't be charged for expenses after ${fmtShort(lastDay)}`);
                      onClose();
                    })
                    .catch(() => toast.error("Couldn't save that change. Check your connection and try again."))
                }
              >
                Left after this day
              </Button>
            </div>
            {net !== 0 && <p className="mt-1.5 text-xs text-warning">{m.name} {net > 0 ? "is owed" : "still owes"} {formatMoney(Math.abs(net), trip.baseCurrency)}. They stay in the settlement plan.</p>}
          </section>
        ) : (
          <Button full variant="outline" onClick={() => markRejoined(trip.id, m, clamp(today), actor).then(onClose).catch(() => toast.error("Couldn't save that change. Check your connection and try again."))}>
            {m.name} is back on the trip from today
          </Button>
        )}
      </div>
    </Sheet>
  );
}

function Profile({ m, onClose }: { m: Member; onClose: () => void }) {
  const { trip } = useLoadedTrip();
  const { user, setName } = useAuth();
  const [name, setN] = useState(m.name);
  const [upi, setUpi] = useState(m.upiId ?? "");
  const [saving, setSaving] = useState(false);
  const valid = !upi || /^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upi.trim());
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title="Your details"
      footer={
        <Button
          full
          loading={saving}
          disabled={!valid || !name.trim()}
          onClick={async () => {
            setSaving(true);
            await updateMember(trip.id, m, { name: name.trim(), upiId: upi.trim() }, { uid: user!.uid, name: name.trim() }, `updated their profile`);
            await setName(name);
            onClose();
          }}
        >
          Save
        </Button>
      }
    >
      <div className="space-y-4">
        <Input label="Name" value={name} onChange={(e) => setN(e.target.value)} />
        <Input label="UPI ID" value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="name@okaxis" error={valid ? undefined : "That doesn't look like a UPI ID"} hint="Friends get a one-tap Pay via UPI button and QR when they owe you." />
      </div>
    </Sheet>
  );
}
