import { InstallBanner } from "@/components/Install";
import { NotifNudge, useNotifNudgeVisible } from "@/components/Notifications";
import { useState } from "react";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { useUI } from "@/App";
import { YearPlanNote } from "@/components/YearPlan";
import { WeekOverviewCard } from "@/components/WeekOverview";
import { calTargetToday, newSession, prescriptionsFor, rebalanceNote, sessionSummary, useToday } from "@/lib/derived";
import { StartWorkoutSheet } from "@/components/StartWorkout";
import { TodayGoals } from "@/components/Goals";
import { addDays, dayForDate, fmtW, parseKey, proteinByDate, caloriesByDate, isCutting, rotationPosition } from "@/lib/engine";
import { EX, MUSCLE_LABEL, isTimed, newId } from "@/lib/exercises";
import { Bar } from "@/components/ui";
import { EngineHeader, Tag } from "@/components/riso";
import { ReadinessRing } from "@/components/ReadinessRing";
import { Info, Term } from "@/components/Term";
import { InboxButton } from "@/components/Inbox";
import type { Activity, Meal } from "@/lib/types";
import { ActivityRow, ActivitySheet } from "@/components/Activity";
import { CheckInPage } from "@/pages/CheckIn";

export function readinessColor(score: number | null) {
  if (score == null) return "var(--muted)";
  return score >= 75 ? "var(--lime)" : score >= 50 ? "var(--blue)" : "var(--orange)";
}

export function logFavorite(fav: { name: string; cal: number; p: number; c: number; f: number; items?: Meal["items"] }, date: string): Meal {
  return { id: newId("meal"), date, time: Date.now(), name: fav.name, cal: fav.cal, p: fav.p, c: fav.c, f: fav.f, ...(fav.items ? { items: fav.items } : {}) };
}

const EFFECT_HEADLINE = { normal: "Good to progress today", hold: "Hold your weights today", reduce: "Go lighter today: targets −10%" } as const;
/** Rough session length: ~2.5 min per working set plus a 5-min warm-up, rounded to 5. */
const estMinutes = (sets: number) => Math.max(10, Math.round((sets * 2.5 + 5) / 5) * 5);
const n = (x: number) => Math.round(x).toLocaleString();

