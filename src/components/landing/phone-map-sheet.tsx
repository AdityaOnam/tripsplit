"use client";
import { cx } from "@/components/ui";

/**
 * App-style screen: a map pinned behind, and a sheet that starts low and scrolls up over it, but
 * stops `top` px from the top so the map always stays in view.
 */
export function PhoneMapSheet({
  map,
  top,
  start,
  sheetClass,
  scrollRef,
  onScroll,
  label,
  children,
}: {
  map: React.ReactNode;
  top: number;
  start: number;
  sheetClass?: string;
  scrollRef?: React.Ref<HTMLDivElement>;
  onScroll?: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="absolute inset-0">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-0" style={{ height: start + 40 }}>
        {map}
      </div>
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="scrollbar-none absolute inset-x-0 bottom-0 z-[600] overflow-y-auto rounded-t-[28px]"
        style={{ top }}
        role="region"
        aria-label={label}
        tabIndex={0}
      >
        <div className="pointer-events-none" style={{ height: start - top }} />
        <div className={cx("min-h-full rounded-t-[28px] px-3.5 pb-5 pt-2 shadow-[0_-8px_30px_rgba(0,0,0,.25)]", sheetClass)}>
          <div className="mx-auto h-1.5 w-9 rounded-full bg-[#d5dbe2]" />
          {children}
        </div>
      </div>
    </div>
  );
}
