import { describe, expect, it } from "vitest";
import { missionLayout, missionLevel, missionStatus, nextMission, planNovelty } from "./mission-map";

describe("isla de misiones", () => {
  it("los 5 pedestales están sobre el camino y el último es la meta", () => {
    for (const id of [1, 2, 7, 12]) {
      const { rows, pads } = missionLayout(id);
      expect(pads).toHaveLength(5);
      for (const [x, y] of pads) expect(rows[y][x]).not.toBe("#");
      const [gx, gy] = pads[4];
      expect(rows[gy][gx]).toBe("G");
      expect(missionLevel(id).rows).toEqual(rows);
    }
  });

  it("las misiones se leen de izquierda a derecha en todos los niveles", () => {
    for (const id of [1, 2, 3, 12]) {
      const { pads } = missionLayout(id);
      expect(pads[0][0]).toBeLessThan(pads[1][0]);
      expect(pads[1][0]).toBeLessThan(pads[2][0]);
    }
  });

  it("estados: bloqueado, nuevo, siguiente, hecho y perfecto", () => {
    expect(missionStatus(0, false, true)).toBe("locked");
    expect(missionStatus(0, true, false)).toBe("new");
    expect(missionStatus(0, true, true)).toBe("next");
    expect(missionStatus(2, true, false)).toBe("done");
    expect(missionStatus(2, true, true)).toBe("next");
    expect(missionStatus(3, true, true)).toBe("perfect");
  });

  it("el siguiente reto es el primero sin estrellas, o el primero imperfecto", () => {
    expect(nextMission([0, 0, 0, 0, 0])).toBe(0);
    expect(nextMission([3, 2, 0, 0, 0])).toBe(2);
    expect(nextMission([3, 2, 3, 1, 3])).toBe(1);
    expect(nextMission([3, 3, 3, 3, 3])).toBe(4);
  });
});

describe("novedades desde la última visita", () => {
  const base = { keys: ["2-1", "2-2", "2-3"], earned: true, passed: false };
  it("solo celebra las estrellas que subieron", () => {
    const n = planNovelty({ ...base, seenStars: { "2-1": 1, "2-2": 3, "2-3": 0 }, seenPlanet: 1, stars: [3, 3, 0] });
    expect(n.starsUp).toEqual([{ index: 0, gained: 2 }]);
    expect(n.seenStars["2-1"]).toBe(3);
  });
  it("la primera visita con progreso viejo no celebra nada", () => {
    const n = planNovelty({ ...base, seenStars: {}, seenPlanet: undefined, stars: [3, 2, 0], passed: true });
    expect(n.starsUp).toEqual([]);
    expect(n.unlock).toBe(false);
    expect(n.passedNow).toBe(false);
    expect(n.seenPlanet).toBe(2);
  });
  it("mundo recién desbloqueado: se celebra una sola vez", () => {
    const first = planNovelty({ ...base, seenStars: {}, seenPlanet: undefined, stars: [0, 0, 0] });
    expect(first.unlock).toBe(true);
    const again = planNovelty({ ...base, seenStars: first.seenStars, seenPlanet: first.seenPlanet, stars: [0, 0, 0] });
    expect(again.unlock).toBe(false);
  });
  it("un docente (mundo abierto sin ganarlo) no ve la fiesta de desbloqueo", () => {
    expect(planNovelty({ ...base, earned: false, seenStars: {}, seenPlanet: undefined, stars: [0, 0, 0] }).unlock).toBe(false);
  });
  it("planeta superado desde la última visita", () => {
    const n = planNovelty({ ...base, seenStars: { "2-1": 3, "2-2": 3, "2-3": 3 }, seenPlanet: 1, stars: [3, 3, 3], passed: true });
    expect(n.passedNow).toBe(true);
    expect(n.seenPlanet).toBe(2);
    expect(planNovelty({ ...base, seenStars: n.seenStars, seenPlanet: 2, stars: [3, 3, 3], passed: true }).passedNow).toBe(false);
  });
});
