/**
 * Catálogo de actividades: metadatos de cada reto (nivel educativo, habilidad, dificultad, duración, plan).
 * Los retos de robot (mundos 1-20) se clasifican con las reglas de WORLD_RULES; las actividades de respuesta (mundos 21-25,
 * src/engine/quiz.ts) con QUIZ_RULES. La base de datos guarda una copia (tabla `activities`, migración 0015) y una
 * prueba comprueba que ambas coinciden.
 */
import { CHALLENGES } from "../engine/levels";
import { QUIZ, type Quiz } from "../engine/quiz";
import { TRACKS, type TrackId } from "./tracks";

export type ActivityType = "robot_path" | "robot_code" | "pattern" | "classify" | "spatial" | "predict";
export type Tier = "free" | "premium";
export type SkillId =
  | "sequences" | "loops" | "conditionals" | "functions" | "variables" | "lists" | "logic" | "text_code" | "real_code" | "projects"
  | "patterns" | "classification" | "spatial" | "prediction";

export type ActivityMeta = {
  slug: string;
  level: number;
  challenge: number;
  type: ActivityType;
  /** Nivel principal y, si procede, otros niveles para los que sirve (repaso o práctica). */
  track: TrackId;
  tracks: TrackId[];
  difficulty: 1 | 2 | 3 | 4 | 5;
  /** Duración estimada en minutos (estimación, no medida). */
  minutes: number;
  skill: SkillId;
  tier: Tier;
  assignable: boolean;
  hasAssessment: boolean;
  retries: boolean;
};

export const BASE_SKILL: Record<number, SkillId> = {
  1: "sequences", 2: "loops", 3: "conditionals", 4: "functions", 5: "variables",
  6: "lists", 7: "logic", 8: "text_code", 9: "real_code", 10: "projects",
};

/** Reglas por mundo (1-10; el modo avanzado 11-20 usa las del mundo base con ajustes). `primaryUntil`: hasta qué reto el mundo es del nivel principal. */
type Rule = { track: TrackId; also: TrackId[]; base: 1 | 2 | 3 | 4 | 5; tier: Tier; split?: { upTo: number; track: TrackId } };
const WORLD_RULES: Record<number, Rule> = {
  1: { track: "explorers", also: ["creators"], base: 1, tier: "free" },
  2: { track: "creators", also: ["explorers", "innovators"], base: 1, tier: "free" },
  3: { track: "creators", also: ["innovators"], base: 2, tier: "free" },
  4: { track: "creators", also: ["innovators"], base: 2, tier: "premium" },
  5: { track: "innovators", also: ["creators"], base: 3, tier: "premium", split: { upTo: 3, track: "creators" } },
  6: { track: "innovators", also: ["creators"], base: 3, tier: "premium" },
  7: { track: "innovators", also: ["creators"], base: 3, tier: "premium" },
  8: { track: "innovators", also: [], base: 4, tier: "premium" },
  9: { track: "innovators", also: [], base: 4, tier: "premium" },
  10: { track: "innovators", also: ["creators"], base: 5, tier: "premium" },
};

const unique = <T>(xs: T[]) => [...new Set(xs)];
const clamp5 = (n: number) => Math.max(1, Math.min(5, Math.round(n))) as 1 | 2 | 3 | 4 | 5;

