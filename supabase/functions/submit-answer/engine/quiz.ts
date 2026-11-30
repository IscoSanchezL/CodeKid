// GENERADO por scripts/sync-edge-engine.mjs a partir de src/engine/quiz.ts. No editar a mano.
/**
 * Actividades de respuesta (no de programar): patrones, clasificar, orientación y «¿dónde termina?».
 * Son puras y deterministas; el servidor las comprueba con una copia de este archivo (scripts/sync-edge-engine.mjs).
 * Mundos: 21 patrones · 22 clasificar · 23 orientación (Exploradores) · 24 y 25 «¿dónde termina?» (Creadores / Innovadores).
 */
import { ALL, each, ifFree, ifWall, left, list, move, movev, repeat, right, setv, addv, whileC, def, call, turn } from "./dsl.ts";
import { run } from "./interpreter.ts";
import type { Block, Dir, Level } from "./types.ts";

export type Shape = "circle" | "square" | "triangle" | "star" | "heart" | "diamond";
export type Color = "red" | "blue" | "green" | "yellow" | "purple" | "orange";
export type Sym = { shape: Shape; color: Color; size?: 1 | 2 | 3 };
const s = (shape: Shape, color: Color, size?: 1 | 2 | 3): Sym => ({ shape, color, size });

type Base = { level: number; challenge: number; title: string };
export type PatternQ = Base & { kind: "pattern"; sequence: Sym[]; options: Sym[]; answer: number };
export type ClassifyQ = Base & { kind: "classify"; groups: string[]; items: { id: string; sym: Sym; group: string }[] };
export type Cmd = "F" | "L" | "R";
export type SpatialQ = Base & { kind: "spatial"; size: number; start: { x: number; y: number }; dir: Dir; commands: Cmd[]; ask: "dir" | "cell" };
export type PredictQ = Base & { kind: "predict"; rows: string[]; startDir: Dir; program: Block[]; show: "blocks" | "js" };
export type Quiz = PatternQ | ClassifyQ | SpatialQ | PredictQ;

export type QuizAnswer = number | Record<string, string> | { x: number; y: number };

// ── Orientación: se simula con las mismas reglas que el robot (0 arriba, 1 derecha, 2 abajo, 3 izquierda) ──
const D: Record<Dir, { dx: number; dy: number }> = { 0: { dx: 0, dy: -1 }, 1: { dx: 1, dy: 0 }, 2: { dx: 0, dy: 1 }, 3: { dx: -1, dy: 0 } };
export function simulate(q: SpatialQ): { x: number; y: number; dir: Dir } {
  let { x, y } = q.start;
  let dir = q.dir;
  for (const c of q.commands) {
    if (c === "L") dir = ((dir + 3) % 4) as Dir;
    else if (c === "R") dir = ((dir + 1) % 4) as Dir;
    else {
      x += D[dir].dx;
      y += D[dir].dy;
    }
  }
  return { x, y, dir };
}

/** Nivel de motor para ejecutar un programa de «¿dónde termina?» (sin pedir que llegue a la meta). */
export const predictLevel = (q: PredictQ): Level => ({
  level: q.level, challenge: q.challenge, title: q.title, hint: "", rows: q.rows, startDir: q.startDir, allowed: ALL, par: 0, solution: [],
});
export function predictEnd(q: PredictQ): { x: number; y: number } {
  const snaps = run(predictLevel(q), q.program).snapshots;
  const last = snaps[snaps.length - 1];
  return { x: last.x, y: last.y };
}

export function checkAnswer(q: Quiz, answer: unknown): boolean {
  switch (q.kind) {
    case "pattern":
      return typeof answer === "number" && answer === q.answer;
    case "classify": {
      if (!answer || typeof answer !== "object") return false;
      const a = answer as Record<string, string>;
      return q.items.every((it) => a[it.id] === it.group);
    }
    case "spatial": {
      const end = simulate(q);
      if (q.ask === "dir") return typeof answer === "number" && answer === end.dir;
      const a = answer as { x?: unknown; y?: unknown } | null;
      return !!a && a.x === end.x && a.y === end.y;
    }
    case "predict": {
      const end = predictEnd(q);
      const a = answer as { x?: unknown; y?: unknown } | null;
      return !!a && a.x === end.x && a.y === end.y;
    }
  }
}

