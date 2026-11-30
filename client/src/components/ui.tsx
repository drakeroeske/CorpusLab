import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import type * as React from "react";
import { Minus, Plus, X } from "lucide-react";
import { BRAND_BLACK, BRAND_PINK, WORDMARK_LETTERS, WORDMARK_SQUARE, WORDMARK_VIEWBOX } from "@/lib/brand";

// Sheets can stack (e.g. the exercise picker opens the New exercise form). Count them so page scrolling
// only unlocks when the last one closes, no matter which order they unmount in.
let openSheets = 0;
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Sheet({ title, onClose, children, full, right, testId }: { title: ReactNode; onClose: () => void; children: ReactNode; full?: boolean; right?: ReactNode; testId?: string }) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const [entering, setEntering] = useState(true);
  // Mount off-screen, then drop the class after a frame so the transform transition runs.
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setEntering(false))); return () => cancelAnimationFrame(id); }, []);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Play the exit (slide down + backdrop fade), then unmount via the parent's onClose.
  const close = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    const el = sheetRef.current;
    if (el) { el.style.transform = ""; }
    if (overlayRef.current) overlayRef.current.style.backgroundColor = "";
    window.setTimeout(() => onCloseRef.current(), reducedMotion() ? 200 : 260);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    openSheets++;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      openSheets = Math.max(0, openSheets - 1);
      if (openSheets === 0) document.body.style.overflow = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Drag the header down to dismiss: tracks the finger 1:1, rubber-bands upward, and flings shut on velocity.
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (full || closingRef.current || (e.target as HTMLElement).closest("button, a, input, select, textarea")) return;
    drag.current = { y: e.clientY, t: performance.now(), dy: 0 };
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    sheetRef.current?.classList.add("dragging");
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current, el = sheetRef.current;
    if (!d || !el) return;
    const raw = e.clientY - d.y;
    const dy = raw >= 0 ? raw : -Math.sqrt(-raw) * 3; // rising friction past the top
    d.dy = raw;
    el.style.transform = `translateY(${dy}px)`;
    const p = Math.max(0, Math.min(1, raw / el.offsetHeight));
    if (overlayRef.current) overlayRef.current.style.backgroundColor = `rgba(17,17,17,${0.4 * (1 - p)})`;
  };
  const onPointerUp = () => {
    const d = drag.current, el = sheetRef.current;
    drag.current = null;
    if (!d || !el) return;
    el.classList.remove("dragging");
    const v = d.dy / Math.max(1, performance.now() - d.t);
    if (d.dy > el.offsetHeight * 0.3 || (d.dy > 10 && v > 0.11)) close();
    else { el.style.transform = ""; if (overlayRef.current) overlayRef.current.style.backgroundColor = ""; }
  };

  return (
    <div ref={overlayRef} className={`overlay ${entering ? "entering" : ""} ${closing ? "closing" : ""}`} onClick={close} role="dialog" aria-modal="true" data-testid={testId}>
      <div ref={sheetRef} className={`sheet ${full ? "full" : ""} ${entering ? "entering" : ""} ${closing ? "closing" : ""}`} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <h3>{title}</h3>
          {right}
          <button className="icon-btn" onClick={close} aria-label="Close" data-testid="button-close-sheet"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Seg<T extends string | number>({ options, value, onChange, className = "", testId }: { options: { v: T; l: ReactNode }[]; value: T | null | undefined; onChange: (v: T) => void; className?: string; testId?: string }) {
  return (
    <div className={`seg ${className}`} role="group" data-testid={testId}>
      {options.map((o) => (
        <button key={String(o.v)} type="button" aria-pressed={value === o.v ? "true" : "false"} onClick={() => onChange(o.v)} data-testid={testId ? `${testId}-${o.v}` : undefined}>{o.l}</button>
      ))}
    </div>
  );
}

/** Number text box that can be cleared while typing. Commits valid numbers as you type, restores on blur if left empty. */
export function NumInput({ value, onChange, min = -Infinity, max = Infinity, decimals = 2, integer = false, allowEmpty = false, className = "input mono", ...rest }:
  { value: number | null | undefined; onChange: (v: number | null) => void; min?: number; max?: number; decimals?: number; integer?: boolean; allowEmpty?: boolean; className?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "min" | "max">) {
  const show = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(v) ? "" : String(v));
  const [txt, setTxt] = useState(show(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setTxt(show(value)); }, [value]);
  const parse = (t: string) => { const n = integer ? parseInt(t, 10) : parseFloat(t.replace(",", ".")); return Number.isNaN(n) ? null : Math.round(n * 10 ** decimals) / 10 ** decimals; };
  return (
    <input {...rest} className={className} type="text" inputMode={integer ? "numeric" : "decimal"} value={txt}
      onFocus={(e) => { focused.current = true; e.target.select(); rest.onFocus?.(e); }}
      onChange={(e) => {
        const t = e.target.value.replace(integer ? /[^0-9]/g : /[^0-9.,]/g, "");
        setTxt(t);
        if (t === "") { if (allowEmpty) onChange(null); return; }
        const n = parse(t);
        if (n !== null && n >= min && n <= max) onChange(n);
      }}
      onBlur={(e) => {
        focused.current = false;
        const n = parse(txt);
        if (n === null) { if (allowEmpty && txt === "") { onChange(null); setTxt(""); } else setTxt(show(value)); }
        else { const c = Math.min(max, Math.max(min, n)); onChange(c); setTxt(show(c)); }
        rest.onBlur?.(e);
      }} />
  );
}

export function Stepper({ value, onChange, step = 1, min = 0, max = 9999, unit, testId, decimals = 1 }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; unit?: string; testId?: string; decimals?: number }) {
  const f = (x: number) => Math.round(x * 10 ** decimals) / 10 ** decimals;
  return (
    <div className="stepper" data-testid={testId}>
      <button type="button" aria-label="Decrease" onClick={() => onChange(f(Math.max(min, value - step)))} data-testid={testId ? `${testId}-minus` : undefined}><Minus size={18} /></button>
      <div className="flex flex-col items-center justify-center min0">
        <NumInput className="" value={value} min={min} max={max} decimals={decimals} integer={decimals === 0} aria-label={unit ?? "value"}
          onChange={(v) => v !== null && onChange(v)} data-testid={testId ? `${testId}-input` : undefined} />
        {unit && <span className="unit -mt-1">{unit}</span>}
      </div>
      <button type="button" aria-label="Increase" onClick={() => onChange(f(Math.min(max, value + step)))} data-testid={testId ? `${testId}-plus` : undefined}><Plus size={18} /></button>
    </div>
  );
}

