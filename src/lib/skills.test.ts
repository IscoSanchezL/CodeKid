import { describe, expect, it } from "vitest";
import { summarizeChild, worldSkills } from "./skills";

describe("aprendizajes por mundo", () => {
  it("sin progreso: nada empezado y mundo actual = 1", () => {
    const s = summarizeChild([]);
    expect(s).toMatchObject({ stars: 0, started: false, currentWorld: 1, mastered: [], growing: [], lastActivity: null });
    expect(s.maxStars).toBe(150);
  });

  it("un mundo se domina con 11 estrellas; con menos está «en camino»", () => {
    const rows = [
      { level: 1, stars: 3 }, { level: 1, stars: 3 }, { level: 1, stars: 3 }, { level: 1, stars: 2 }, // 11
      { level: 2, stars: 2 }, // 2
    ];
    const sk = worldSkills(rows);
    expect(sk[0].mastery).toBe("mastered");
    expect(sk[1].mastery).toBe("growing");
    expect(sk[2].mastery).toBe("new");
    const s = summarizeChild(rows);
    expect(s.currentWorld).toBe(2);
    expect(s.mastered).toEqual([1]);
    expect(s.growing).toEqual([2]);
  });

  it("con nivel educativo cuentan los mundos de ese nivel, incluidas las actividades de respuesta", () => {
    const rows = [{ level: 21, stars: 3 }, { level: 21, stars: 3 }, { level: 21, stars: 3 }, { level: 21, stars: 3 }, { level: 21, stars: 2 }];
    const s = summarizeChild(rows, "explorers");
    expect(s.started).toBe(true);
    expect(s.mastered).toEqual([21]);
    expect(s.skills.map((x) => x.world)).toEqual([1, 2, 21, 22, 23]);
    expect(s.currentWorld).toBe(1);
    expect(s.maxStars).toBe(75);
    expect(summarizeChild(rows).started).toBe(false); // sin nivel, solo los 10 mundos básicos (comportamiento anterior)
  });

  it("el modo avanzado (11-20) no cuenta en las estrellas básicas y la última actividad es la más reciente", () => {
    const s = summarizeChild([
      { level: 1, stars: 3, completed_at: "2026-11-01T10:00:00Z" },
      { level: 11, stars: 3, completed_at: "2026-11-20T10:00:00Z" },
    ]);
    expect(s.stars).toBe(3);
    expect(s.lastActivity?.toISOString()).toBe("2026-11-20T10:00:00.000Z");
  });
});
