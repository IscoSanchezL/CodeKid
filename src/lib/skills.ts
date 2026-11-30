/**
 * De estrellas a aprendizajes: cada mundo enseña una habilidad. Estas funciones convierten las filas de progreso en lo que
 * entiende una familia o un docente («ya domina los bucles»), sin tablas técnicas. Solo cuentan los mundos básicos (1-10).
 */
import { maxStars, PASS_STARS } from "@/lib/unlock";

export const BASE_WORLDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export type Mastery = "new" | "growing" | "mastered";
export type StarRow = { level: number; stars: number; completed_at?: string | null };

export type WorldSkill = { world: number; stars: number; max: number; mastery: Mastery };

export function worldSkills(rows: StarRow[]): WorldSkill[] {
  return BASE_WORLDS.map((world) => {
    const stars = rows.filter((r) => r.level === world).reduce((n, r) => n + r.stars, 0);
    const max = maxStars(world);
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

export function summarizeChild(rows: StarRow[]): ChildSummary {
  const skills = worldSkills(rows);
  const base = rows.filter((r) => (BASE_WORLDS as readonly number[]).includes(r.level));
  let last: Date | null = null;
  for (const r of rows) {
    const d = r.completed_at ? new Date(r.completed_at) : null;
    if (d && !Number.isNaN(d.getTime()) && (!last || d > last)) last = d;
  }
  return {
    stars: base.reduce((n, r) => n + r.stars, 0),
    maxStars: skills.reduce((n, s) => n + s.max, 0),
    skills,
    currentWorld: skills.find((s) => s.mastery !== "mastered")?.world ?? BASE_WORLDS[BASE_WORLDS.length - 1],
    mastered: skills.filter((s) => s.mastery === "mastered").map((s) => s.world),
    growing: skills.filter((s) => s.mastery === "growing").map((s) => s.world),
    lastActivity: last,
    started: base.some((r) => r.stars > 0),
  };
}
