// One exercise's history: trend, bests and the last sessions set by set (with notes). Opened from the logger.
import { useStore } from "@/lib/store";
import { e1rmSeries, fmtDate, fmtW } from "@/lib/engine";
import { EX, fmtReps, isTimed } from "@/lib/exercises";
import { fmtSet } from "./SetEditor";
import { Sheet } from "./ui";

function Trend({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const W = 300, H = 56, lo = Math.min(...points), hi = Math.max(...points), span = hi - lo || 1;
  const xy = points.map((v, i) => [(i / (points.length - 1)) * W, H - 6 - ((v - lo) / span) * (H - 12)] as const);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label="Trend over recent sessions" data-testid="chart-exercise-trend">
      <polyline points={xy.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--ink)" strokeWidth={2} />
      {xy.map(([x, y], i) => <rect key={i} x={x - 2.5} y={y - 2.5} width={5} height={5} fill={i === xy.length - 1 ? "var(--ink)" : "var(--page)"} stroke="var(--ink)" />)}
    </svg>
  );
}

export function ExerciseHistorySheet({ exId, onClose }: { exId: string; onClose: () => void }) {
  const { state, profile } = useStore();
  const ex = EX[exId];
  const timed = isTimed(exId);
  const done = state.sessions.filter((s) => s.end && s.exercises.some((l) => l.exId === exId && l.sets.length)).sort((a, b) => b.start - a.start);
  const series = timed
    ? [...done].reverse().map((s) => Math.max(...s.exercises.filter((l) => l.exId === exId).flatMap((l) => l.sets.map((x) => x.reps))))
    : e1rmSeries(state.sessions, exId).map((x) => x.e1rm);
  const recent = series.slice(-12);
  const best = series.length ? Math.max(...series) : null;
  return (
    <Sheet title={ex?.name ?? "Exercise"} onClose={onClose} testId="sheet-exercise-history">
      {!done.length ? <p className="empty text-sm">No history yet. Your sets show up here after you finish a workout with this exercise.</p> : (
        <>
          <div className="stat-grid cols-3">
            <div className="stat"><div className="label">Sessions</div><div className="v">{done.length}</div></div>
            <div className="stat"><div className="label">{timed ? "Longest" : "Best e1RM"}</div><div className="v">{best == null ? "—" : timed ? fmtReps(exId, best) : Math.round(best)}</div><div className="s">{timed ? "" : profile.units}</div></div>
            <div className="stat"><div className="label">Last</div><div className="v v-sm text-[15px]">{fmtDate(done[0].date, { month: "short", day: "numeric" })}</div></div>
          </div>
          {recent.length >= 2 && (
            <div className="card mt-3">
              <div className="label mb-1">{timed ? "Longest hold" : "Estimated 1-rep max"} · last {recent.length} sessions</div>
              <Trend points={recent} />
              <div className="flex justify-between mono text-[11px] muted"><span>{timed ? fmtReps(exId, recent[0]) : fmtW(Math.round(recent[0]))}</span><span>{timed ? fmtReps(exId, recent[recent.length - 1]) : fmtW(Math.round(recent[recent.length - 1]))}</span></div>
            </div>
          )}
          <div className="label mt-4 mb-1">Recent sessions</div>
          {done.slice(0, 8).map((s) => (
            <div key={s.id} className="rowline" style={{ display: "block", padding: "10px 0" }} data-testid={`history-session-${s.id}`}>
              <div className="flex justify-between text-[13px]"><b>{fmtDate(s.date, { weekday: "short", month: "short", day: "numeric" })}</b><span className="muted">{s.dayName}</span></div>
              {s.exercises.filter((l) => l.exId === exId).flatMap((l) => l.sets).map((x, i) => (
                <div key={i} className="text-[14px] mt-1">
                  <span className="muted mono" style={{ display: "inline-block", width: 22 }}>{i + 1}</span>
                  <span className="mono">{fmtSet(x, " × ", exId)}</span>
                  {x.rir != null && <span className="muted"> · {x.rir} RIR</span>}
                  {x.note && <span className="block text-[13px] muted" style={{ paddingLeft: 22 }}>“{x.note}”</span>}
                </div>
              ))}
            </div>
          ))}
        </>
      )}
    </Sheet>
  );
}
