import { useId, type ReactNode } from "react";

export function Page({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <section className="page">
      <h1>{title}</h1>
      {lead && <p className="lead">{lead}</p>}
      {children}
    </section>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="section">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Row({ label, hint, children, id }: { label: string; hint?: string; children: ReactNode; id?: string }) {
  return (
    <div className="row">
      <div className="row-text">
        <label htmlFor={id}>{label}</label>
        {hint && <p>{hint}</p>}
      </div>
      <div className="row-control">{children}</div>
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)}>
      <span />
    </button>
  );
}

export function Slider({
  value, min, max, step = 1, onChange, label, format,
}: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; label: string; format?: (v: number) => string }) {
  const id = useId();
  return (
    <div className="slider">
      <input id={id} type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output htmlFor={id}>{format ? format(value) : value}</output>
    </div>
  );
}

export function Segmented<T extends string>({
  value, options, onChange, label,
}: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Select<T extends string | number>({
  value, options, onChange, label, id,
}: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string; id?: string }) {
  return (
    <select id={id} aria-label={label} value={String(value)} onChange={(e) => {
      const hit = options.find((o) => String(o.id) === e.target.value);
      if (hit) onChange(hit.id);
    }}>
      {options.map((o) => <option key={String(o.id)} value={String(o.id)}>{o.label}</option>)}
    </select>
  );
}

export function Button({ children, onClick, kind = "default", disabled }: { children: ReactNode; onClick?: () => void; kind?: "default" | "quiet" | "danger"; disabled?: boolean }) {
  return <button type="button" className={"btn " + kind} onClick={onClick} disabled={disabled}>{children}</button>;
}

export function Swatches({ value, colours, onChange, label }: { value: string; colours: string[]; onChange: (v: string) => void; label: string }) {
  return (
    <div className="swatches" role="radiogroup" aria-label={label}>
      {colours.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value.toLowerCase() === c} aria-label={c} style={{ background: c }} onClick={() => onChange(c)} />
      ))}
    </div>
  );
}

export function Note({ children, tone }: { children: ReactNode; tone?: "warn" }) {
  return <p className={"note" + (tone ? " " + tone : "")}>{children}</p>;
}
