"use client";
import { MapPin } from "@phosphor-icons/react";
import { useEffect, useId, useState } from "react";
import { rememberPlace, searchPlaces, type PlaceHit } from "@/lib/geo";
import { Input, cx } from "./ui";

/**
 * Text input with closest-name place suggestions, so "muzzafarfur" becomes Muzaffarpur, Bihar.
 * Typing is never blocked: a name nobody picks from the list is still saved and geocoded later.
 * The list renders in the page flow (not a popover) so it isn't clipped inside bottom sheets.
 */
export function PlaceInput({
  label,
  value,
  onChange,
  onPick,
  placeholder,
  autoFocus,
  error,
}: {
  label: string;
  value: string;
  onChange: (name: string) => void;
  onPick: (hit: PlaceHit) => void;
  placeholder?: string;
  autoFocus?: boolean;
  error?: string;
}) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [res, setRes] = useState<{ q: string; hits: PlaceHit[]; fuzzy: boolean }>({ q: "", hits: [], fuzzy: false });
  const [active, setActive] = useState(0);
  const q = value.trim();
  const searching = focused && q.length >= 2 && q !== picked;

  useEffect(() => {
    if (!searching) return;
    const c = new AbortController();
    const t = setTimeout(() => {
      searchPlaces(q, c.signal)
        .then((r) => {
          setRes({ q, ...r });
          setActive(0);
        })
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [q, searching]);

  const hits = searching && res.q === q ? res.hits : [];
  const open = hits.length > 0;

  function pick(h: PlaceHit) {
    setPicked(h.name);
    rememberPlace(h);
    onChange(h.name);
    onPick(h);
  }

  return (
    <div>
      <Input
        label={label}
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        error={error}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        onChange={(e) => {
          // An autofocused input can be focused before React attaches onFocus, so typing counts as focus too.
          setFocused(true);
          setPicked(null);
          onChange(e.target.value);
        }}
        onKeyDown={(e) => {
          if (!open) return;
          if (e.key === "Escape") return setPicked(q);
          if (!["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) return;
          e.preventDefault();
          if (e.key === "Enter") pick(hits[active]);
          else setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length);
        }}
      />
      {open && (
        <ul id={`${id}-list`} role="listbox" className="mt-1.5 overflow-hidden rounded-[14px] bg-surface shadow-[0_10px_30px_rgba(0,41,61,.16)] ring-1 ring-hairline">
          {res.fuzzy && <li className="px-4 pt-2.5 pb-1 text-xs font-bold tracking-[0.04em] text-ink-3 uppercase">Did you mean</li>}
          {hits.map((h, i) => (
            <li key={`${h.name}|${h.detail}|${i}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(h)}
                onMouseEnter={() => setActive(i)}
                className={cx("flex w-full items-center gap-2.5 px-4 py-2.5 text-left", i === active && "bg-surface-2")}
              >
                <MapPin size={16} weight="fill" className="shrink-0 text-accent" />
                <span className="min-w-0">
                  <span className="block truncate font-bold text-ink">{h.name}</span>
                  {h.detail && <span className="block truncate text-xs text-ink-3">{h.detail}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
