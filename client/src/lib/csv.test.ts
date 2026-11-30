import { describe, expect, it } from "vitest";
import { activitiesCsv, bodyCsv, mealsCsv, sessionsCsv } from "./actions";
import { isTimed } from "./exercises";
import type { AppState } from "./types";

describe("CSV exports", () => {
  it("workouts carry set type, extra parts, notes and seconds for timed exercises", () => {
    const state = { profile: { units: "lb" }, sessions: [{ id: "s", dayId: "d", dayName: "Upper", date: "2026-11-23", start: 1, end: 2, exercises: [
      { peId: "p", exId: "bench_press", originalExId: "bench_press", equivFactor: 1, targetWeight: 0, sets: [{ weight: 185, reps: 8, rir: 2, note: "paused, \"slow\"", ts: 0 }, { weight: 185, reps: 6, kind: "drop", parts: [{ weight: 135, reps: 8 }], ts: 0 }] },
      { peId: "q", exId: "farmers_carry", originalExId: "farmers_carry", equivFactor: 1, targetWeight: 0, sets: [{ weight: 100, reps: 45, ts: 0 }] },
    ] }] } as unknown as AppState;
    const lines = sessionsCsv(state, (id) => id, isTimed).split("\n");
    expect(lines[0]).toBe("date,session,exercise,set,weight_lb,reps,seconds,set_type,extra_reps,rir,quality,e1rm,note");
    expect(lines[1]).toBe('2026-11-23,Upper,bench_press,1,185,8,,,,2,,234,"paused, ""slow"""');
    expect(lines[2]).toContain(",drop,135x8,");
    expect(lines[3]).toBe("2026-11-23,Upper,farmers_carry,1,100,,45,,,,,,");
  });
  it("meals, body and activities", () => {
    const s = {
      profile: { units: "kg" },
      meals: [{ id: "m", date: "2026-11-23", time: new Date(2026, 10, 23, 8, 5).getTime(), name: "Oats, berries", cal: 512.4, p: 30, c: 70, f: 9 }],
      checkins: [{ date: "2026-11-23", bodyWeight: 82.4, sleepH: 7.5, soreness: {} }],
      activities: [{ id: "a", type: "run", date: "2026-11-23", start: 0, durationSec: 1830, distanceKm: 5 }],
    } as unknown as AppState;
    expect(mealsCsv(s).split("\n")[1]).toBe('2026-11-23,08:05,"Oats, berries",512,30,70,9');
    expect(bodyCsv(s).split("\n")[1]).toBe("2026-11-23,82.4,7.5,,,,,,,");
    expect(activitiesCsv(s).split("\n")[1]).toBe("2026-11-23,run,,30.5,5,,,");
  });
});
