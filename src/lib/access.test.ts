import { describe, expect, it } from "vitest";
import { denialOf, formatWindow, type Access } from "./access";

const base: Access = { allowed: false, reason: "ok", enforced: true };

describe("denialOf", () => {
  it("no bloquea si la aplicación está apagada", () => {
    expect(denialOf({ ...base, enforced: false, reason: "outside_hours" })).toBeNull();
  });
  it("no bloquea si está permitido o no hay dato", () => {
    expect(denialOf({ ...base, allowed: true })).toBeNull();
    expect(denialOf(null)).toBeNull();
  });
  it("fuera de horario devuelve cuándo vuelve", () => {
    const d = denialOf({ ...base, reason: "outside_hours", next_window_at: "2026-12-02T12:00:00+00:00" });
    expect(d).toEqual({ kind: "outside_hours", nextAt: new Date("2026-12-02T12:00:00Z") });
  });
  it("fecha inválida o ausente: sin hora de regreso", () => {
    expect(denialOf({ ...base, reason: "outside_hours", next_window_at: "nada" })).toEqual({ kind: "outside_hours", nextAt: null });
    expect(denialOf({ ...base, reason: "outside_hours" })).toEqual({ kind: "outside_hours", nextAt: null });
  });
  it("actividad premium sin plan", () => {
    expect(denialOf({ ...base, reason: "premium_required" })).toEqual({ kind: "premium_required" });
  });
  it("docentes y otros motivos no se bloquean en pantalla", () => {
    expect(denialOf({ ...base, reason: "not_student" })).toBeNull();
    expect(denialOf({ ...base, reason: "unknown_activity" })).toBeNull();
  });
});

describe("formatWindow", () => {
  it("usa la hora de Colombia", () => {
    expect(formatWindow(new Date("2026-12-02T12:00:00Z"), "es")).toMatch(/miércoles.*7:00/);
  });
});