export default function Today() {
  const { state, set, profile, targets } = useStore();
  const ui = useUI();
  const t = useToday();
  const cyclePos = state.program ? rotationPosition(state.program, state.sessions, t.today) : null;
  const nextUp = (() => {
    for (let i = 1; i <= 14; i++) { const d = dayForDate(state.program, addDays(t.today, i), state.sessions, t.today); if (d) return { day: d, inDays: i }; }
    return null;
  })();
  const notifNudge = useNotifNudgeVisible();
  const [why, setWhy] = useState(false);
  const [showList, setShowList] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [actOpen, setActOpen] = useState(false);
  const [startedCheckin, setStartedCheckin] = useState(false);
  const [editAct, setEditAct] = useState<Activity | null>(null);
  const u = profile.units;
  const r = t.readiness;
  const day = t.day;
  const rxs = day ? prescriptionsFor(state, day, r.score, t.inDeload, u) : [];
  const totalSets = rxs.reduce((a, x) => a + x.rx.sets, 0);
  const calBal = calTargetToday(state, targets, t.today);
  const calTarget = calBal.target;
  const calNote = rebalanceNote(calBal);
  const cal = caloriesByDate(state.meals)[t.today] ?? 0;
  const prot = proteinByDate(state.meals)[t.today] ?? 0;
  const doneSum = t.doneToday ? sessionSummary(state, t.doneToday) : null;
  const todayActs = (state.activities ?? []).filter((a) => a.date === t.today).sort((a, b) => a.start - b.start);

  const start = () => {
    if (!state.activeSession) {
      if (!day) return;
      set((s) => ({ ...s, activeSession: newSession(s, day, r.score, t.inDeload, u) }));
    }
    ui.setSub("train", "session");
    ui.setTab("train");
  };

  // One main action at a time: the check-in fills the tab until it's saved or skipped (unless a workout is already running).
  // After that, the readiness dial leads with the workout button right under it.
  const checkinFirst = !t.checkin && !state.activeSession;
  const skipped = !!t.checkin?.skipped;
  const heroStart = !!state.activeSession || (!!day && day.exercises.length > 0 && !t.doneToday);
  const workoutBtn = heroStart ? "btn-outline" : "btn-primary";
  // The dial takes most of the first screen: up to 280px, leaving room for the card padding on narrow phones.
  const dialSize = Math.max(200, Math.min(280, (typeof window === "undefined" ? 375 : window.innerWidth) - 110));

  // Header date, e.g. "Mon 30 Nov", from the same local date the check-in uses. Fixed English names so the format never varies by locale.
  const d = parseKey(t.today);
  const headerDate = `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]} ${d.getDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()]}`;
  const firstName = (profile.name ?? "").trim().split(/\s+/)[0];

  return (
    <div>
      <EngineHeader title={headerDate} testId="header-today"
        right={<><InboxButton /><button className="btn btn-sm btn-outline" onClick={() => ui.open("coach")} data-testid="button-open-coach">Coach</button></>}
        sub={state.program ? <span className="muted" data-testid="text-phase">Week {t.phase.week}</span> : undefined} />
      <div className="screen">
        {checkinFirst ? (startedCheckin ? <CheckInPage /> : (
          // Landing: a greeting and one button. The check-in opens from here.
          <section className="hello" data-testid="card-greeting">
            <h2 className="hello-title" data-testid="text-greeting">{firstName ? <>Hi <span>{firstName}</span>.<br /></> : null}How are you feeling today?</h2>
            <button className="btn btn-primary btn-lg btn-block" onClick={() => setStartedCheckin(true)} data-testid="button-start-checkin">Start check-in</button>
          </section>
        )) : <>
        <YearPlanNote />

        {/* 1. Readiness: the dial fills most of the first screen. Tap it for the breakdown. */}
        <section className="card readiness-hero" data-testid="card-readiness">
          <div className="flex justify-center">
            <ReadinessRing value={t.checkin ? r.score : null} size={dialSize} tag={false}
              lowConfidence={!skipped && r.score != null && r.confidence === "low"}
              onClick={t.checkin && r.score != null ? () => setWhy(!why) : undefined} expanded={why} />
          </div>
          <div className="text-center mt-4">
            <div className="label flex items-center justify-center"><Term k="readiness" /></div>
            <div className="font-bold text-[18px] leading-snug mt-0.5" data-testid="text-effect">
              {!t.checkin ? "No check-in yet today" : skipped ? "Skipped · holding weights" : r.score == null ? "Not enough check-in data" : EFFECT_HEADLINE[r.effect]}
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            {t.checkin && r.score != null && (
              <button className="btn btn-sm btn-ghost" style={{ paddingLeft: 0 }} onClick={() => setWhy(!why)} aria-expanded={why} data-testid="button-toggle-breakdown">
                {why ? <ChevronDown size={16} /> : <ChevronRight size={16} />} Why?
              </button>
            )}
            <div className="flex-1" />
            <button className="btn btn-sm btn-ghost" onClick={() => ui.open("checkin")} data-testid="button-open-checkin">{!t.checkin || skipped ? "Check in now" : "Edit check-in"}</button>
          </div>
          {why && t.checkin && r.score != null && (
            <div className="mt-2 pt-3" style={{ borderTop: "1px solid var(--line)" }} data-testid="panel-readiness-why">
              <p className="text-sm leading-snug" data-testid="text-readiness-reason">{r.reason}</p>
              {r.parts.length > 0 && <>
              <div className="flex items-center gap-1 mt-2"><Tag testId="text-confidence">Confidence: {r.confidence}</Tag><Info k="confidence" /></div>
              <div className="mt-3 stack" style={{ gap: 8 }}>
                {r.parts.map((p) => (
                  <div key={p.key} className="grid items-center gap-3" style={{ gridTemplateColumns: "1fr 90px 54px" }}>
                    <span className={`text-[13px] ${p.present ? "" : "faint"}`}>{p.label}</span>
                    <Bar pct={p.max ? (p.pts / p.max) * 100 : 0} />
                    <span className="mono text-xs text-right muted">{p.present ? `${Math.round(p.pts)}/${Math.round(p.max)}` : "n/a"}</span>
                  </div>
                ))}
                <p className="text-xs faint">Based on {r.parts.filter((p) => p.present).length} of {r.parts.length} inputs.{r.parts.some((p) => !p.present) ? " Missing ones are left out and the rest weighted up." : ""}</p>
              </div>
              </>}
            </div>
          )}
        </section>

        {/* The day's main action, right under the dial. */}
        {heroStart && day && (
          <div className="stack" style={{ gap: 4 }}>
            <button className="btn btn-primary btn-lg btn-block" onClick={start} data-testid="button-start-workout">
              {state.activeSession ? "Resume workout" : `Start workout: ${day.name}`}
            </button>
            {!state.activeSession && <button className="btn btn-sm btn-ghost btn-block" onClick={() => setStartOpen(true)} data-testid="button-start-different-today">Start a different workout</button>}
          </div>
        )}
        {heroStart && !day && state.activeSession && (
          <button className="btn btn-primary btn-lg btn-block" onClick={start} data-testid="button-start-workout">Resume workout</button>
        )}

        {/* 2. Alerts, only when they apply. */}
        {(t.deload.recommend && !t.inDeload) && (
          <section className="warn" data-testid="card-deload">
            <div className="inner">
              <div className="font-bold flex items-center">Time for a <Term k="deload">deload</Term></div>
              <p className="text-sm mt-1">{t.deload.reasons.join(" and ")}. One lighter week: 60% of your usual sets, same weights.</p>
              <button className="btn btn-sm mt-3" onClick={() => { set((s) => ({ ...s, program: s.program ? { ...s.program, deloadUntil: addDays(t.today, 6) } : s.program })); ui.toast("Deload week started"); }} data-testid="button-start-deload">Start deload week</button>
            </div>
          </section>
        )}
        {t.flags.length > 0 && (
          <section className="warn" data-testid="card-plateaus">
            <div className="inner">
              <div className="font-bold flex items-center"><Term k="plateau">{t.flags.every((f) => f.kind === "cut_dropping" || f.kind === "protein") && isCutting(state)
                ? (t.flags.length === 1 ? "1 lift is slipping" : `${t.flags.length} lifts are slipping`)
                : (t.flags.length === 1 ? "1 lift has stalled" : `${t.flags.length} lifts have stalled`)}</Term></div>
              {t.flags.map((f) => (
                <p key={f.exId} className="text-sm mt-1" data-testid={`card-plateau-${f.exId}`}><b>{EX[f.exId].name}.</b> {f.fix}</p>
              ))}
            </div>
          </section>
        )}

        {/* 3. Workout */}
        <div className="section-title"><h2>Workout</h2></div>
        {!state.program ? (
          <section className="card" data-testid="card-no-program">
            <p className="text-sm">No program yet.</p>
            <button className={`btn ${workoutBtn} btn-block mt-3`} onClick={() => { ui.setSub("train", "program"); ui.setTab("train"); }} data-testid="button-setup-program">Set up a program</button>
            <button className="btn btn-ghost btn-block mt-1" onClick={() => setStartOpen(true)} data-testid="button-start-empty-today">Or start an empty workout</button>
          </section>
        ) : doneSum && t.doneToday ? (
          <section className="card" data-testid="card-session-done">
            <div className="flex items-center justify-between"><span className="font-bold text-[17px]">{t.doneToday.dayName}</span><Tag>Done</Tag></div>
            <div className="stat-grid cols-3 mt-3">
              <div className="stat"><div className="label">Duration</div><div className="v">{doneSum.dur}<small className="text-sm">m</small></div></div>
              <div className="stat"><div className="label">Sets</div><div className="v">{doneSum.totalSets}</div></div>
              <div className="stat"><div className="label">PRs</div><div className="v">{doneSum.prs.length}</div></div>
            </div>
          </section>
        ) : day && day.exercises.length === 0 && !state.activeSession ? (
          <section className="card" data-testid="card-empty-day">
            <div className="font-bold text-[17px]">{day.name}</div>
            <p className="text-sm muted mt-1">No exercises yet. Add them once and every {day.name} after that is planned for you.</p>
            <button className={`btn ${workoutBtn} btn-lg btn-block mt-3`} onClick={() => { ui.setSub("train", "program"); ui.setTab("train"); }} data-testid="button-add-exercises-day">Add exercises to {day.name}</button>
            <button className="btn btn-sm btn-ghost btn-block mt-1" onClick={() => setStartOpen(true)} data-testid="button-start-empty-day">Or start an empty workout</button>
          </section>
        ) : day ? (
          <section className="card" data-testid="card-today-session">
            <div className="flex items-start justify-between gap-2">
              <div className="font-bold text-[17px]">{day.name}</div>
              {t.inDeload ? <Tag>Deload week</Tag> : cyclePos && <span className="label" data-testid="text-cycle-day">Day {cyclePos.slot} of {cyclePos.length}</span>}
            </div>
            <div className="text-sm muted mt-0.5 flex items-center flex-wrap">
              {rxs.length} exercises ·&nbsp;<Term k="workingSets">{totalSets} working sets</Term>&nbsp;· ~{estMinutes(totalSets)} min
            </div>
            {!t.checkin && <p className="text-[13px] faint mt-2">Check in first so the weights match how you feel today.</p>}
            <button className="btn btn-sm btn-ghost mt-2" style={{ paddingLeft: 0 }} onClick={() => setShowList(!showList)} aria-expanded={showList} data-testid="button-toggle-exercises">
              {showList ? <ChevronDown size={16} /> : <ChevronRight size={16} />} {showList ? "Hide exercises" : "See exercises"}
            </button>
            {showList && (
              <table className="labtable mt-1">
                <thead><tr><th><span className="flex items-center">Exercise · sets ·&nbsp;<Term k="rir" /></span></th><th className="r">Target</th></tr></thead>
                <tbody>
                  {rxs.map(({ pe, ex, rx }) => {
                    const hot = ex.primary.filter((m) => (t.fatigue[m] ?? 0) > 60);
                    return (
                      <tr key={pe.id} data-testid={`row-rx-${pe.id}`}>
                        <td>
                          <div className="font-semibold text-[14px]">{ex.name}</div>
                          <div className="text-[12px] muted flex items-center flex-wrap">{rx.sets} sets · {rx.rir} RIR{hot.length > 0 && <>&nbsp;· {MUSCLE_LABEL[hot[0]]} still {t.fatigue[hot[0]]}% fatigued</>}</div>
                        </td>
                        <td className="r font-bold" data-testid={`text-rx-${pe.id}`}>{`${rx.weight > 0 ? fmtW(rx.weight) : "BW"} × ${rx.repMin}–${rx.repMax}${isTimed(pe.exId) ? " s" : ""}`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        ) : (
          <section className="card" data-testid="card-rest-day">
            <div className="font-bold text-[17px]">Rest day</div>
            <p className="text-sm muted mt-1">Fatigue is clearing. Hitting your protein and sleep is today's training.</p>
            {nextUp && <p className="text-sm mt-1" data-testid="text-next-up">Next up: <b>{nextUp.day.name}</b> {nextUp.inDays === 1 ? "tomorrow" : `in ${nextUp.inDays} days`}</p>}
            {!state.activeSession && <button className="btn btn-outline btn-block mt-3" onClick={() => setStartOpen(true)} data-testid="button-train-anyway">Train anyway</button>}
          </section>
        )}
        {todayActs.map((a) => <ActivityRow key={a.id} a={a} showDate={false} onOpen={() => setEditAct(a)} />)}
        <button className="btn btn-sm btn-ghost btn-block" onClick={() => setActOpen(true)} data-testid="button-log-activity-today"><Plus size={14} /> Log a run, ride, class or WOD</button>
        {startOpen && <StartWorkoutSheet onClose={() => setStartOpen(false)} />}
        {(actOpen || editAct) && <ActivitySheet activity={editAct ?? undefined} onClose={() => { setActOpen(false); setEditAct(null); }} />}

        {/* 4. Goals: up to three, with progress. */}
        <TodayGoals />

        {/* 5. Fuel: one slim row; tap to log. */}
        <div className="section-title"><h2>Fuel</h2></div>
        <button className="card w-full text-left flex items-center gap-3" onClick={() => ui.open("nutrition")} data-testid="button-open-nutrition" aria-label="Log a meal">
          <div className="min0 flex-1 grid grid-cols-2 gap-4">
            <div data-testid="text-cal-today">
              <div className="label">Calories</div>
              <div className="text-[15px] whitespace-nowrap"><b className="mono">{n(cal)}</b><span className="muted"> / {n(calTarget)}</span></div>
              <div className="mt-1.5"><Bar pct={calTarget ? (cal / calTarget) * 100 : 0} over={cal > calTarget * 1.08} /></div>
              {calNote && <div className="text-[11px] faint mt-1" data-testid="text-cal-rebalance">{calNote}</div>}
            </div>
            <div data-testid="text-protein-today">
              <div className="label">Protein</div>
              <div className="text-[15px] whitespace-nowrap"><b className="mono">{n(prot)}</b><span className="muted"> / {n(targets.protein)} g</span></div>
              <div className="mt-1.5"><Bar pct={targets.protein ? (prot / targets.protein) * 100 : 0} /></div>
            </div>
          </div>
          <span className="icon-btn" aria-hidden style={{ width: 40, height: 40 }}><Plus size={18} /></span>
        </button>

        <WeekOverviewCard today={t.today} />

        {/* Setup nudges: at most one, at the bottom so they never push the day down. */}
        <div className="mt-6">{notifNudge ? <NotifNudge onOpenSettings={() => ui.setTab("profile")} /> : <InstallBanner />}</div>
        </>}
      </div>
    </div>
  );
}