export function classifyRobot(level: number, challenge: number, par: number, code: boolean): ActivityMeta {
  const advanced = level > 10;
  const world = advanced ? level - 10 : level;
  const r = WORLD_RULES[world];
  const primary = r.split && challenge <= r.split.upTo ? r.split.track : r.track;
  // Modo avanzado: siempre más difícil y para Innovadores (y Creadores en los primeros cuatro mundos).
  const track: TrackId = advanced ? "innovators" : primary;
  const also = advanced ? (world <= 4 ? ["creators" as TrackId] : []) : [r.track, ...r.also].filter((t) => t !== primary);
  const difficulty = clamp5(r.base + (challenge >= 4 ? 1 : 0) + (advanced ? 1 : 0));
  const minutes = Math.max(2, Math.min(15, Math.round(2 + par * 0.6 + difficulty * 0.6)));
  return {
    slug: `${advanced ? "adv" : "w"}${String(world).padStart(2, "0")}-c${challenge}`,
    level,
    challenge,
    type: code ? "robot_code" : "robot_path",
    track,
    tracks: unique([track, ...also]),
    difficulty,
    minutes,
    skill: BASE_SKILL[world],
    tier: advanced ? "premium" : r.tier,
    assignable: true,
    hasAssessment: false,
    retries: true,
  };
}

export const ROBOT_ACTIVITIES: ActivityMeta[] = CHALLENGES.map((c) => classifyRobot(c.level, c.challenge, c.par, c.mode === "code"));

/** Actividades de respuesta (mundos 21-25): nivel, habilidad y plan salen de su mundo. */
const QUIZ_RULES: Record<number, { track: TrackId; also: TrackId[]; skill: SkillId; type: ActivityType; tier: Tier; base: 1 | 2 | 3 | 4 | 5 }> = {
  21: { track: "explorers", also: [], skill: "patterns", type: "pattern", tier: "free", base: 1 },
  22: { track: "explorers", also: [], skill: "classification", type: "classify", tier: "free", base: 1 },
  23: { track: "explorers", also: ["creators"], skill: "spatial", type: "spatial", tier: "free", base: 2 },
  24: { track: "creators", also: ["innovators"], skill: "prediction", type: "predict", tier: "free", base: 2 },
  25: { track: "innovators", also: [], skill: "prediction", type: "predict", tier: "premium", base: 3 },
};
export function classifyQuiz(q: Quiz): ActivityMeta {
  const r = QUIZ_RULES[q.level];
  const difficulty = clamp5(r.base + (q.challenge >= 4 ? 1 : 0) + (q.challenge === 5 && q.level >= 24 ? 1 : 0));
  return {
    slug: `q${q.level}-c${q.challenge}`,
    level: q.level,
    challenge: q.challenge,
    type: r.type,
    track: r.track,
    tracks: unique([r.track, ...r.also]),
    difficulty,
    minutes: q.kind === "predict" ? 3 + difficulty : 2 + Math.ceil(difficulty / 2),
    skill: r.skill,
    tier: r.tier,
    assignable: true,
    hasAssessment: false,
    retries: true,
  };
}
export const QUIZ_ACTIVITIES: ActivityMeta[] = QUIZ.map(classifyQuiz);

export const allActivities = (): ActivityMeta[] => [...ROBOT_ACTIVITIES, ...QUIZ_ACTIVITIES];

export const activityKey = (level: number, challenge: number) => `${level}-${challenge}`;
export const activityOf = (level: number, challenge: number) => allActivities().find((a) => a.level === level && a.challenge === challenge);

/** Actividades pensadas para un nivel educativo (principal o de repaso). */
export const activitiesOfTrack = (track: TrackId, onlyPrimary = false): ActivityMeta[] =>
  allActivities().filter((a) => (onlyPrimary ? a.track === track : a.tracks.includes(track)));

/** Mundos donde ese nivel tiene actividades principales (para marcarlos como «tu camino» en el mapa). */
export const primaryWorlds = (track: TrackId): number[] => unique(activitiesOfTrack(track, true).map((a) => a.level)).sort((a, b) => a - b);
/** Mundos en los que ese nivel puede practicar (principal o repaso). */
export const practiceWorlds = (track: TrackId): number[] => unique(activitiesOfTrack(track).map((a) => a.level)).sort((a, b) => a - b);

export const ageRangeOf = (a: ActivityMeta) => [TRACKS[a.track].ageMin, TRACKS[a.track].ageMax] as const;
