import { describe, expect, it } from "vitest";
import { uniqueProgramIds, upgradeState } from "./empty";
import { newSession, sessionStale } from "./derived";
import type { Program, ProgramDay } from "./types";

const day = (id: string, name: string, exIds: string[], peIds = exIds.map((x) => "pe_" + x)): ProgramDay => ({
  id, name, weekdays: [], exercises: exIds.map((exId, i) => ({ id: peIds[i], exId, sets: 3, repMin: 6, repMax: 10, startWeight: 100, increment: 5, style: "double", technique: null })),
});

describe("starting a day other than today's", () => {
  it("gives two days that shared an id their own ids, so Chest A can't open Back's exercises", () => {
    const broken: Program = { name: "Bro split", startDate: "2026-11-01", days: [day("d1", "Back", ["barbell_row", "pullup"]), day("d1", "Chest A", ["bench_press", "cable_fly"])] };
    const state = upgradeState({ version: 4, program: broken });
    const [back, chest] = state.program!.days;
    expect(back.id).toBe("d1");                 // the first keeps its id (and history)
    expect(chest.id).not.toBe("d1");
    const s = newSession(state, chest, null, false, "lb");
    expect(s.exercises.map((l) => l.exId)).toEqual(["bench_press", "cable_fly"]);
    const found = state.program!.days.find((d) => d.id === s.dayId)!;
    expect(found.name).toBe("Chest A");
    expect(sessionStale(s, found)).toBe(false);
  });
  it("also splits exercise slots that share an id, and leaves healthy programs untouched", () => {
    const p: Program = { name: "P", startDate: "2026-11-01", days: [day("a", "A", ["bench_press"], ["x"]), day("b", "B", ["back_squat"], ["x"])] };
    const fixed = uniqueProgramIds(p)!;
    expect(fixed.days[0].exercises[0].id).toBe("x");
    expect(fixed.days[1].exercises[0].id).not.toBe("x");
    const ok: Program = { name: "P", startDate: "2026-11-01", days: [day("a", "A", ["bench_press"])] };
    expect(uniqueProgramIds(ok)).toBe(ok);
  });
});
