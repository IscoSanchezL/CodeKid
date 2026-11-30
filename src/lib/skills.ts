/**
 * De estrellas a aprendizajes: cada mundo enseña una habilidad. Estas funciones convierten las filas de progreso en lo que
 * entiende una familia o un docente («ya domina los bucles»), sin tablas técnicas. Solo cuentan los mundos básicos (1-10).
 */
import { practiceWorlds } from "@/catalog/activities";
import type { TrackId } from "@/catalog/tracks";
import { QUIZ_LEVELS } from "@/engine/quiz";
import { maxStars, PASS_STARS } from "@/lib/unlock";

const stars15 = (level: number) => ((QUIZ_LEVELS as readonly number[]).includes(level) ? 15 : maxStars(level));

export const BASE_WORLDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export type Mastery = "new" | "growing" | "mastered";
export type StarRow = { level: number; stars: number; completed_at?: string | null };

export type WorldSkill = { world: number; stars: number; max: number; mastery: Mastery };

/** Mundos que cuentan para un nivel educativo (sin nivel: los 10 mundos básicos, como siempre). Sin modo avanzado. */
export const worldsOf = (track?: TrackId | null): number[] => (track ? practiceWorlds(track).filter((w) => w <= 10 || w > 20) : [...BASE_WORLDS]);

export function worldSkills(rows: StarRow[], worlds: number[] = [...BASE_WORLDS]): WorldSkill[] {
  return worlds.map((world) => {
    const stars = rows.filter((r) => r.level === world).reduce((n, r) => n + r.stars, 0);
    const max = stars15(world);
    const mastery: Mastery = stars >= Math.min(PASS_STARS, max) ? "mastered" : stars > 0 ? "growing" : "new";
    return { world, stars, max, mastery };
  });
}

export type ChildSummary = {
  stars: number;
  maxStars: number;
  skills: WorldSkill[];
  /** Mundo en el que está ahora: el primero que aún no domina (o el último, si los domina todos). */
  currentWorld: number;
  mastered: number[];
  growing: number[];
  lastActivity: Date | null;
  started: boolean;
};

export function summarizeChild(rows: StarRow[], track?: TrackId | null): ChildSummary {
  const worlds = worldsOf(track);
  const skills = worldSkills(rows, worlds);
  const base = rows.filter((r) => worlds.includes(r.level));
  let last: Date | null = null;
  for (const r of rows) {
    const d = r.completed_at ? new Date(r.completed_at) : null;
    if (d && !Number.isNaN(d.getTime()) && (!last || d > last)) last = d;
  }
  return {
    stars: base.reduce((n, r) => n + r.stars, 0),
    maxStars: skills.reduce((n, s) => n + s.max, 0),
    skills,
    currentWorld: skills.find((s) => s.mastery !== "mastered")?.world ?? worlds[worlds.length - 1],
    mastered: skills.filter((s) => s.mastery === "mastered").map((s) => s.world),
    growing: skills.filter((s) => s.mastery === "growing").map((s) => s.world),
    lastActivity: last,
    started: base.some((r) => r.stars > 0),
  };
}
