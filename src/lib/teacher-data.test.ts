import { describe, expect, it } from "vitest";
import { buildTeacherView, type TeacherRaw } from "./teacher-data";

const NOW = new Date("2026-12-01T12:00:00Z");
const person = (id: string, name: string, last: string | null) => ({ id, display_name: name, coins: 0, streak_days: 0, last_play_date: last, age_band: null, track: null });
const prog = (student_id: string, level: number, challenge: number, stars: number, completed_at: string) => ({ student_id, level, challenge, stars, attempts: 1, best_blocks: 3, completed_at });

const raw: TeacherRaw = {
  classes: [{ id: "c1", name: "1A", join_code: "AAAA" }, { id: "c2", name: "2B", join_code: "BBBB" }],
  members: [
    { classroom_id: "c1", student_id: "ana" }, { classroom_id: "c1", student_id: "luis" },
    { classroom_id: "c2", student_id: "luis" }, { classroom_id: "c2", student_id: "eva" },
  ],
  people: [person("ana", "Ana", "2026-11-30"), person("luis", "Luis", "2026-10-01"), person("eva", "Eva", null)],
  progress: [prog("ana", 1, 1, 3, "2026-11-30T10:00:00Z"), prog("ana", 1, 2, 2, "2026-11-30T10:05:00Z"), prog("luis", 1, 1, 1, "2026-10-01T10:00:00Z")],
  attempts: [{ student_id: "luis", level: 1, challenge: 2, failures: 5, last_attempt_at: "2026-10-02T10:00:00Z" }],
};

describe("vista del docente", () => {
  const v = buildTeacherView(raw, NOW);

  it("un informe por clase, con los alumnos de esa clase", () => {
    expect(v.classes.map((c) => [c.cls.name, c.rows.map((r) => r.name)])).toEqual([["1A", ["Ana", "Luis"]], ["2B", ["Eva", "Luis"]]]);
    expect(v.classes[0].summary.students).toBe(2);
  });

  it("la lista general no repite a un alumno que está en dos clases", () => {
    expect(v.students.map((s) => s.name).sort()).toEqual(["Ana", "Eva", "Luis"]);
    expect(v.students.find((s) => s.name === "Luis")?.className).toBe("1A");
  });

  it("totales: activos esta semana y quienes necesitan apoyo", () => {
    expect(v.totals).toMatchObject({ classes: 2, students: 3, activeWeek: 1 });
    expect(v.totals.needHelp).toBe(1); // Luis: atascado en 1-2
    expect(v.students.find((s) => s.name === "Luis")?.help).toMatch(/Atascado/);
    expect(v.students.find((s) => s.name === "Eva")?.started).toBe(false);
  });

  it("sin clases no hay nada y no falla", () => {
    const empty = buildTeacherView({ classes: [], members: [], people: [], progress: [], attempts: [] }, NOW);
    expect(empty.totals).toEqual({ classes: 0, students: 0, activeWeek: 0, needHelp: 0 });
  });
});
