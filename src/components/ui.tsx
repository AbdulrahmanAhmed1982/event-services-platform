import Link from "next/link";
import { clsx } from "clsx";
import { useId, type ComponentProps, type ReactNode } from "react";

export const cx = clsx;

type BtnVariant = "gold" | "ink" | "outline" | "ghost" | "danger" | "soft";
const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all duration-300 disabled:opacity-50 disabled:pointer-events-none select-none whitespace-nowrap";
const btnVariants: Record<BtnVariant, string> = {
  gold: "bg-gradient-to-b from-gold-300 to-gold-500 text-ink-950 shadow-gold hover:brightness-105 hover:-translate-y-0.5",
  ink: "bg-ink-900 text-ivory hover:bg-ink-800 shadow-soft hover:-translate-y-0.5",
  outline: "border border-ink-900/15 bg-white/60 text-ink-900 hover:border-gold-400 hover:bg-white",
  ghost: "text-ink-800 hover:bg-ink-900/5",
  danger: "bg-danger text-white hover:brightness-110",
  soft: "bg-gold-50 text-gold-700 border border-gold-200 hover:bg-gold-100",
};
const btnSizes = { sm: "h-9 px-4 text-sm", md: "h-11 px-6 text-[0.95rem]", lg: "h-13 px-8 text-base" };
export const btnClass = (v: BtnVariant = "gold", s: keyof typeof btnSizes = "md", extra?: string) => cx(btnBase, btnVariants[v], btnSizes[s], extra);

export function Button({ variant = "gold", size = "md", className, ...p }: ComponentProps<"button"> & { variant?: BtnVariant; size?: keyof typeof btnSizes }) {
  return <button className={btnClass(variant, size, className)} {...p} />;
}
export function ButtonLink({ variant = "gold", size = "md", className, ...p }: ComponentProps<typeof Link> & { variant?: BtnVariant; size?: keyof typeof btnSizes }) {
  return <Link className={btnClass(variant, size, className)} {...p} />;
}

export function Card({ className, ...p }: ComponentProps<"div">) {
  return <div className={cx("rounded-2xl border border-line bg-white shadow-soft", className)} {...p} />;
}

export function Section({ title, subtitle, actions, children, className }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cx("p-5 sm:p-6", className)}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h2 className="font-display text-lg text-ink-900">{title}</h2>}
            {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </Card>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 animate-rise">
      <div className="max-w-3xl">
        {eyebrow && <div className="mb-2 text-xs font-semibold tracking-[0.18em] text-gold-600 uppercase">{eyebrow}</div>}
        <h1 className="font-display text-3xl leading-tight text-ink-900 sm:text-4xl">{title}</h1>
        {description && <p className="mt-3 text-[0.98rem] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const tones = {
  neutral: "bg-ink-900/5 text-ink-700 ring-ink-900/10",
  gold: "bg-gold-50 text-gold-700 ring-gold-300/60",
  success: "bg-emerald-50 text-success ring-emerald-600/20",
  warning: "bg-amber-50 text-warning ring-amber-600/25",
  danger: "bg-red-50 text-danger ring-red-600/20",
  info: "bg-blue-50 text-info ring-blue-600/20",
  ink: "bg-ink-900 text-gold-200 ring-ink-900",
};
export type Tone = keyof typeof tones;
export function Badge({ tone = "neutral", children, className, dot = true }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap", tones[tone], className)}>
      {dot && <span aria-hidden className="size-1.5 rounded-full bg-current opacity-70" />}
      {children}
    </span>
  );
}