// ── Contenido ────────────────────────────────────────────────────────────────────────────────
const grid = (w: number, h: number, start: [number, number], goal: [number, number]) =>
  Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (x === start[0] && y === start[1] ? "S" : x === goal[0] && y === goal[1] ? "G" : ".")).join(""));

export const QUIZ: Quiz[] = [
  // 21 · Patrones (Exploradores)
  { kind: "pattern", level: 21, challenge: 1, title: "¿Qué sigue?", sequence: [s("circle", "red"), s("square", "blue"), s("circle", "red"), s("square", "blue"), s("circle", "red")], options: [s("square", "blue"), s("circle", "red"), s("triangle", "green")], answer: 0 },
  { kind: "pattern", level: 21, challenge: 2, title: "Dos y uno", sequence: [s("star", "yellow"), s("star", "yellow"), s("heart", "red"), s("star", "yellow"), s("star", "yellow")], options: [s("star", "yellow"), s("heart", "red"), s("circle", "blue")], answer: 1 },
  { kind: "pattern", level: 21, challenge: 3, title: "Crecen y crecen", sequence: [s("circle", "green", 1), s("circle", "green", 2), s("circle", "green", 3), s("circle", "green", 1), s("circle", "green", 2)], options: [s("circle", "green", 1), s("circle", "green", 3), s("circle", "green", 2)], answer: 1 },
  { kind: "pattern", level: 21, challenge: 4, title: "Tres formas", sequence: [s("triangle", "green"), s("square", "blue"), s("circle", "red"), s("triangle", "green"), s("square", "blue")], options: [s("triangle", "green"), s("circle", "red"), s("square", "blue")], answer: 1 },
  { kind: "pattern", level: 21, challenge: 5, title: "El espejo", sequence: [s("diamond", "purple"), s("star", "yellow"), s("star", "yellow"), s("diamond", "purple"), s("diamond", "purple"), s("star", "yellow"), s("star", "yellow")], options: [s("star", "yellow"), s("diamond", "purple"), s("heart", "red")], answer: 1 },

  // 22 · Clasificar (Exploradores)
  { kind: "classify", level: 22, challenge: 1, title: "Por color", groups: ["red", "blue"], items: [
    { id: "a", sym: s("circle", "red"), group: "red" }, { id: "b", sym: s("square", "blue"), group: "blue" }, { id: "c", sym: s("star", "red"), group: "red" },
    { id: "d", sym: s("heart", "blue"), group: "blue" }, { id: "e", sym: s("triangle", "red"), group: "red" }, { id: "f", sym: s("diamond", "blue"), group: "blue" } ] },
  { kind: "classify", level: 22, challenge: 2, title: "Por forma", groups: ["circle", "square"], items: [
    { id: "a", sym: s("circle", "red"), group: "circle" }, { id: "b", sym: s("square", "blue"), group: "square" }, { id: "c", sym: s("circle", "green"), group: "circle" },
    { id: "d", sym: s("square", "yellow"), group: "square" }, { id: "e", sym: s("circle", "purple"), group: "circle" }, { id: "f", sym: s("square", "orange"), group: "square" } ] },
  { kind: "classify", level: 22, challenge: 3, title: "Por tamaño", groups: ["small", "medium", "big"], items: [
    { id: "a", sym: s("star", "yellow", 1), group: "small" }, { id: "b", sym: s("star", "yellow", 3), group: "big" }, { id: "c", sym: s("star", "yellow", 2), group: "medium" },
    { id: "d", sym: s("heart", "red", 3), group: "big" }, { id: "e", sym: s("heart", "red", 1), group: "small" }, { id: "f", sym: s("heart", "red", 2), group: "medium" } ] },
  { kind: "classify", level: 22, challenge: 4, title: "Tres colores", groups: ["red", "blue", "green"], items: [
    { id: "a", sym: s("circle", "green"), group: "green" }, { id: "b", sym: s("square", "red"), group: "red" }, { id: "c", sym: s("triangle", "blue"), group: "blue" },
    { id: "d", sym: s("star", "blue"), group: "blue" }, { id: "e", sym: s("heart", "green"), group: "green" }, { id: "f", sym: s("diamond", "red"), group: "red" }, { id: "g", sym: s("circle", "blue"), group: "blue" } ] },
  { kind: "classify", level: 22, challenge: 5, title: "¿Tiene esquinas?", groups: ["corners", "round"], items: [
    { id: "a", sym: s("square", "blue"), group: "corners" }, { id: "b", sym: s("circle", "red"), group: "round" }, { id: "c", sym: s("triangle", "green"), group: "corners" },
    { id: "d", sym: s("heart", "purple"), group: "round" }, { id: "e", sym: s("star", "yellow"), group: "corners" }, { id: "f", sym: s("diamond", "orange"), group: "corners" } ] },

  // 23 · Orientación (Exploradores)
  { kind: "spatial", level: 23, challenge: 1, title: "Gira a la derecha", size: 5, start: { x: 2, y: 2 }, dir: 0, commands: ["R"], ask: "dir" },
  { kind: "spatial", level: 23, challenge: 2, title: "Media vuelta", size: 5, start: { x: 2, y: 2 }, dir: 1, commands: ["L", "L"], ask: "dir" },
  { kind: "spatial", level: 23, challenge: 3, title: "Tres pasos", size: 5, start: { x: 0, y: 2 }, dir: 1, commands: ["F", "F", "F"], ask: "cell" },
  { kind: "spatial", level: 23, challenge: 4, title: "Sube y gira", size: 5, start: { x: 1, y: 3 }, dir: 0, commands: ["F", "F", "R", "F"], ask: "cell" },
  { kind: "spatial", level: 23, challenge: 5, title: "Un camino largo", size: 5, start: { x: 0, y: 0 }, dir: 1, commands: ["F", "F", "R", "F", "F", "L", "F"], ask: "cell" },

  // 24 · ¿Dónde termina? con bloques (Creadores)
  { kind: "predict", level: 24, challenge: 1, title: "Repite y avanza", rows: grid(7, 5, [0, 2], [6, 2]), startDir: 1, show: "blocks", program: [repeat(3, move())] },
  { kind: "predict", level: 24, challenge: 2, title: "Una escalera", rows: grid(7, 5, [0, 4], [6, 0]), startDir: 1, show: "blocks", program: [repeat(2, move(), left(), move(), right())] },
  { kind: "predict", level: 24, challenge: 3, title: "Un giro en medio", rows: grid(7, 5, [0, 1], [6, 4]), startDir: 1, show: "blocks", program: [move(), right(), repeat(2, move()), left(), move()] },
  { kind: "predict", level: 24, challenge: 4, title: "Cuadrados", rows: grid(7, 5, [1, 1], [6, 4]), startDir: 1, show: "blocks", program: [repeat(2, repeat(2, move()), right())] },
  { kind: "predict", level: 24, challenge: 5, title: "Vuelta completa", rows: grid(7, 5, [1, 1], [6, 4]), startDir: 1, show: "blocks", program: [repeat(2, move(), move(), right(), move(), right()), move()] },

  // 25 · ¿Dónde termina? leyendo código (Innovadores)
  { kind: "predict", level: 25, challenge: 1, title: "Hasta la pared", rows: grid(8, 4, [0, 1], [7, 1]), startDir: 1, show: "js", program: [whileC("free", false, move())] },
  { kind: "predict", level: 25, challenge: 2, title: "Camina y gira", rows: grid(6, 5, [0, 0], [5, 4]), startDir: 1, show: "js", program: [repeat(8, ifFree(move()), ifWall(right()))] },
  { kind: "predict", level: 25, challenge: 3, title: "Pasos que crecen", rows: grid(9, 4, [0, 1], [8, 1]), startDir: 1, show: "js", program: [setv(1), repeat(3, movev(), addv("+", 1))] },
  { kind: "predict", level: 25, challenge: 4, title: "Mi propia función", rows: grid(8, 6, [0, 0], [7, 5]), startDir: 1, show: "js", program: [def("A", move(), move(), right()), call("A"), call("A"), call("A")] },
  { kind: "predict", level: 25, challenge: 5, title: "Una lista de giros", rows: grid(8, 6, [0, 0], [7, 5]), startDir: 1, show: "js", program: [list("S", "R", "S", "L"), each(move(), turn(), move())] },
];

export const QUIZ_LEVELS = [21, 22, 23, 24, 25] as const;
export const isQuizLevel = (level: number) => (QUIZ_LEVELS as readonly number[]).includes(level);
export const getQuiz = (level: number, challenge: number): Quiz | undefined => QUIZ.find((q) => q.level === level && q.challenge === challenge);
export const quizOf = (level: number): Quiz[] => QUIZ.filter((q) => q.level === level);
