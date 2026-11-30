import type { AppState, Program, Units } from "./types";
import { LB_PER_KG, roundTo } from "./engine";

const incMap: Record<Units, Record<number, number>> = {
  kg: { 2.5: 1.25, 5: 2.5, 10: 5, 20: 10 },
  lb: { 1.25: 2.5, 2: 5, 2.5: 5, 5: 10, 10: 20 },
};

export function convertProgram(p: Program, from: Units, to: Units): Program {
  if (from === to) return p;
  const f = to === "kg" ? 1 / LB_PER_KG : LB_PER_KG;
  return {
    ...p,
    days: p.days.map((d) => ({
      ...d,
      exercises: d.exercises.map((e) => {
        const inc = incMap[to][e.increment] ?? roundTo(e.increment * f, 0.25);
        return { ...e, increment: inc, startWeight: roundTo(e.startWeight * f, inc) };
      }),
    })),
  };
}

/** Convert every stored weight & length when the user switches units */
export function convertUnits(s: AppState, to: Units): AppState {
  const from = s.profile?.units ?? "lb";
  if (from === to || !s.profile) return s;
  const f = to === "kg" ? 1 / LB_PER_KG : LB_PER_KG;
  const len = to === "kg" ? 2.54 : 1 / 2.54; // inches <-> cm for measurements
  const w = (x: number) => Math.round(x * f * 2) / 2;
  const w1 = (x: number) => Math.round(x * f * 10) / 10;
  // A set's drop-set / rest-pause parts carry weights too.
  const convSet = <T extends { weight: number; parts?: { weight: number; reps: number }[] }>(st: T): T => ({ ...st, weight: w(st.weight), ...(st.parts ? { parts: st.parts.map((p) => ({ ...p, weight: w(p.weight) })) } : {}) });
  const l = (x?: number | null) => (x == null ? x : Math.round(x * len * 10) / 10);
  return {
    ...s,
    profile: { ...s.profile, units: to, bodyWeight: w1(s.profile.bodyWeight), barWeight: to === "kg" ? 20 : 45 },
    program: s.program ? convertProgram(s.program, from, to) : s.program,
    sessions: s.sessions.map((x) => ({ ...x, exercises: x.exercises.map((e) => ({ ...e, targetWeight: w(e.targetWeight), sets: e.sets.map(convSet) })) })),
    activeSession: s.activeSession ? { ...s.activeSession, exercises: s.activeSession.exercises.map((e) => ({ ...e, targetWeight: w(e.targetWeight), sets: e.sets.map(convSet) })) } : null,
    checkins: s.checkins.map((c) => ({ ...c, bodyWeight: c.bodyWeight != null ? w1(c.bodyWeight) : c.bodyWeight })),
    measurements: s.measurements.map((m) => ({ ...m, waist: l(m.waist), chest: l(m.chest), arms: l(m.arms), thighs: l(m.thighs) })),
    goals: s.goals?.map((g) => (g.kind === "bodyweight" ? { ...g, start: w1(g.start), target: w1(g.target) } : g.kind === "lift" ? { ...g, weight: w(g.weight), startE1rm: w1(g.startE1rm) } : g)),
    feed: s.feed.map((p) => (p.author === "me" ? { ...p, topSets: p.topSets.map((t) => ({ ...t, weight: w(t.weight), units: to })) } : p)),
  };
}

export function downloadText(name: string, text: string, mime = "application/json") {
  try {
    const url = "data:" + mime + ";charset=utf-8," + encodeURIComponent(text);
    const a = document.createElement("a");
    a.href = url; a.download = name; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
    return true;
  } catch { return false; }
}

export function downloadDataUrl(name: string, dataUrl: string) {
  try {
    const a = document.createElement("a");
    a.href = dataUrl; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    return true;
  } catch { return false; }
}


/** Save a file via the share sheet when available (iPhone: "Save to Files"), otherwise download it. */
export async function shareOrDownload(name: string, text: string, mime = "application/json"): Promise<"shared" | "downloaded" | "failed"> {
  try {
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (typeof File !== "undefined" && nav.share && nav.canShare) {
      const file = new File([text], name, { type: mime });
      if (nav.canShare({ files: [file] })) { await nav.share({ files: [file], title: name }); return "shared"; }
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") return "failed";
  }
  return downloadText(name, text, mime) ? "downloaded" : "failed";
}

/** Every logged set as a spreadsheet-friendly CSV. */
const csvEsc = (v: unknown) => { const t = String(v ?? ""); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(csvEsc).join(",")).join("\n");
const opt = (v: number | null | undefined) => (v == null ? "" : String(v));

/** One row per set. Timed exercises put seconds in the seconds column and leave reps/e1RM blank. */
export function sessionsCsv(state: Pick<AppState, "sessions" | "profile">, exName: (id: string) => string, isTimedEx: (id: string) => boolean = () => false): string {
  const rows: unknown[][] = [["date", "session", "exercise", "set", `weight_${state.profile?.units ?? "lb"}`, "reps", "seconds", "set_type", "extra_reps", "rir", "quality", "e1rm", "note"]];
  for (const s of [...state.sessions].filter((x) => x.end).sort((a, b) => a.start - b.start)) {
    for (const l of s.exercises) l.sets.forEach((st, i) => {
      const timed = isTimedEx(l.exId);
      const e1 = !timed && st.reps > 0 ? Math.round(st.weight * (1 + st.reps / 30)) : "";
      rows.push([s.date, s.dayName, exName(l.exId), i + 1, st.weight, timed ? "" : st.reps, timed ? st.reps : "", st.kind ?? "", (st.parts ?? []).map((p) => `${p.weight}x${p.reps}`).join(" "), opt(st.rir), opt(st.quality), e1, st.note ?? ""]);
    });
  }
  return toCsv(rows);
}

export function mealsCsv(state: Pick<AppState, "meals">): string {
  const rows: unknown[][] = [["date", "time", "meal", "calories", "protein_g", "carbs_g", "fat_g"]];
  for (const m of [...state.meals].sort((a, b) => a.time - b.time)) {
    const t = new Date(m.time);
    rows.push([m.date, `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`, m.name, Math.round(m.cal), Math.round(m.p), Math.round(m.c), Math.round(m.f)]);
  }
  return toCsv(rows);
}

/** Daily check-ins: bodyweight, sleep, recovery numbers, steps. */
export function bodyCsv(state: Pick<AppState, "checkins" | "profile">): string {
  const rows: unknown[][] = [["date", `bodyweight_${state.profile?.units ?? "lb"}`, "sleep_h", "sleep_quality", "hrv", "resting_hr", "energy", "stress", "steps", "notes"]];
  for (const c of [...state.checkins].sort((a, b) => a.date.localeCompare(b.date))) rows.push([c.date, opt(c.bodyWeight), opt(c.sleepH), opt(c.sleepQ), opt(c.hrv), opt(c.rhr), opt(c.energy), opt(c.stress), opt(c.steps), c.notes ?? ""]);
  return toCsv(rows);
}

export function activitiesCsv(state: Pick<AppState, "activities">): string {
  const rows: unknown[][] = [["date", "type", "name", "minutes", "distance_km", "effort_1_10", "avg_hr", "notes"]];
  for (const a of [...(state.activities ?? [])].sort((x, y) => x.start - y.start)) rows.push([a.date, a.type, a.name ?? "", Math.round(a.durationSec / 6) / 10, opt(a.distanceKm), opt(a.rpe), opt(a.avgHr), a.notes ?? ""]);
  return toCsv(rows);
}