export function Field({ label, htmlFor, hint, error, required, children, className }: { label: ReactNode; htmlFor?: string; hint?: ReactNode; error?: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={cx("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink-800">
        {label} {required && <span className="text-gold-600" aria-hidden>*</span>}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && <p id={htmlFor ? `${htmlFor}-error` : undefined} className="text-xs text-danger" role="alert">{error}</p>}
    </div>
  );
}

export function Input(p: ComponentProps<"input">) { return <input {...p} className={cx("field-input", p.className)} />; }
export function Textarea(p: ComponentProps<"textarea">) { return <textarea rows={4} {...p} className={cx("field-input leading-relaxed", p.className)} />; }
export function Select({ options, placeholder, ...p }: ComponentProps<"select"> & { options: { value: string; label: string }[]; placeholder?: string }) {
  return (
    <select {...p} className={cx("field-input appearance-none bg-[length:12px] bg-no-repeat", p.className)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
export function Checkbox({ label, ...p }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-800">
      <input type="checkbox" {...p} className="mt-0.5 size-4 shrink-0 rounded border-line accent-gold-500" />
      <span>{label}</span>
    </label>
  );
}

export function Stat({ label, value, hint, icon }: { label: ReactNode; value: ReactNode; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <Card className="relative overflow-hidden p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm text-muted">{label}</div>
          <div className="mt-2 font-display text-3xl text-ink-900 tabular-nums">{value}</div>
          {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
        </div>
        {icon && <div className="grid size-10 place-items-center rounded-xl bg-gold-50 text-gold-600">{icon}</div>}
      </div>
    </Card>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gold-300/70 bg-gold-50/40 px-6 py-12 text-center">
      {icon && <div className="mb-3 grid size-12 place-items-center rounded-full bg-white text-gold-500 shadow-soft">{icon}</div>}
      <div className="font-display text-lg text-ink-900">{title}</div>
      {description && <p className="mt-1.5 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "gold", title, children, icon }: { tone?: Tone; title?: ReactNode; children: ReactNode; icon?: ReactNode }) {
  const t: Record<string, string> = {
    gold: "border-gold-300/60 bg-gold-50/70 text-ink-800", info: "border-blue-200 bg-blue-50/60 text-ink-800",
    warning: "border-amber-300 bg-amber-50 text-ink-800", danger: "border-red-200 bg-red-50 text-ink-800",
    success: "border-emerald-200 bg-emerald-50 text-ink-800", neutral: "border-line bg-ivory text-ink-800", ink: "border-ink-800 bg-ink-900 text-ivory",
  };
  return (
    <div className={cx("flex gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed", t[tone])} role="note">
      {icon && <div className="mt-0.5 shrink-0">{icon}</div>}
      <div>{title && <div className="mb-0.5 font-semibold">{title}</div>}{children}</div>
    </div>
  );
}

export function Table({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: ReactNode }) {
  return (
    <div className="-mx-5 overflow-x-auto sm:mx-0">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-line text-start text-xs text-muted">
            {head.map((h, i) => <th key={i} className="px-3 py-2.5 text-start font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}
export function Td({ className, ...p }: ComponentProps<"td">) { return <td className={cx("px-3 py-3 align-top", className)} {...p} />; }

export function KV({ items, cols = 2 }: { items: [ReactNode, ReactNode][]; cols?: 1 | 2 | 3 }) {
  return (
    <dl className={cx("grid gap-x-6 gap-y-4", cols === 1 ? "" : cols === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
      {items.map(([k, v], i) => (
        <div key={i}>
          <dt className="text-xs text-muted">{k}</dt>
          <dd className="mt-1 text-sm text-ink-900 whitespace-pre-line">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Tabs({ items, active }: { items: { href: string; label: ReactNode; key: string; count?: number }[]; active: string }) {
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-line" aria-label="tabs">
      {items.map((it) => (
        <Link key={it.key} href={it.href} aria-current={active === it.key ? "page" : undefined}
          className={cx("relative whitespace-nowrap px-4 py-3 text-sm transition-colors", active === it.key ? "text-ink-900 font-semibold" : "text-muted hover:text-ink-800")}>
          {it.label}
          {it.count ? <span className="ms-1.5 rounded-full bg-gold-100 px-1.5 text-[0.7rem] text-gold-700">{it.count}</span> : null}
          {active === it.key && <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-gold-400" />}
        </Link>
      ))}
    </nav>
  );
}

/** Eight-point star brand mark (khatam), drawn in gold line. */
export function StarMark({ className, animated }: { className?: string; animated?: boolean }) {
  const d = "M50 4l13.5 32.5L96 50 63.5 63.5 50 96 36.5 63.5 4 50l32.5-13.5z";
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden fill="none">
      <path d={d} stroke="currentColor" strokeWidth="3" pathLength={1} strokeDasharray={1} className={animated ? "animate-draw" : ""} />
      <rect x="25" y="25" width="50" height="50" transform="rotate(45 50 50)" stroke="currentColor" strokeWidth="3" pathLength={1} strokeDasharray={1} className={animated ? "animate-draw [animation-delay:.4s]" : ""} />
      <circle cx="50" cy="50" r="7" fill="currentColor" />
    </svg>
  );
}

/** Labelled text input shortcut: <TF name="email" label="..." type="email" required /> */
export function TF({ name, label, hint, required, className, multiline, id, ...p }: ComponentProps<"input"> & { name: string; label: ReactNode; hint?: ReactNode; multiline?: boolean | number }) {
  // Unique per instance so repeated forms on one page (e.g. one per checkpoint) never share an id.
  const auto = useId();
  const fid = id ?? `${name}${auto.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <Field label={label} htmlFor={fid} hint={hint} required={required} className={className}>
      {multiline ? <Textarea id={fid} name={name} required={required} rows={typeof multiline === "number" ? multiline : 4} defaultValue={p.defaultValue as string} placeholder={p.placeholder} maxLength={p.maxLength} />
        : <Input id={fid} name={name} required={required} {...p} />}
    </Field>
  );
}
/** Labelled select shortcut. */
export function SF({ name, label, hint, required, className, options, placeholder, defaultValue }: { name: string; label: ReactNode; hint?: ReactNode; required?: boolean; className?: string; options: { value: string; label: string }[]; placeholder?: string; defaultValue?: string }) {
  const fid = `${name}${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <Field label={label} htmlFor={fid} hint={hint} required={required} className={className}>
      <Select id={fid} name={name} required={required} options={options} placeholder={placeholder} defaultValue={defaultValue ?? ""} />
    </Field>
  );
}
/** Group of checkboxes sharing one name (multi-select). */
export function CheckGroup({ name, label, options, defaults = [], cols = 2 }: { name: string; label: ReactNode; options: { value: string; label: string }[]; defaults?: string[]; cols?: number }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-sm font-medium text-ink-800">{label}</legend>
      <div className={cx("grid gap-2", cols === 3 ? "sm:grid-cols-3" : cols === 4 ? "grid-cols-2 sm:grid-cols-4" : "sm:grid-cols-2")}>
        {options.map((o) => <Checkbox key={o.value} name={name} value={o.value} defaultChecked={defaults.includes(o.value)} label={o.label} />)}
      </div>
    </fieldset>
  );
}
