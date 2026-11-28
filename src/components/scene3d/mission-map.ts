import type { Level } from "@/engine/types";

/**
 * Mapa de la isla de misiones: un camino en zigzag con un pedestal por reto. Es solo escenografía de la pantalla de selección:
 * no tiene reglas de juego. Los pedestales van en las casillas `pads` (la última es la bandera).
 */
const SNAKE = ["S........", "########.", "G........"];
/** Casillas (x, y) de los cinco pedestales a lo largo del camino. */
const PADS: [number, number][] = [
  [0, 0],
  [4, 0],
  [8, 1],
  [4, 2],
  [0, 2],
];

/** Isla de un nivel. El orden de lectura es siempre de izquierda a derecha (1 → 5); la silueta del terreno cambia con cada nivel. */
export function missionLayout(levelId: number) {
  void levelId; // hoy todos los niveles comparten el trazado; el parámetro deja abierta una variante por nivel
  return { rows: SNAKE, pads: PADS };
}

/** Un «reto» sintético para construir el mundo con la misma tubería del tablero. No se juega ni se guarda. */
export function missionLevel(levelId: number): Level {
  const { rows } = missionLayout(levelId);
  return { level: levelId, challenge: 0, title: "misiones", hint: "", rows, startDir: 1, allowed: [], par: 0, solution: [] };
}

export type MissionStatus = "locked" | "new" | "next" | "done" | "perfect";

/** Estado visual de un reto según sus estrellas y si el planeta está abierto (no cambia ninguna regla). */
export function missionStatus(stars: number, planetOpen: boolean, isNext: boolean): MissionStatus {
  if (!planetOpen) return "locked";
  if (stars >= 3) return "perfect";
  if (stars > 0) return isNext ? "next" : "done";
  return isNext ? "next" : "new";
}

/** El reto recomendado: el primero sin estrellas; si todos tienen, el primero que no llega a 3; si todos son perfectos, el último. */
export function nextMission(stars: number[]): number {
  const none = stars.findIndex((s) => s === 0);
  if (none >= 0) return none;
  const part = stars.findIndex((s) => s < 3);
  return part >= 0 ? part : Math.max(0, stars.length - 1);
}

export type Novelty = {
  /** Índices de retos con estrellas nuevas y cuántas ganaron. */
  starsUp: { index: number; gained: number }[];
  /** Primera vez que se ve este mundo ya abierto por el progreso (no por ser docente). */
  unlock: boolean;
  /** El planeta acaba de superarse (11★) desde la última visita. */
  passedNow: boolean;
  seenStars: Record<string, number>;
  /** 1 = visto, 2 = visto y superado. */
  seenPlanet: number;
};

/**
 * Qué hay de nuevo desde la última visita. Solo anuncia lo que SUBIÓ: lo ya guardado de antes no se celebra
 * (así no hay fiestas falsas al abrir la pantalla por primera vez con progreso viejo).
 */
export function planNovelty(a: {
  seenStars: Record<string, number>;
  seenPlanet: number | undefined;
  keys: string[];
  stars: number[];
  /** El mundo está abierto por haber reunido las estrellas del anterior (no por ser docente). */
  earned: boolean;
  passed: boolean;
}): Novelty {
  const seenStars = { ...a.seenStars };
  const starsUp: Novelty["starsUp"] = [];
  a.keys.forEach((k, i) => {
    if (seenStars[k] !== undefined && a.stars[i] > seenStars[k]) starsUp.push({ index: i, gained: a.stars[i] - seenStars[k] });
    seenStars[k] = a.stars[i];
  });
  const first = a.seenPlanet === undefined;
  const unlock = first && a.earned && !a.passed;
  const passedNow = !first && a.seenPlanet! < 2 && a.passed;
  const seenPlanet = a.passed ? 2 : Math.max(a.seenPlanet ?? 0, a.earned || a.seenPlanet !== undefined ? 1 : 0);
  return { starsUp, unlock, passedNow, seenStars, seenPlanet };
}