export function Ring({ value, max, size = 92, stroke = 7, color = "currentColor", children, over }: { value: number; max: number; size?: number; stroke?: number; color?: string; children?: ReactNode; over?: boolean }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  void color;
  return (
    <div style={{ width: size, height: size, position: "relative" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={1} strokeDasharray="2 3" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="butt"
          strokeDasharray={over ? `3 3` : `${c * pct} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke-dasharray 600ms cubic-bezier(0.23, 1, 0.32, 1)" }} />
        {over && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} strokeDasharray={`${c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} opacity="0.35" />}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>{children}</div>
    </div>
  );
}

export function Bar({ pct, color, over, tone }: { pct: number; color?: string; over?: boolean; tone?: "low" | "high" }) {
  void color;
  return <div className={`bar ${tone ? `vol-${tone}` : over || pct > 110 ? "over" : ""}`}><i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>;
}

export function Toast({ msg }: { msg: string | null }) {
  // Keep the last message on screen while it fades out, instead of unmounting mid-frame.
  const [last, setLast] = useState(msg);
  useEffect(() => { if (msg) setLast(msg); }, [msg]);
  return <div className="toast" role="status" aria-live="polite" data-open={msg ? "true" : "false"} data-testid={msg ? "toast" : undefined}>{msg ?? last}</div>;
}

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 2200); return () => clearTimeout(t); }, [msg]);
  return { msg, show: setMsg };
}

export const initials = (name: string) => name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "ME";

/* ---------------- charts ---------------- */
export interface Series { points: { x: number; y: number }[]; color: string; dashed?: boolean; width?: number; dots?: boolean; area?: boolean }

