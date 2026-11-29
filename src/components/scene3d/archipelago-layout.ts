import type { Level } from "@/engine/types";

/**
 * Composición del archipiélago: dónde está cada uno de los diez mundos, qué silueta tiene su isla y cómo se unen entre sí.
 * Es solo escenografía: el progreso, los desbloqueos y las rutas vienen de los datos de siempre.
 */
export const ISLAND_COUNT = 10;
/** Escala con la que se reduce la isla de misiones al colocarla en el archipiélago. */
export const ISLAND_SCALE = 0.42;

/** Una silueta distinta por mundo (casillas de camino «.», salida S, meta G; «#» = vacío). */
export const SHAPES: string[][] = [
  ["S.......", "#######.", "G......."],
  ["S...#", "#.#.#", "G.#.."],
  ["..S..", ".###.", "..G.."],
  ["S.....", "#####.", "G....."],
  ["S..#G", ".#.#.", "...#."],
  ["S.#..", "..#.#", "#...G"],
  ["#S...", "####.", "G...."],
  ["S....", ".####", "....G"],
  ["S.#.G", "..#..", "....."],
  ["..S..", "#...#", "G...."],
];

export function shapeLevel(index: number): Level {
  return { level: index + 1, challenge: 0, title: "mundo", hint: "", rows: SHAPES[index % SHAPES.length], startDir: 1, allowed: [], par: 0, solution: [] };
}

export type Layout = {
  /** Posición (x, y, z) de cada isla en la escena. */
  pos: [number, number, number][];
  /** Elevación de la cámara en grados y su campo de visión. */
  elev: number;
  fov: number;
  /** Relación alto/ancho que debe tener el contenedor para que todo quede a buen tamaño. */
  ratio: number;
};

/** Panorámico (escritorio): dos filas de cinco; la ruta va de izquierda a derecha delante y vuelve por detrás, subiendo. */
export function wideLayout(): Layout {
  const pos: [number, number, number][] = [];
  const dz = [0, -1.3, 0.4, -1.0, 0.2];
  for (let i = 0; i < 5; i++) pos.push([-10.8 + i * 5.4, 0.2 + (i % 2) * 0.35, 4.4 + dz[i]]);
  for (let i = 0; i < 5; i++) pos.push([10.8 - i * 5.4, 1.9 + (i % 2) * 0.35 + i * 0.2, -4.8 + dz[(i + 2) % 5]]);
  return { pos, elev: 36, fov: 30, ratio: 0.5 };
}

/** Vertical (móvil): una columna en zigzag de arriba (mundo 1) a abajo (mundo 10). */
export function tallLayout(): Layout {
  const pos: [number, number, number][] = [];
  for (let k = 0; k < ISLAND_COUNT; k++) pos.push([k % 2 === 0 ? -2.7 : 2.7, 2.4 - k * 0.22, -26 + k * 5.9]);
  return { pos, elev: 52, fov: 24, ratio: 3.9 };
}

export type SegState = "done" | "next" | "locked";

/**
 * Estado del tramo que lleva al mundo `to`: recorrido (dorado) si el mundo está desbloqueado; el tramo que acaba de abrirse
 * (hacia el mundo actual) late en verde; hacia un mundo bloqueado, apagado.
 */
export function segmentStates(open: boolean[], current: number | null): SegState[] {
  const out: SegState[] = [];
  for (let to = 1; to < open.length; to++) {
    if (!open[to]) out.push("locked");
    else out.push(current !== null && to === current - 1 ? "next" : "done");
  }
  return out;
}

export type IslandStatus = "locked" | "open" | "current" | "done";

export function islandStatus(a: { exists: boolean; open: boolean; current: boolean; done: boolean }): IslandStatus {
  if (!a.exists || !a.open) return "locked";
  if (a.done) return "done";
  if (a.current) return "current";
  return "open";
}

/** Piedras que unen dos islas: puntos a lo largo del arco entre sus bordes. */
export function stonePoints(
  a: { x: number; y: number; z: number; rx: number; rz: number },
  b: { x: number; y: number; z: number; rx: number; rz: number },
  spacing = 0.62,
): { x: number; y: number; z: number }[] {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  const rim = (r: { rx: number; rz: number }) => 1 / Math.sqrt((ux / r.rx) ** 2 + (uz / r.rz) ** 2);
  const s0 = rim(a) * 0.92;
  const s1 = len - rim(b) * 0.92;
  const gap = Math.max(0, s1 - s0);
  const n = Math.max(2, Math.round(gap / spacing));
  const pts: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const s = s0 + gap * u;
    pts.push({ x: a.x + ux * s, y: a.y + (b.y - a.y) * u + Math.sin(Math.PI * u) * 0.45, z: a.z + uz * s });
  }
  return pts;
}
