"use client";
import { ArrowSquareOut, Sparkle } from "@phosphor-icons/react";
import { useState } from "react";
import { patchStopSilently } from "@/lib/db";
import { fmtStay } from "@/lib/dates";
import { MODE_LABEL, type Stop } from "@/lib/types";
import { useLoadedTrip } from "@/lib/useTrip";
import { Button } from "./ui";

/** AI tips per stop (Gemini via our server route), cached on the stop so the whole group shares one answer. */
export function StopSuggestions({ stop }: { stop: Stop }) {
  const { trip, stops } = useLoadedTrip();
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [err, setErr] = useState("");
  const i = stops.findIndex((s) => s.id === stop.id);
  const prev = stops[i - 1];
  const next = stops[i + 1];
  const q = encodeURIComponent(stop.name);

  async function ask() {
    setState("loading");
    try {
      const r = await fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          place: stop.name,
          prev: prev?.name,
          next: next?.name,
          mode: stop.arrivalMode ? MODE_LABEL[stop.arrivalMode] : undefined,
          nights: fmtStay(stop.arriveAt, stop.departAt) || undefined,
          month: new Date(`${trip.startDate}T00:00:00Z`).toLocaleString("en", { month: "long", timeZone: "UTC" }),
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "unavailable");
      await patchStopSilently(trip.id, stop.id, { ai: { text: j.text, at: Date.now() } });
      setState("idle");
    } catch (e) {
      setErr((e as Error).message);
      setState("error");
    }
  }

  return (
    <div className="mt-5 rounded-[14px] border border-hairline p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-semibold text-ink">
          <Sparkle size={18} className="text-accent" /> Ideas for {stop.name}
        </p>
        {!stop.ai && (
          <Button size="sm" variant="secondary" onClick={ask} loading={state === "loading"}>
            Suggest
          </Button>
        )}
      </div>
      {stop.ai ? (
        <div className="mt-3 space-y-1 text-sm text-ink-2">
          {stop.ai.text.split("\n").filter(Boolean).map((line, k) =>
            line.trim().startsWith("-") ? (
              <p key={k} className="pl-3">
                {line.trim()}
              </p>
            ) : (
              <p key={k} className="pt-2 font-semibold text-ink">
                {line.replace(/[*#]/g, "").trim()}
              </p>
            ),
          )}
          <p className="pt-2 text-xs text-ink-4">AI suggestions (Gemini). Check timings and prices locally.</p>
        </div>
      ) : (
        <p className="mt-1 text-sm text-ink-3">
          {state === "error" ? `AI is unavailable right now (${err}). These links still work:` : "Places to see, local food and a tip for the next leg."}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <a className="inline-flex items-center gap-1 font-semibold text-ink underline underline-offset-4" target="_blank" rel="noreferrer" href={`https://en.wikivoyage.org/wiki/Special:Search?search=${q}`}>
          Wikivoyage <ArrowSquareOut size={14} />
        </a>
        <a className="inline-flex items-center gap-1 font-semibold text-ink underline underline-offset-4" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/things+to+do+in+${q}`}>
          Things to do <ArrowSquareOut size={14} />
        </a>
        <a className="inline-flex items-center gap-1 font-semibold text-ink underline underline-offset-4" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/famous+food+in+${q}`}>
          Local food <ArrowSquareOut size={14} />
        </a>
      </div>
    </div>
  );
}