export function LineChart({ series, height = 150, xLabels, yFmt = (v: number) => String(Math.round(v)), band, testId, yPad = 0.08, markers }: {
  series: Series[]; height?: number; xLabels?: { x: number; label: string }[]; yFmt?: (v: number) => string;
  band?: { y0: number; y1: number }; testId?: string; yPad?: number; markers?: { x: number; y: number; label?: string; color?: string }[];
}) {
  const W = 340, H = height, L = 34, Rr = 8, T = 10, B = 20;
  const all = series.flatMap((s) => s.points).concat(markers ?? []);
  if (!all.length) return <div className="empty" style={{ height }}>No data yet</div>;
  let ymin = Math.min(...all.map((p) => p.y)), ymax = Math.max(...all.map((p) => p.y));
  if (band) { ymin = Math.min(ymin, band.y0); ymax = Math.max(ymax, band.y1); }
  const span = ymax - ymin || Math.max(1, Math.abs(ymax) * 0.1);
  ymin -= span * yPad; ymax += span * yPad;
  const xmin = Math.min(...all.map((p) => p.x)), xmax = Math.max(...all.map((p) => p.x));
  const xs = (x: number) => L + ((x - xmin) / (xmax - xmin || 1)) * (W - L - Rr);
  const ys = (y: number) => T + (1 - (y - ymin) / (ymax - ymin)) * (H - T - B);
  const ticks = [0, 0.5, 1].map((t) => ymin + (ymax - ymin) * t);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" style={{ display: "block", overflow: "visible" }} data-testid={testId} role="img">
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={L} x2={W - Rr} y1={ys(t)} y2={ys(t)} stroke="var(--ink)" strokeWidth="1" strokeDasharray="3 3" opacity="0.35" vectorEffect="non-scaling-stroke" />
          <text x={L - 6} y={ys(t) + 3} textAnchor="end" fontSize="9" fill="var(--ink)" style={{ fontFamily: "var(--font-mono)", fontVariantNumeric: "tabular-nums" }} fontWeight="700">{yFmt(t)}</text>
        </g>
      ))}
      {band && <rect x={L} width={W - L - Rr} y={ys(band.y1)} height={Math.max(0, ys(band.y0) - ys(band.y1))} fill="var(--ink)" opacity="0.08" />}
      {series.map((s, i) => {
        if (!s.points.length) return null;
        const d = s.points.map((p, j) => `${j ? "L" : "M"}${xs(p.x).toFixed(1)},${ys(p.y).toFixed(1)}`).join(" ");
        return (
          <g key={i}>
            {s.area && <path d={`${d} L${xs(s.points[s.points.length - 1].x)},${H - B} L${xs(s.points[0].x)},${H - B} Z`} fill="var(--ink)" opacity="0.08" />}
            <path d={d} fill="none" stroke="var(--ink)" strokeWidth={s.width ?? 1.6} strokeDasharray={s.dashed ? "4 4" : undefined} opacity={s.dashed ? 0.6 : 1} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            {s.dots && s.points.map((p, j) => <rect key={j} x={xs(p.x) - 2.5} y={ys(p.y) - 2.5} width="5" height="5" fill="var(--page)" stroke="var(--ink)" strokeWidth="1.5" />)}
          </g>
        );
      })}
      {markers?.map((m, i) => (
        <g key={i}>
          <rect x={xs(m.x) - 4} y={ys(m.y) - 4} width="8" height="8" fill="var(--signal)" stroke="var(--ink)" strokeWidth="1.5" />
          {m.label && <text x={xs(m.x) - 6} y={ys(m.y) - 8} textAnchor="end" fontSize="9" fill="var(--ink)" style={{ fontFamily: "var(--font-mono)", fontVariantNumeric: "tabular-nums" }} fontWeight="700">{m.label}</text>}
        </g>
      ))}
      {xLabels?.map((l, i) => <text key={i} x={xs(l.x)} y={H - 4} textAnchor={i === 0 ? "start" : i === xLabels.length - 1 ? "end" : "middle"} fontSize="9" fill="var(--ink)" style={{ fontFamily: "var(--font-mono)", fontVariantNumeric: "tabular-nums" }} fontWeight="700">{l.label}</text>)}
    </svg>
  );
}

export function Spark({ values, width = 72, height = 22, color = "currentColor" }: { values: number[]; width?: number; height?: number; color?: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values), sp = max - min || 1;
  const d = values.map((v, i) => `${i ? "L" : "M"}${((i / (values.length - 1)) * width).toFixed(1)},${(height - 2 - ((v - min) / sp) * (height - 4)).toFixed(1)}`).join(" ");
  return <svg width={width} height={height} aria-hidden><path d={d} fill="none" stroke={color} strokeWidth="1.5" /></svg>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty text-sm">{children}</div>;
}

export function Wordmark({ size = 22 }: { size?: number }) {
  return (
    <svg role="img" aria-label="Corpus" data-testid="wordmark" viewBox={`0 0 ${WORDMARK_VIEWBOX.w} ${WORDMARK_VIEWBOX.h}`} height={size * 1.25} width={(size * 1.25 * WORDMARK_VIEWBOX.w) / WORDMARK_VIEWBOX.h} style={{ display: "block" }}>
      <path d={WORDMARK_SQUARE} fill={BRAND_PINK} />
      {WORDMARK_LETTERS.map((d, i) => <path key={i} d={d} fill={BRAND_BLACK} />)}
    </svg>
  );
}
