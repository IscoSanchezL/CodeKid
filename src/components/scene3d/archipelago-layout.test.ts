import { describe, expect, it } from "vitest";
import { ISLAND_COUNT, SHAPES, islandStatus, segmentStates, shapeLevel, stonePoints, tallLayout, wideLayout } from "./archipelago-layout";
import { parseLevel } from "@/engine/interpreter";

describe("archipiélago", () => {
  it("hay una silueta válida por cada uno de los diez mundos", () => {
    expect(SHAPES).toHaveLength(ISLAND_COUNT);
    SHAPES.forEach((_, i) => {
      const m = parseLevel(shapeLevel(i));
      expect(m.goal.x).toBeGreaterThanOrEqual(0);
    });
  });
  it("las islas no se tocan en ninguna composición", () => {
    for (const l of [wideLayout(), tallLayout()]) {
      expect(l.pos).toHaveLength(ISLAND_COUNT);
      for (let i = 0; i < l.pos.length; i++)
        for (let j = i + 1; j < l.pos.length; j++) expect(Math.hypot(l.pos[i][0] - l.pos[j][0], l.pos[i][2] - l.pos[j][2])).toBeGreaterThan(4.6);
    }
  });
  it("estados de los tramos según el progreso real", () => {
    const open = [true, true, true, false, false, false, false, false, false, false];
    expect(segmentStates(open, 3)).toEqual(["done", "next", "locked", "locked", "locked", "locked", "locked", "locked", "locked"]);
  });
  it("estado de cada isla", () => {
    expect(islandStatus({ exists: true, open: true, current: true, done: false })).toBe("current");
    expect(islandStatus({ exists: true, open: true, current: false, done: true })).toBe("done");
    expect(islandStatus({ exists: true, open: false, current: false, done: false })).toBe("locked");
    expect(islandStatus({ exists: false, open: true, current: false, done: false })).toBe("locked");
  });
  it("las piedras unen los bordes de dos islas", () => {
    const a = { x: 0, y: 0, z: 0, rx: 2, rz: 1.5 };
    const b = { x: 6, y: 1, z: 0, rx: 2, rz: 1.5 };
    const p = stonePoints(a, b);
    expect(p.length).toBeGreaterThan(2);
    expect(p[0].x).toBeGreaterThan(1);
    expect(p[p.length - 1].x).toBeLessThan(5);
  });
});
