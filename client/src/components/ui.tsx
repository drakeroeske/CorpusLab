import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import type * as React from "react";
import { Minus, Plus, X } from "lucide-react";
import { BRAND_BLACK, BRAND_PINK, WORDMARK_LETTERS, WORDMARK_SQUARE, WORDMARK_VIEWBOX } from "@/lib/brand";

// Sheets can stack (e.g. the exercise picker opens the New exercise form). Keep them in order so page
// scrolling only unlocks when the last one closes, and Escape closes only the top one.
const sheetStack: symbol[] = [];
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const SCRIM = 0.4;

/**
 * A damped spring (Apple's "damping ratio + response" model). Starts from the current on-screen value and
 * the given velocity, so it can take over mid-drag or mid-flight without a jump. Returns a cancel function.
 */
function springTo(from: number, to: number, v0: number, { response = 0.4, damping = 1 }: { response?: number; damping?: number },
  onFrame: (x: number, v: number) => void, onDone?: () => void) {
  const k = (2 * Math.PI / response) ** 2, c = (4 * Math.PI * damping) / response;
  let x = from, v = v0, last = performance.now(), raf = 0;
  const step = (now: number) => {
    const dt = Math.min(0.032, (now - last) / 1000); last = now;
    for (let i = 0; i < 4; i++) { const h = dt / 4, a = -k * (x - to) - c * v; v += a * h; x += v * h; }
    if (Math.abs(x - to) < 0.4 && Math.abs(v) < 8) { onFrame(to, 0); onDone?.(); return; }
    onFrame(x, v);
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}
/** Where a flick would come to rest (UIScrollView-style deceleration). */
const project = (v: number, d = 0.998) => ((v / 1000) * d) / (1 - d);
/** Progressive resistance past an edge. */
const rubber = (o: number, dim: number, c = 0.55) => (o * dim * c) / (dim + c * Math.abs(o));

export function Sheet({ title, onClose, children, full, right, testId }: { title: ReactNode; onClose: () => void; children: ReactNode; full?: boolean; right?: ReactNode; testId?: string }) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const reduced = useRef(reducedMotion()).current;
  // Reduced motion keeps the CSS fade (entering/closing classes); otherwise the spring drives transform and scrim.
  const [entering, setEntering] = useState(reduced);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const pos = useRef({ y: 0, v: 0, h: 1 });
  const stopSpring = useRef<() => void>(() => {});

  const paint = (y: number) => {
    const el = sheetRef.current, ov = overlayRef.current;
    pos.current.y = y;
    if (el) el.style.transform = `translate3d(0, ${y}px, 0)`;
    if (ov) ov.style.backgroundColor = `rgba(17,17,17,${(SCRIM * Math.max(0, Math.min(1, 1 - y / pos.current.h))).toFixed(3)})`;
  };
  const animate = (to: number, v: number, opts: { response?: number; damping?: number }, done?: () => void) => {
    stopSpring.current();
    stopSpring.current = springTo(pos.current.y, to, v, opts, (x, vv) => { pos.current.v = vv; paint(x); }, done);
  };

  // Open: start one sheet-height down and spring up (critically damped: no bounce on a tap).
  // Layout effect, so the first painted frame is already off-screen (no flash at the final position).
  useLayoutEffect(() => {
    const el = sheetRef.current;
    if (reduced) { const id = requestAnimationFrame(() => requestAnimationFrame(() => setEntering(false))); return () => cancelAnimationFrame(id); }
    if (!el) return;
    pos.current.h = el.offsetHeight || window.innerHeight;
    paint(pos.current.h);
    animate(0, 0, { response: 0.42, damping: 1 });
    return () => stopSpring.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close: carry the release velocity into the exit, then unmount via the parent's onClose.
  const close = (velocity = 0) => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (reduced) { setClosing(true); window.setTimeout(() => onCloseRef.current(), 200); return; }
    if (overlayRef.current) overlayRef.current.style.pointerEvents = "none";
    animate(pos.current.h, velocity, { response: 0.34, damping: 1 }, () => onCloseRef.current());
  };

  useEffect(() => {
    const me = Symbol("sheet");
    sheetStack.push(me);
    const opener = document.activeElement as HTMLElement | null;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && sheetStack[sheetStack.length - 1] === me) close(); };
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    sheetRef.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("keydown", k);
      const i = sheetStack.indexOf(me); if (i >= 0) sheetStack.splice(i, 1);
      if (sheetStack.length === 0) document.body.style.overflow = "";
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Drag the header: follows the finger 1:1 from where it was grabbed (even mid-animation), rubber-bands upward,
  // and on release projects the flick's momentum to decide between closing and snapping back.
  const drag = useRef<{ start: number; hist: [number, number][] } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (full || reduced || closingRef.current || (e.target as HTMLElement).closest("button, a, input, select, textarea")) return;
    stopSpring.current();
    pos.current.h = sheetRef.current?.offsetHeight || pos.current.h;
    drag.current = { start: e.clientY - Math.max(0, pos.current.y), hist: [[e.clientY, performance.now()]] };
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    sheetRef.current?.classList.add("dragging");
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const raw = e.clientY - d.start;
    paint(raw >= 0 ? raw : -rubber(-raw, pos.current.h));
    d.hist.push([e.clientY, performance.now()]);
    if (d.hist.length > 6) d.hist.shift();
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    sheetRef.current?.classList.remove("dragging");
    const a = d.hist[0], b = d.hist[d.hist.length - 1];
    // px/s over the last few moves; a pause before letting go means no fling.
    const v = performance.now() - b[1] > 80 ? 0 : ((b[0] - a[0]) / Math.max(1, b[1] - a[1])) * 1000;
    const y = pos.current.y, h = pos.current.h;
    if (y > 0 && (y > h * 0.3 || y + project(v) > h * 0.5)) close(v);
    else animate(0, v, { response: 0.36, damping: Math.abs(v) > 400 ? 0.82 : 1 }); // a little bounce only after a real flick
  };

  return (
    <div ref={overlayRef} className={`overlay ${reduced ? "" : "js"} ${entering ? "entering" : ""} ${closing ? "closing" : ""}`} onClick={() => close()} role="dialog" aria-modal="true" data-testid={testId}>
      <div ref={sheetRef} tabIndex={-1} className={`sheet ${reduced ? "" : "js"} ${full ? "full" : ""} ${entering ? "entering" : ""} ${closing ? "closing" : ""}`} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          {!full && <span className="sheet-grab" aria-hidden="true" />}
          <h3>{title}</h3>
          {right}
          <button className="icon-btn" onClick={() => close()} aria-label="Close" data-testid="button-close-sheet"><X size={18} /></button>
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
