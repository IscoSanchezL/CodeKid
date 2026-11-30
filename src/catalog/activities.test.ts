import { describe, expect, it } from "vitest";
import { CHALLENGES } from "@/engine/levels";
import { QUIZ } from "@/engine/quiz";
import { activitiesOfTrack, allActivities, primaryWorlds, QUIZ_ACTIVITIES, ROBOT_ACTIVITIES } from "./activities";

describe("clasificación de las 100 actividades de robot", () => {
  it("cada reto del motor tiene sus metadatos, con identificador único", () => {
    expect(ROBOT_ACTIVITIES).toHaveLength(CHALLENGES.length);
    expect(new Set(ROBOT_ACTIVITIES.map((a) => a.slug)).size).toBe(ROBOT_ACTIVITIES.length);
    expect(new Set(ROBOT_ACTIVITIES.map((a) => `${a.level}-${a.challenge}`)).size).toBe(ROBOT_ACTIVITIES.length);
  });

  it("los valores están en rango y el nivel principal siempre está entre sus niveles", () => {
    for (const a of ROBOT_ACTIVITIES) {
      expect(a.difficulty).toBeGreaterThanOrEqual(1);
      expect(a.difficulty).toBeLessThanOrEqual(5);
      expect(a.minutes).toBeGreaterThanOrEqual(2);
      expect(a.tracks).toContain(a.track);
    }
  });

  it("cada nivel educativo tiene actividades y mundos propios", () => {
    for (const t of ["explorers", "creators", "innovators"] as const) {
      expect(activitiesOfTrack(t, true).length, t).toBeGreaterThan(0);
      expect(primaryWorlds(t).length, t).toBeGreaterThan(0);
    }
  });

  it("la frontera gratuita coincide con los mundos 1-3 (como el campo free de LEVELS)", () => {
    const free = new Set(ROBOT_ACTIVITIES.filter((a) => a.tier === "free").map((a) => a.level));
    expect([...free].sort((a, b) => a - b)).toEqual([1, 2, 3]);
  });

  it("el modo avanzado es más difícil que su mundo base y es para Innovadores", () => {
    for (const adv of ROBOT_ACTIVITIES.filter((a) => a.level > 10)) {
      const base = ROBOT_ACTIVITIES.find((a) => a.level === adv.level - 10 && a.challenge === adv.challenge)!;
      expect(adv.track).toBe("innovators");
      expect(adv.difficulty).toBeGreaterThanOrEqual(base.difficulty);
      expect(adv.tier).toBe("premium");
    }
  });

  it("los mundos de código (8-10) son solo de Innovadores salvo repaso del 10", () => {
    for (const a of ROBOT_ACTIVITIES.filter((x) => x.type === "robot_code")) expect(a.track).toBe("innovators");
    expect(allActivities().length).toBe(125);
  });
});

describe("actividades de respuesta (mundos 21-25)", () => {
  it("cada una tiene metadatos y un nivel principal coherente con su mundo", () => {
    expect(QUIZ_ACTIVITIES).toHaveLength(QUIZ.length);
    const trackOf = (l: number) => QUIZ_ACTIVITIES.find((a) => a.level === l)!.track;
    expect([21, 22, 23].map(trackOf)).toEqual(["explorers", "explorers", "explorers"]);
    expect(trackOf(24)).toBe("creators");
    expect(trackOf(25)).toBe("innovators");
  });

  it("Exploradores tiene contenido gratuito propio, sin depender de los mundos de código", () => {
    const own = activitiesOfTrack("explorers", true);
    expect(own.length).toBeGreaterThanOrEqual(20);
    expect(own.every((a) => a.type !== "robot_code")).toBe(true);
    expect(own.filter((a) => a.tier === "free").length).toBeGreaterThanOrEqual(15);
  });
});
