import { describe, expect, it } from "vitest";
import { run } from "./interpreter";
import { checkAnswer, getQuiz, predictEnd, predictLevel, QUIZ, quizOf, QUIZ_LEVELS, simulate, type PredictQ, type SpatialQ } from "./quiz";

describe("actividades de respuesta", () => {
  it("hay cinco actividades en cada uno de los cinco mundos, con identificadores únicos", () => {
    for (const l of QUIZ_LEVELS) expect(quizOf(l).map((q) => q.challenge)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(QUIZ.map((q) => `${q.level}-${q.challenge}`)).size).toBe(QUIZ.length);
  });

  it("patrones: la respuesta existe, no se repite entre opciones y solo una opción continúa el patrón", () => {
    for (const q of QUIZ.filter((x) => x.kind === "pattern")) {
      if (q.kind !== "pattern") continue;
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.length);
      expect(new Set(q.options.map((o) => JSON.stringify(o))).size).toBe(q.options.length);
      q.options.forEach((_, i) => expect(checkAnswer(q, i)).toBe(i === q.answer));
    }
  });

  it("clasificar: todos los objetos tienen un grupo válido y hay objetos en cada grupo", () => {
    for (const q of QUIZ) {
      if (q.kind !== "classify") continue;
      for (const it of q.items) expect(q.groups).toContain(it.group);
      for (const g of q.groups) expect(q.items.some((it) => it.group === g), `${q.level}-${q.challenge} ${g}`).toBe(true);
      const right = Object.fromEntries(q.items.map((it) => [it.id, it.group]));
      expect(checkAnswer(q, right)).toBe(true);
      const wrong = { ...right, [q.items[0].id]: q.groups.find((g) => g !== q.items[0].group)! };
      expect(checkAnswer(q, wrong)).toBe(false);
      expect(checkAnswer(q, {})).toBe(false);
    }
  });

  it("orientación: el robot nunca sale del tablero y la respuesta se calcula", () => {
    for (const q of QUIZ.filter((x): x is SpatialQ => x.kind === "spatial")) {
      const end = simulate(q);
      expect(end.x).toBeGreaterThanOrEqual(0);
      expect(end.y).toBeGreaterThanOrEqual(0);
      expect(end.x).toBeLessThan(q.size);
      expect(end.y).toBeLessThan(q.size);
      if (q.ask === "dir") {
        expect(checkAnswer(q, end.dir)).toBe(true);
        expect(checkAnswer(q, (end.dir + 1) % 4)).toBe(false);
      } else {
        expect(checkAnswer(q, { x: end.x, y: end.y })).toBe(true);
        expect(checkAnswer(q, { x: end.x + 1, y: end.y })).toBe(false);
      }
    }
    expect(simulate(getQuiz(23, 5) as SpatialQ)).toEqual({ x: 3, y: 2, dir: 1 });
  });

  it("¿dónde termina?: el programa corre entero sin chocar y termina lejos de la salida", () => {
    for (const q of QUIZ.filter((x): x is PredictQ => x.kind === "predict")) {
      const r = run(predictLevel(q), q.program);
      expect(r.reason, `${q.level}-${q.challenge}`).not.toBe("wall");
      expect(r.reason, `${q.level}-${q.challenge}`).not.toBe("step-limit");
      const end = predictEnd(q);
      const start = r.snapshots[0];
      expect(end.x !== start.x || end.y !== start.y, `${q.level}-${q.challenge} se queda en la salida`).toBe(true);
      expect(checkAnswer(q, end)).toBe(true);
      expect(checkAnswer(q, { x: end.x, y: end.y + 1 })).toBe(false);
      expect(checkAnswer(q, null)).toBe(false);
      expect(checkAnswer(q, 3)).toBe(false);
    }
  });

  it("ejemplos calculados a mano", () => {
    expect(predictEnd(getQuiz(24, 1) as PredictQ)).toEqual({ x: 3, y: 2 });
    expect(predictEnd(getQuiz(25, 1) as PredictQ)).toEqual({ x: 7, y: 1 });
    expect(predictEnd(getQuiz(25, 3) as PredictQ)).toEqual({ x: 6, y: 1 }); // 1 + 2 + 3 pasos
  });
});
