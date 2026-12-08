"use client";
import { CircleNotch } from "@phosphor-icons/react";
import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { Drawer } from "vaul";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "accent" | "secondary" | "ghost" | "danger" | "outline" | "light" | "glass";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-ink shadow-[0_4px_14px_rgba(241,31,76,.28)] hover:brightness-95",
  accent: "bg-accent text-accent-ink shadow-[0_4px_14px_rgba(241,31,76,.28)] hover:brightness-95",
  secondary: "bg-surface-2 text-ink hover:bg-surface-3",
  outline: "border border-hairline bg-surface text-ink hover:bg-surface-2",
  ghost: "text-ink-2 hover:bg-surface-2",
  danger: "bg-owe-soft text-owe hover:brightness-95",
  light: "bg-white text-[#00293d] shadow-[0_2px_10px_rgba(0,0,0,.12)] hover:bg-white/90",
  glass: "border border-white/40 bg-white/10 text-white backdrop-blur-md hover:bg-white/20",
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; loading?: boolean; full?: boolean }
>(function Button({ variant = "primary", size = "md", loading, full, className, children, disabled, ...rest }, ref) {
  const sizes = { sm: "h-9 px-4 text-sm", md: "h-12 px-6 text-[15px] lg:h-11", lg: "h-14 px-7 text-base" };
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        "press inline-flex select-none items-center justify-center gap-2 rounded-full font-bold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50",
        sizes[size],
        variants[variant],
        full && "w-full",
        className,
      )}
      {...rest}
    >
      {loading ? <CircleNotch className="animate-spin" size={18} /> : children}
    </button>
  );
});

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button aria-label={label} title={label} className={cx("press grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-surface-2", className)} {...rest}>
      {children}
    </button>
  );
}

export function Chip({ active, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      className={cx(
        "press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold",
        active ? "border-ink bg-ink text-bg" : "border-transparent bg-surface text-ink-2 shadow-[0_1px_3px_rgba(0,41,61,.08)] hover:bg-surface-2",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Badge({ tone = "neutral", children, className }: { tone?: "neutral" | "owed" | "owe" | "warning" | "accent" | "info"; children: ReactNode; className?: string }) {
  const tones = {
    neutral: "bg-surface-2 text-ink-3",
    owed: "bg-owed-soft text-owed",
    owe: "bg-owe-soft text-owe",
    warning: "bg-warning-soft text-warning",
    accent: "bg-accent-soft text-accent",
    info: "bg-info-soft text-info",
  };
  return <span className={cx("inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-bold", tones[tone], className)}>{children}</span>;
}

export const AVATAR_COLORS = [
  ["#E4ECF7", "#2B5794"],
  ["#FBEBDD", "#A4531A"],
  ["#DFF2EF", "#1D6F65"],
  ["#F8E3EC", "#963259"],
  ["#F3ECD8", "#6B5416"],
  ["#ECEAE4", "#4D4A43"],
];

export function initials(name: string) {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "?") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

export function Avatar({ name, color = 0, size = 36, faded, ring }: { name: string; color?: number; size?: number; faded?: boolean; ring?: boolean }) {
  const [bg, fg] = AVATAR_COLORS[Math.abs(color) % AVATAR_COLORS.length];
  return (
    <span
      aria-hidden
      className={cx("inline-grid shrink-0 place-items-center rounded-full font-semibold", faded && "opacity-45", ring && "ring-2 ring-surface")}
      style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.38 }}
    >
      {initials(name)}
    </span>
  );
}

export function AvatarStack({ people, max = 4, size = 28 }: { people: { name: string; color?: number }[]; max?: number; size?: number }) {
  const shown = people.slice(0, max);
  return (
    <span className="flex -space-x-2">
      {shown.map((p, i) => (
        <Avatar key={i} name={p.name} color={p.color} size={size} ring />
      ))}
      {people.length > max && (
        <span className="inline-grid place-items-center rounded-full bg-surface-2 text-xs font-semibold text-ink-3 ring-2 ring-surface" style={{ width: size, height: size }}>
          +{people.length - max}
        </span>
      )}
    </span>
  );
}

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("rounded-[20px] bg-surface shadow-[var(--shadow-float)]", className)} {...rest}>
      {children}
    </div>
  );
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between px-1 pb-3 pt-7">
      <h3 className="font-display text-[19px] text-ink">{children}</h3>
      {right}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div role="tablist" className={cx("inline-flex rounded-full bg-surface-2 p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "h-9 flex-1 whitespace-nowrap rounded-full px-3.5 text-[13px] font-bold transition-colors",
            value === o.value ? "bg-surface text-ink shadow-[0_1px_2px_rgba(22,21,15,.08)]" : "text-ink-3 hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: ReactNode; error?: string }>(function Input(
  { label, hint, error, className, id, ...rest },
  ref,
) {
  const iid = id ?? rest.name;
  return (
    <label className="block" htmlFor={iid}>
      {label && <span className="mb-1.5 block text-sm font-bold text-ink">{label}</span>}
      <input
        ref={ref}
        id={iid}
        className={cx(
          "h-12 w-full rounded-[14px] border bg-surface-2 px-4 text-ink outline-none placeholder:text-ink-4 focus:border-sky focus:bg-surface",
          error ? "border-owe" : "border-transparent",
          className,
        )}
        {...rest}
      />
      {error ? <span className="mt-1.5 block text-sm text-owe">{error}</span> : hint ? <span className="mt-1.5 block text-sm text-ink-3">{hint}</span> : null}
    </label>
  );
});

export function Textarea({ label, className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>}
      <textarea className={cx("min-h-24 w-full rounded-[14px] border border-transparent bg-surface-2 px-4 py-3 text-ink outline-none placeholder:text-ink-4 focus:border-sky focus:bg-surface", className)} {...rest} />
    </label>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton", className)} />;
}

export function RowSkeleton() {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Skeleton className="size-9 rounded-[10px]" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3.5 w-2/5" />
        <Skeleton className="h-3 w-1/4" />
      </div>
      <Skeleton className="h-4 w-16" />
    </div>
  );
}

export function EmptyState({ art, title, children, action }: { art?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {art && <div className="mb-4 text-ink-3">{art}</div>}
      <p className="max-w-xs text-[17px] font-semibold text-ink">{title}</p>
      {children && <p className="mt-1.5 max-w-xs text-sm text-ink-3">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Bottom sheet on phones, centred dialog on desktop. */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  dismissible = true,
  wide,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  dismissible?: boolean;
  wide?: boolean;
}) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} dismissible={dismissible} repositionInputs={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-[rgba(0,27,41,.55)] backdrop-blur-[2px]" />
        <Drawer.Content
          aria-describedby={undefined}
          className={cx(
            "fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col rounded-t-[28px] bg-surface shadow-[var(--shadow-sheet)] outline-none",
            "lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-1/2 lg:max-h-[88dvh] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[28px]",
            wide ? "lg:w-[560px]" : "lg:w-[480px]",
          )}
        >
          <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-surface-3 lg:hidden" />
          <div className="px-5 pb-2 pt-4">
            <Drawer.Title className="font-display text-[24px] text-ink">{title}</Drawer.Title>
            {description && <Drawer.Description className="mt-0.5 text-sm text-ink-3">{description}</Drawer.Description>}
          </div>
          <div className="flex-1 overflow-y-auto px-5 pb-4">{children}</div>
          {footer && <div className="pb-safe border-t border-hairline px-5 py-3">{footer}</div>}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
