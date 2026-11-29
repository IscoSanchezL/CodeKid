import type * as THREE from "three";
import type { Tint } from "./assets3d";

/**
 * Composición de cada uno de los diez mundos: qué modelos usa, cómo es su meseta y su agua, qué vida tiene y dónde va cada
 * pieza. Los números son posiciones en la isla (x: oeste–este, z: fondo–frente); el camino ocupa z = −1 y z = +1.
 */
export type Ctx = {
  put: (id: string, x: number, z: number, h: number, ry?: number, tint?: Tint, y?: number, sq?: number) => void;
  /** Escala uniforme (piezas modulares que deben encajar entre sí). */
  putU: (id: string, x: number, z: number, scale: number, ry?: number, tint?: Tint, y?: number) => void;
  shade: (x: number, y: number, z: number, r: number) => void;
  H: (x: number, z: number) => number;
  /** Altura de la cima de la meseta (si hay). */
  MT: number;
  mesaY: number;
  WF: number;
  FZ: number;
  streamZ: number;
  full: boolean;
  T: Spec["tints"];
  r: (a: number, b: number, k: number) => number;
  group: THREE.Group;
  track: <T extends { dispose: () => void }>(o: T) => T;
  fx: ((t: number, dt: number) => void)[];
  uniforms: { uTime: { value: number } };
};

export type Spec = {
  models: string[];
  tints: { nat: Tint; deep: Tint; rock: Tint; flower: Tint; neutral: Tint; a?: Tint; b?: Tint };
  mesa: null | { cx: number; cz: number; rx: number; rz: number; h: number; seed: number; earth: [string, string]; rock: [string, string]; grass: [string, string]; shiftZ?: number; brook?: boolean };
  falls: { x: number; w: number }[];
  lake: null | { x?: number; z?: number; sx: number; sz: number };
  stream: null | { dir: 1 | -1; len?: number };
  water: { deep: string; shallow: string; foam?: string; fall: string; fallFoam?: string; speed?: number; mist?: string };
  ambient:
    | { kind: "none" }
    | { kind: "butterflies"; colors: string[] }
    | { kind: "gulls" }
    | { kind: "points"; count: number; color: string; size: number; motion: "fall" | "rise" | "float"; additive?: boolean; twinkle?: boolean; opacity?: number; box?: { x: number; y0: number; y1: number; z: number } };
  place: (c: Ctx) => void;
};

const NEUTRAL: Tint = { sway: 0 };
const gem = (g: string, dirt: string): Tint => ({ gem: g, dirt, sway: 0 });
const mk = (leaf: string, deep: string, dirt: string, rockLeaf: string, wood = "#b9855c", stone = "#aab2b4"): Spec["tints"] => ({
  nat: { leaf, wood, stone, dirt, sway: 0.03 },
  deep: { leaf: deep, wood, stone, dirt, sway: 0.025 },
  rock: { leaf: rockLeaf, stone, dirt, sway: 0 },
  flower: { leaf, sway: 0.05 },
  neutral: NEUTRAL,
});

// ═════ 1 · Naturaleza (Secuencias) ═══════════════════════════════════════════════════════════════
const W1: Spec = {
  models: [
    "q_tree_common_1", "q_tree_common_2", "q_tree_common_3", "q_tree_common_4", "q_tree_common_5", "q_pine_1", "q_pine_2", "q_pine_3", "q_tree_twisted_1", "q_tree_twisted_2",
    "w_birch_1", "w_birch_3", "w_tree_detailed", "w_tree_tall", "w_rock_large_a", "w_rock_large_c", "w_rock_tall_b", "w_rock_small_a", "w_rock_small_d", "w_log_large", "w_log_stack",
    "w_stump_round", "w_mushroom_red_group", "w_mushroom_tan_group", "w_lily_large", "w_lily_small", "w_flower_red_a", "w_flower_yellow_a", "w_flower_purple_a", "w_bush_detailed",
    "w_bush_large", "w_grass_large", "w_fence_simple", "w_fence_gate", "w_campfire_logs", "w_sign", "w_statue_obelisk", "w_crops_wheat", "w_crops_corn", "w_barn_small", "w_chicken_coop",
    "w_tower_windmill", "w_bench", "w_barrel", "w_crate", "w_stall_cart", "w_bridge_wood", "q_flower_3_group", "q_flower_4_group", "q_well",
  ],
  tints: mk("#58c23e", "#3aa63c", "#b88f63", "#6cbc4c"),
  mesa: { cx: -0.6, cz: -3.6, rx: 4.8, rz: 1.15, h: 1.8, seed: 4, earth: ["#a8744a", "#8a5a38"], rock: ["#b0a395", "#8f8478"], grass: ["#7fd45a", "#4fa83e"] },
  falls: [{ x: -1.4, w: 0.95 }, { x: -4.3, w: 0.42 }, { x: 2.1, w: 0.42 }],
  lake: { sx: 1.15, sz: 0.75 },
  stream: { dir: 1 },
  water: { deep: "#1b86b8", shallow: "#6fe0e8", fall: "#2ec9cf" },
  ambient: { kind: "butterflies", colors: ["#ffb347", "#7ad7ff", "#ff8fd0", "#ffe45c"] },
  place(c) {
    const { put, H, MT, WF, FZ, streamZ, full, r } = c;
    const NAT = c.T.nat;
    const DEEP = c.T.deep;
    const ROCK = c.T.rock;
    const FLOWER = c.T.flower;
    const NEUTRALT = c.T.neutral;
    put("q_tree_common_2", -4.1, -3.7, 2.5, 0.6, NAT, MT);
    put("q_pine_2", -3.0, -3.85, 3.2, 0.2, DEEP, MT);
    put("q_tree_common_5", -1.9, -3.95, 2.9, 0.4, NAT, MT);
    put("q_tree_common_3", -0.2, -3.7, 2.4, 2.1, NAT, MT);
    put("q_tree_common_4", 1.0, -3.75, 2.5, 1, NAT, MT);
    put("q_pine_3", 2.3, -3.8, 3.0, 0.4, DEEP, MT);
    put("q_tree_common_1", 3.0, -3.9, 2.9, 1.2, DEEP, MT);
    put("q_tree_twisted_2", 3.6, -3.6, 2.2, 0.7, NAT, MT);
    put("w_tree_detailed", -3.5, -3.3, 1.5, 2, NAT, MT);
    put("w_bush_large", 1.8, -3.45, 0.5, 2, NAT, MT);
    put("w_bush_large", -3.3, -3.55, 0.5, 1, DEEP, MT);
    put("w_bush_large", -1.0, -3.4, 0.45, 0, DEEP, MT);
    put("w_bush_large", 0.5, -3.3, 0.4, 1, DEEP, MT);
    put("w_rock_large_c", -2.0, -3.3, 0.5, 0.5, ROCK, MT);
    if (full) {
      put("w_flower_red_a", -2.6, -3.2, 0.25, 0.5, FLOWER, MT);
      put("w_flower_yellow_a", 1.8, -3.2, 0.25, 1.5, FLOWER, MT);
      put("w_flower_purple_a", 2.9, -3.3, 0.25, 0.2, FLOWER, MT);
    }
    put("w_rock_large_a", WF - 0.85, FZ + 0.12, 0.5, 1, ROCK);
    put("w_rock_large_c", WF + 0.85, FZ + 0.18, 0.42, 3, ROCK);
    put("w_rock_tall_b", -4.3, -2.2, 0.75, 1, ROCK);
    put("w_rock_large_a", 1.5, -2.25, 0.55, 2, ROCK);
    put("w_rock_tall_b", 3.9, -2.3, 0.5, 0.4, ROCK);
    const forest: [string, number, number, number, Tint][] = [
      ["q_tree_common_1", -4.9, -2.3, 2.5, NAT], ["w_birch_1", -5.1, -0.7, 2.7, NAT], ["q_tree_common_3", -4.8, 0.9, 2.6, NAT], ["q_pine_1", -5.1, 2.2, 3.2, DEEP],
      ["q_tree_twisted_1", -4.3, -1.3, 2.3, DEEP], ["w_birch_3", -4.4, 0.2, 2.4, NAT], ["q_tree_common_5", -4.2, 1.9, 2.2, NAT], ["q_tree_common_4", -4.0, -2.4, 2.1, NAT], ["q_pine_3", -4.7, 3.0, 2.9, DEEP],
    ];
    forest.forEach(([id, x, z, h, tn], i) => put(id, x, z, h, r(0, 6.28, i), tn));
    put("q_tree_common_2", -4.55, -1.5, 2.9, 0.9, NAT);
    put("q_tree_common_4", -4.85, 1.6, 3.1, 2.2, DEEP);
    put("w_tree_detailed", -4.0, 0.9, 1.6, 0.3, NAT);
    put("w_tree_tall", -5.2, 0.2, 2.5, 1.1, DEEP);
    for (const [bx, bz] of [[-3.7, -1.9], [-3.8, 0.4], [-3.7, 1.7], [-4.3, 2.6], [-3.6, -0.7]]) put("w_bush_large", bx, bz, 0.55, bx * 3, DEEP);
    if (full) {
      put("w_mushroom_red_group", -3.7, -0.4, 0.32, 0.4, NEUTRALT);
      put("w_mushroom_tan_group", -3.9, 2.4, 0.3, 1.2, NEUTRALT);
      put("w_log_large", -3.8, 1.2, 0.5, 0.5, NAT);
      put("w_stump_round", -4.0, 2.9, 0.3, 0, NAT);
      put("w_campfire_logs", -2.6, 2.7, 0.4, 0, NAT);
      put("w_bench", -1.9, 2.95, 0.75, 0.1, NAT);
      put("w_barrel", -3.4, 2.4, 0.45, 0, NAT);
      put("w_crate", -3.1, 3.0, 0.4, 0.5, NAT);
      put("w_sign", -3.9, -0.95, 0.6, 0.4, NAT);
    }
    put("w_tower_windmill", 4.7, -1.75, 2.3, -0.4, NEUTRALT);
    put("w_barn_small", 4.75, 1.55, 1.1, -1.35, NEUTRALT);
    put("q_tree_common_2", 5.0, -0.1, 2.4, 0.3, NAT);
    put("q_tree_common_3", 5.2, 2.7, 1.9, 0.3, NAT);
    put("w_bush_large", 5.0, -1.0, 0.5, 1, DEEP);
    if (full) {
      for (let i = 0; i < 5; i++) put("w_fence_simple", 3.95, -0.6 + i * 0.5, 0.42, Math.PI / 2, NAT);
      put("w_fence_gate", 3.95, 1.9, 0.46, Math.PI / 2, NAT);
      for (let i = 0; i < 4; i++) {
        put("w_crops_wheat", 4.35, -0.6 + i * 0.4, 0.45, 0, FLOWER);
        put("w_crops_corn", 4.65, -0.5 + i * 0.4, 0.55, 0, FLOWER);
      }
      put("w_chicken_coop", 3.4, 2.75, 0.65, 0.3, NEUTRALT);
      put("w_crate", 5.0, 2.7, 0.4, 0.5, NAT);
      put("w_stall_cart", 2.4, 3.0, 0.8, -0.6, NAT);
      put("q_well", 4.9, 0.8, 0.85, 0, NEUTRALT);
    }
    put("w_bridge_wood", 2.4, streamZ, 0.62, Math.PI / 2, NAT, H(2.4, streamZ) + 0.02);
    if (full) {
      put("w_statue_obelisk", 0.1, 0, 0.62, 0, NAT);
      put("w_bench", -1.9, 0.02, 0.6, 0, NAT);
    }
    const flowers = ["w_flower_red_a", "w_flower_yellow_a", "w_flower_purple_a", "q_flower_3_group", "q_flower_4_group"];
    const spots: [number, number][] = [[-3, 0], [-2.3, 0.05], [-0.9, -0.05], [-0.4, 0.05], [0.8, 0.05], [1.3, 0], [2.1, 0.05], [2.9, 0], [-3.1, 3.2], [-1.4, 3.35], [-0.4, 3.1], [0.5, 3.3], [1.2, 3.05], [2.0, 2.2], [-0.9, 2.2], [0.1, 2.3], [3.2, 1.6], [-2.1, 2.3]];
    (full ? spots : []).forEach(([x, z], i) => {
      put(flowers[i % flowers.length], x, z, 0.28 + (i % 3) * 0.05, r(0, 6.28, i + 3), FLOWER);
      if (i % 2 === 0) put("w_grass_large", x + 0.22, z + 0.12, 0.3, i, NAT);
    });
    put("w_bush_large", -1.0, 3.4, 0.5, 0, NAT);
    put("w_bush_large", 1.6, 3.3, 0.5, 0.7, DEEP);
    put("w_bush_large", 3.6, 3.2, 0.5, 0.7, DEEP);
    put("w_rock_large_c", 5.0, 2.1, 0.5, 2, ROCK);
    if (full) {
      put("w_bush_detailed", 1.8, 0.0, 0.38, 0.5, NAT);
      put("w_rock_small_a", 0.6, 3.5, 0.28, 1, ROCK);
      put("w_rock_small_d", -2.3, 3.4, 0.3, 0, ROCK);
      put("w_lily_large", WF - 0.45, FZ + 0.45, 0.2, 0.4, NEUTRALT, H(WF, FZ + 0.4) + 0.03);
      put("w_lily_small", WF + 0.35, FZ + 0.55, 0.14, 1.4, NEUTRALT, H(WF, FZ + 0.5) + 0.03);
      put("w_lily_small", WF, FZ + 0.72, 0.12, 2.4, NEUTRALT, H(WF, FZ + 0.65) + 0.03);
      put("w_rock_small_d", WF - 0.9, FZ + 0.55, 0.25, 0, ROCK);
      put("w_log_stack", 0.2, -1.95, 0.35, 0.3, NAT);
    }
  },
};

// ═════ 2 · Bosque encantado (Bucles) ═════════════════════════════════════════════════════════════
const W2: Spec = {
  models: [
    "q_tree_twisted_1", "q_tree_twisted_2", "q_tree_twisted_3", "q_tree_common_1", "q_tree_common_3", "q_pine_1", "q_pine_2", "q_pine_3", "w_tree_oak_dark", "w_tree_detailed_dark", "w_tree_tall_dark",
    "w_tree_pine_round_a", "w_tree_pine_round_c", "w_mushroom_red_tall", "w_mushroom_tan_tall", "w_mushroom_red_group", "w_mushroom_tan_group", "w_stump_old_tall", "w_statue_head", "w_tent_small",
    "w_campfire_logs", "w_log_large", "w_log_stack", "w_stump_round", "w_bush_large", "w_bush_detailed", "w_rock_large_a", "w_rock_large_c", "w_rock_tall_b", "w_bridge_wood", "w_lily_large", "w_lily_small",
    "w_flower_purple_a", "w_flower_yellow_a", "q_fern", "q_plant_1_big",
  ],
  tints: mk("#3f9a45", "#2a7a3a", "#7a7566", "#4a8a45", "#9a6a44", "#9aa39a"),
  mesa: { cx: 0.9, cz: -3.6, rx: 3.9, rz: 1.15, h: 1.5, seed: 11, earth: ["#6a5a3a", "#4e3f28"], rock: ["#7d8a72", "#5f6b58"], grass: ["#4f9a4a", "#2f7a3a"] },
  falls: [{ x: 1.6, w: 0.85 }, { x: -1.5, w: 0.4 }],
  lake: { sx: 1.1, sz: 0.72 },
  stream: { dir: -1 },
  water: { deep: "#1d7a8a", shallow: "#5fd0c0", fall: "#35b8a8" },
  ambient: { kind: "points", count: 46, color: "#eaff8a", size: 0.16, motion: "float", additive: true, twinkle: true },
  place(c) {
    const { put, H, MT, WF, FZ, streamZ, full } = c;
    const { nat: NAT, deep: DEEP, rock: ROCK, flower: FLOWER, neutral: N } = c.T;
    // cima: bosque oscuro y viejo
    put("w_tree_oak_dark", -2.7, -3.8, 2.0, 0.4, DEEP, MT);
    put("q_tree_twisted_3", -1.4, -3.9, 2.6, 1.0, DEEP, MT);
    put("q_pine_2", -0.1, -3.9, 3.2, 0.3, DEEP, MT);
    put("w_tree_detailed_dark", 3.2, -3.7, 1.9, 2, DEEP, MT);
    put("q_tree_common_3", 2.4, -3.95, 2.8, 0.6, NAT, MT);
    put("w_tree_tall_dark", -3.6, -3.4, 2.6, 0.7, DEEP, MT);
    put("w_mushroom_red_tall", -0.6, -3.3, 0.8, 0.5, N, MT);
    put("w_mushroom_tan_tall", 3.8, -3.2, 0.7, 1.2, N, MT);
    put("w_statue_head", 0.3, -3.1, 0.7, 0.4, ROCK, MT);
    put("w_bush_large", 1.0, -3.3, 0.5, 1, DEEP, MT);
    put("w_bush_large", -2.1, -3.2, 0.5, 2, DEEP, MT);
    // pie de la meseta
    put("w_rock_large_a", WF - 0.9, FZ + 0.12, 0.5, 1, ROCK);
    put("w_rock_large_c", WF + 0.85, FZ + 0.18, 0.42, 3, ROCK);
    put("w_mushroom_red_tall", 3.4, -2.25, 0.95, 0.8, N);
    put("w_mushroom_tan_tall", -3.4, -2.25, 0.8, 2.0, N);
    put("w_stump_old_tall", 3.9, -2.0, 0.7, 0, NAT);
    // bosque profundo del oeste y del este (gran densidad)
    const west: [string, number, number, number, Tint][] = [
      ["w_tree_oak_dark", -4.9, -2.2, 2.4, DEEP], ["q_tree_twisted_1", -5.1, -0.5, 2.9, DEEP], ["w_tree_tall_dark", -4.8, 1.1, 3.0, DEEP], ["q_pine_1", -5.0, 2.3, 3.5, DEEP], ["w_tree_detailed_dark", -4.2, -1.6, 2.0, DEEP],
      ["q_tree_common_1", -4.3, 0.1, 2.8, NAT], ["w_tree_pine_round_a", -4.4, 1.9, 2.0, DEEP], ["q_tree_twisted_2", -4.6, 3.0, 2.5, DEEP],
    ];
    west.forEach(([id, x, z, h, t], i) => put(id, x, z, h, i * 1.3, t));
    const east: [string, number, number, number, Tint][] = [
      ["q_tree_twisted_3", 5.0, -2.0, 2.8, DEEP], ["w_tree_oak_dark", 5.1, 0.0, 2.3, DEEP], ["q_pine_3", 4.9, 1.9, 3.2, DEEP], ["w_tree_tall_dark", 4.4, 2.9, 2.6, DEEP], ["w_tree_pine_round_c", 4.4, -0.9, 1.9, DEEP],
    ];
    east.forEach(([id, x, z, h, t], i) => put(id, x, z, h, i * 0.9, t));
    for (const [bx, bz, bs] of [[-3.8, -1.3, 0.55], [-3.8, 0.8, 0.55], [-3.9, 2.0, 0.5], [4.0, -1.6, 0.5], [4.0, 0.7, 0.55], [3.9, 2.4, 0.5]] as const) put("w_bush_large", bx, bz, bs, bx * 3, DEEP);
    // campamento del bosque (suroeste) y claro con la estatua musgosa
    put("w_tent_small", -2.5, 2.7, 0.8, 0.4, NAT);
    put("w_campfire_logs", -1.5, 2.8, 0.38, 0, NAT);
    put("w_log_large", -0.7, 3.0, 0.5, 1.4, NAT);
    put("w_mushroom_red_group", 0.6, 3.0, 0.35, 0.2, N);
    put("w_mushroom_tan_tall", 1.6, 2.9, 0.75, 1.4, N);
    put("w_mushroom_red_tall", 2.7, 2.8, 0.9, 0.6, N);
    put("w_stump_round", -3.2, 3.1, 0.3, 0, NAT);
    put("q_plant_1_big", -1.0, 2.2, 0.5, 0.4, NAT);
    put("q_fern", 1.2, 2.3, 0.4, 1, NAT);
    put("q_fern", 3.2, 2.2, 0.4, 2, NAT);
    put("w_bush_large", -0.2, 3.5, 0.5, 0, DEEP);
    put("w_bridge_wood", -2.0, streamZ, 0.62, Math.PI / 2, NAT, H(-2.0, streamZ) + 0.02);
    if (full) {
      put("w_mushroom_red_group", -2.0, 0, 0.3, 0.3, N);
      put("w_mushroom_tan_group", 0.5, 0, 0.3, 1, N);
      put("w_flower_purple_a", 1.5, 0.05, 0.28, 0, FLOWER);
      put("w_flower_yellow_a", -1.0, 0.05, 0.28, 1, FLOWER);
      put("w_lily_large", WF - 0.45, FZ + 0.45, 0.2, 0.4, N, H(WF, FZ + 0.4) + 0.03);
      put("w_lily_small", WF + 0.35, FZ + 0.55, 0.14, 1.4, N, H(WF, FZ + 0.5) + 0.03);
      put("w_log_stack", -3.2, -2.0, 0.35, 0.3, NAT);
    }
  },
};

// ═════ 3 · Desierto y playa (Condicionales) ══════════════════════════════════════════════════════
const W3: Spec = {
  models: [
    "w_palm_tall", "w_palm_short", "w_palm_bend", "w_tree_palm_tall", "w_cactus_tall", "w_cactus_short", "w_rocks_sand_a", "w_rocks_sand_b", "w_rocks_sand_c", "w_ship_wreck", "w_ship_small", "w_dock",
    "w_tower_watch", "w_pirate_chest", "w_pirate_barrel", "w_pirate_flag", "w_cannon", "w_boat_row", "w_statue_column_dmg", "w_statue_obelisk", "w_rock_large_a", "w_rock_large_c", "w_rock_tall_b",
    "q_ruin_arch_round", "q_ruin_column", "w_bush_large", "w_canoe", "w_crate", "w_barrel",
  ],
  tints: mk("#58b84a", "#3d9a40", "#d2a86e", "#e6cf8a", "#a8744a", "#d6c9a8"),
  mesa: { cx: 5.0, cz: -1.0, rx: 1.15, rz: 2.9, h: 1.7, seed: 21, earth: ["#d9b072", "#b98a4e"], rock: ["#e6c48a", "#c9a064"], grass: ["#f0d894", "#e2c070"], brook: false },
  falls: [],
  lake: { x: 2.9, z: 2.55, sx: 1.55, sz: 1.0 },
  stream: null,
  water: { deep: "#14a0b8", shallow: "#7be8e8", fall: "#2ec9cf" },
  ambient: { kind: "gulls" },
  place(c) {
    const { put, MT } = c;
    const { nat: NAT, deep: DEEP, rock: ROCK, neutral: N } = c.T;
    // meseta de arenisca (este): atalaya y palmeras
    put("w_tower_watch", 5.0, -1.3, 1.25, 0.6, N, MT);
    put("w_palm_tall", 5.1, -2.6, 2.0, 0.4, NAT, MT);
    put("w_cactus_tall", 4.8, 0.2, 0.9, 0, NAT, MT);
    put("w_pirate_flag", 4.6, -2.0, 1.2, 0, N, MT);
    // oasis: palmeras y muelle
    put("w_palm_tall", 1.8, 2.6, 2.4, 0.3, NAT);
    put("w_palm_short", 3.9, 2.9, 1.7, 1.6, NAT);
    put("w_palm_bend", 2.2, 3.4, 1.9, 2.4, DEEP);
    put("w_tree_palm_tall", 4.0, 1.6, 2.5, 0.8, NAT);
    put("w_dock", 2.6, 1.95, 0.8, 0.0, N);
    put("w_boat_row", 3.3, 2.7, 0.5, 0.7, N);
    // costa oeste: naufragio y campamento pirata
    put("w_ship_wreck", -4.5, 2.5, 1.5, 0.9, N);
    put("w_cannon", -3.0, 2.9, 0.45, 0.4, N);
    put("w_pirate_chest", -2.3, 2.8, 0.38, 0.2, N);
    put("w_pirate_barrel", -3.3, 2.0, 0.42, 0, N);
    put("w_crate", -2.7, 2.2, 0.38, 0.7, N);
    put("w_pirate_flag", -3.7, 1.7, 1.5, 0.3, N);
    // dunas con cactus y roca
    for (const [x, z, h, k] of [[-4.6, -0.6, 0.8, 0], [-4.2, -2.3, 0.65, 1], [-1.0, -2.3, 0.55, 2], [1.2, -2.5, 0.7, 3], [3.4, -2.7, 0.6, 4], [0.0, 3.3, 0.5, 5]] as const) put(k % 2 ? "w_cactus_short" : "w_cactus_tall", x, z, h, k, NAT);
    put("w_rocks_sand_a", -3.4, -2.5, 0.6, 0.5, ROCK);
    put("w_rocks_sand_b", 0.4, -2.6, 0.55, 1.5, ROCK);
    put("w_rocks_sand_c", 4.2, 3.2, 0.5, 2.2, ROCK);
    put("w_rocks_sand_b", -4.9, 0.9, 0.6, 0.9, ROCK);
    put("w_rock_tall_b", -1.8, -2.1, 0.7, 1, ROCK);
    put("w_rock_large_a", 3.6, -2.4, 0.55, 2, ROCK);
    // ruinas del templo
    put("w_statue_column_dmg", -4.6, -1.6, 1.1, 0, ROCK);
    put("w_statue_column_dmg", -3.8, -2.7, 0.9, 1, ROCK);
    put("q_ruin_arch_round", -2.0, -3.0, 1.6, 0.1, ROCK);
    put("w_statue_obelisk", 1.8, -3.1, 0.9, 0, ROCK);
    put("w_bush_large", 0.9, 3.3, 0.45, 0.6, DEEP);
    put("w_palm_short", -1.5, 3.3, 1.5, 0.8, DEEP);
    put("w_palm_tall", -4.8, 1.4, 2.4, 1.1, NAT);
  },
};

// ═════ 4 · Cristales (Funciones) ═════════════════════════════════════════════════════════════════
const W4: Spec = {
  models: [
    "w_crystals", "w_crystals_large_a", "w_crystals_large_b", "w_space_rock_a", "w_meteor", "w_jewel", "w_star", "w_statue_ring", "w_stone_tall_a", "w_tree_pine_round_a", "w_tree_pine_round_c",
    "w_rock_tall_b", "w_rock_large_a", "w_rock_large_c", "w_statue_obelisk", "q_ruin_arch_gothic", "q_ruin_column", "w_bush_large", "w_mushroom_tan_tall", "w_mushroom_red_tall", "q_fern",
  ],
  tints: mk("#a98bff", "#7a63e0", "#8f7cc0", "#c6a6ff", "#7a5aa8", "#c9bff0"),
  mesa: { cx: -4.4, cz: -0.4, rx: 1.45, rz: 3.3, h: 1.9, seed: 31, earth: ["#6f4fa8", "#4a3374"], rock: ["#8a78b8", "#5c4c8a"], grass: ["#c6a6ff", "#9a7be8"], brook: false },
  falls: [],
  lake: { x: 3.2, z: -2.5, sx: 1.3, sz: 0.85 },
  stream: null,
  water: { deep: "#3f46d8", shallow: "#7be0ff", foam: "#e8f9ff", fall: "#7be0ff" },
  ambient: { kind: "points", count: 40, color: "#ffffff", size: 0.15, motion: "float", additive: true, twinkle: true },
  place(c) {
    const { put, MT } = c;
    const { nat: NAT, deep: DEEP, rock: ROCK, neutral: N } = c.T;
    const GV = gem("#a77bff", "#6a58a8");
    const GC = gem("#59e6f0", "#6a58a8");
    const GP = gem("#ff8fe0", "#6a58a8");
    // meseta oeste: corona de cristales y arco
    put("w_crystals_large_a", -4.4, -2.0, 1.6, 0.4, GV, MT);
    put("w_crystals_large_b", -4.5, -0.6, 1.9, 1.0, GC, MT);
    put("w_crystals_large_a", -4.2, 1.0, 1.5, 2.2, GP, MT);
    put("w_crystals", -4.7, 2.0, 0.9, 0.6, GV, MT);
    put("q_ruin_arch_gothic", -4.4, 0.3, 1.5, Math.PI / 2, ROCK, MT);
    put("w_tree_pine_round_a", -4.0, -1.5, 1.7, 0, NAT, MT);
    // bosque de árboles de cristal (violeta y turquesa)
    for (const [x, z, h, i] of [[-3.0, -2.6, 2.0, 0], [-1.6, -3.1, 2.6, 1], [0.0, -3.3, 2.2, 2], [1.4, -3.0, 2.8, 3], [-3.3, 2.6, 2.2, 4], [4.7, -2.0, 2.4, 5], [5.0, 0.4, 2.0, 6], [4.5, 2.6, 2.6, 7]] as const)
      put(i % 2 ? "w_tree_pine_round_c" : "w_tree_pine_round_a", x, z, h, i, i % 3 ? NAT : DEEP);
    // grandes cuarzos alrededor
    put("w_crystals_large_b", -2.4, -2.1, 1.2, 0.2, GC);
    put("w_crystals_large_a", 0.8, -2.3, 1.0, 1.7, GP);
    put("w_crystals_large_b", 4.2, 0.9, 1.1, 0.8, GV);
    put("w_crystals_large_a", -1.2, 3.0, 1.0, 2.6, GC);
    put("w_crystals_large_b", 2.8, 3.1, 1.3, 1.1, GP);
    put("w_crystals", -3.8, 2.0, 0.6, 0.3, GV);
    put("w_crystals", 3.4, -1.9, 0.55, 2.0, GC);
    put("w_crystals", 0.2, 0.0, 0.5, 0.7, GP);
    put("w_crystals", -2.0, 0.0, 0.5, 1.7, GV);
    put("w_crystals", 1.7, 0.0, 0.5, 2.7, GC);
    // lago luminoso: anillo de piedras y estatua
    put("w_statue_ring", 2.0, -2.4, 0.9, 0, ROCK);
    put("w_rock_tall_b", 4.3, -2.7, 0.6, 1, ROCK);
    put("w_stone_tall_a", 2.4, -3.0, 0.9, 0.3, ROCK);
    put("w_space_rock_a", 3.6, -3.1, 0.7, 2, ROCK);
    put("w_meteor", -0.8, 3.3, 0.45, 0, ROCK);
    put("w_rock_large_a", 4.9, 3.1, 0.5, 2, ROCK);
    put("w_mushroom_tan_tall", 1.0, 3.3, 0.6, 0.5, N);
    put("w_mushroom_red_tall", -2.0, 3.2, 0.55, 1.5, N);
    put("q_ruin_column", 0.6, -2.2, 1.0, 0, ROCK);
    put("q_ruin_column", -0.8, -2.0, 0.8, 1, ROCK);
    // gemas flotantes (suben y bajan)
    put("w_jewel", -2.2, 0.0, 0.45, 0.4, N, c.H(-2.2, 0) + 0.9);
    put("w_jewel", 2.4, 0.0, 0.4, 1.4, N, c.H(2.4, 0) + 1.1);
    put("w_star", 0.4, -2.6, 0.4, 0, N, c.H(0.4, -2.6) + 1.2);
    put("w_bush_large", 3.8, 3.3, 0.45, 0, DEEP);
    put("q_fern", -4.9, 2.9, 0.5, 0, NAT);
  },
};

// ═════ 5 · Volcán (Variables y operadores) ═══════════════════════════════════════════════════════
const W5: Spec = {
  models: [
    "w_rocks_tall", "w_rocks_gr", "w_pine_crooked", "w_crypt_small", "w_pillar_obelisk", "w_fire_basket", "w_anvil", "w_cauldron", "w_torch", "w_crater", "w_meteor", "w_lightpost", "w_rock_large_a",
    "w_rock_large_c", "w_rock_tall_b", "w_stone_tall_c", "q_tree_dead_1", "q_tree_dead_2", "q_tree_dead_3", "q_ruin_arch_gothic", "q_ruin_column", "w_crystals_large_a", "w_crystals", "w_bridge_wood",
    "w_cliff_rock", "w_cliff_large_rock",
  ],
  tints: mk("#5a4a3a", "#43362c", "#4a3f44", "#4a4036", "#5a4636", "#8a7f84"),
  mesa: { cx: -0.4, cz: -3.6, rx: 4.9, rz: 1.2, h: 2.2, seed: 41, earth: ["#3a2c30", "#2a2024"], rock: ["#5a4a50", "#3c3036"], grass: ["#4a3f44", "#352c30"] },
  falls: [{ x: 0.6, w: 1.0 }, { x: -3.6, w: 0.5 }, { x: 3.6, w: 0.5 }],
  lake: { sx: 1.25, sz: 0.8 },
  stream: { dir: -1 },
  water: { deep: "#b32308", shallow: "#ffb33a", foam: "#ffe27a", fall: "#ff6a1a", fallFoam: "#ffe9a0", speed: 0.7, mist: "#ffb070" },
  ambient: { kind: "points", count: 46, color: "#ff9a3d", size: 0.17, motion: "rise", additive: true, box: { x: 5, y0: 0.2, y1: 3.6, z: 3.4 } },
  place(c) {
    const { put, H, MT, WF, FZ, streamZ } = c;
    const { nat: NAT, rock: ROCK, neutral: N } = c.T;
    const GF = gem("#ff8a2a", "#4a3f44");
    const DEAD: Tint = { mul: "#6e5a48", sway: 0 };
    // cima: bosque quemado y cráteres
    put("w_pine_crooked", -3.8, -3.8, 2.3, 0.3, DEAD, MT);
    put("q_tree_dead_1", -2.4, -3.9, 2.6, 0.8, NAT, MT);
    put("q_tree_dead_3", 1.8, -3.9, 2.5, 1.4, NAT, MT);
    put("w_pine_crooked", 3.2, -3.7, 2.1, 2.0, DEAD, MT);
    put("w_crater", -1.2, -3.5, 1.6, 0, ROCK, MT);
    put("w_crater", 2.6, -3.3, 1.3, 0, ROCK, MT);
    put("w_rocks_tall", -0.4, -3.8, 1.2, 0.4, ROCK, MT);
    put("w_meteor", 0.6, -3.2, 0.5, 0, ROCK, MT);
    put("w_fire_basket", -3.0, -3.1, 0.55, 0, N, MT);
    put("w_fire_basket", 3.9, -3.2, 0.55, 0, N, MT);
    put("w_crystals_large_a", -2.0, -3.1, 0.9, 0.3, GF, MT);
    // pie de la meseta
    put("w_rocks_tall", WF - 1.0, FZ + 0.1, 0.9, 1, ROCK);
    put("w_rocks_gr", WF + 1.0, FZ + 0.2, 0.7, 2, ROCK);
    put("w_rocks_tall", -4.2, -2.3, 1.1, 0.5, ROCK);
    put("w_rock_large_a", 2.4, -2.3, 0.6, 1, ROCK);
    put("w_rock_tall_b", 4.3, -2.3, 0.7, 1.6, ROCK);
    // forja (este): cripta convertida en fragua con yunque, caldero y antorchas
    put("w_crypt_small", 4.6, -1.0, 1.4, -0.5, N);
    put("w_anvil", 4.0, 0.3, 0.4, 1.0, N);
    put("w_cauldron", 4.7, 1.2, 0.5, 0, N);
    put("w_fire_basket", 3.9, 2.0, 0.55, 0, N);
    put("w_torch", 4.5, 2.5, 0.8, 0, N);
    put("w_pillar_obelisk", 4.9, 2.9, 1.2, 0, ROCK);
    // oeste: árboles muertos y rocas volcánicas
    for (const [id, x, z, h, k] of [["q_tree_dead_2", -4.9, -1.8, 2.7, 0], ["w_pine_crooked", -5.0, -0.2, 2.5, 1], ["q_tree_dead_1", -4.7, 1.2, 2.6, 2], ["q_tree_dead_3", -5.0, 2.6, 2.4, 3], ["w_pine_crooked", -4.0, 2.9, 2.0, 4]] as const) put(id, x, z, h, k * 1.7, id.startsWith("w_") ? DEAD : NAT);
    put("w_rocks_gr", -3.8, 0.4, 0.55, 0.3, ROCK);
    put("w_rocks_tall", -4.2, 1.8, 0.9, 1.1, ROCK);
    put("w_lightpost", -3.2, -0.7, 0.9, 0, N);
    // frente: brasas, rocas y cristales de fuego
    put("w_crystals", -1.5, 3.1, 0.6, 0.4, GF);
    put("w_crystals_large_a", 0.8, 3.3, 0.9, 2.0, GF);
    put("w_rocks_gr", -2.7, 3.2, 0.5, 0, ROCK);
    put("w_rocks_gr", 2.1, 3.2, 0.55, 1.4, ROCK);
    put("w_fire_basket", -0.4, 2.7, 0.5, 0, N);
    put("w_bridge_wood", -2.0, streamZ, 0.62, Math.PI / 2, NAT, H(-2.0, streamZ) + 0.02);
    put("q_ruin_arch_gothic", 2.4, 3.0, 1.2, 0, ROCK);
  },
};

// ═════ 6 · Fantástico / algodón de azúcar (Listas y datos) ═══════════════════════════════════════
const W6: Spec = {
  models: [
    "w_candy_cane_red", "w_candy_cane_green", "w_present_round", "w_present_cube", "w_gingerbread", "w_cupcake", "w_donut", "w_icecream", "w_cake", "w_cookie", "w_tree_simple", "w_tree_small",
    "w_tree_thin", "w_tree_plateau", "w_mushroom_red_group", "w_mushroom_red_tall", "w_mushroom_tan_tall", "w_bush_large", "w_rock_large_a", "w_rock_large_c", "w_rock_tall_b", "w_bridge_wood",
    "w_flower_red_a", "w_flower_purple_a", "w_flower_yellow_a", "w_statue_ring",
  ],
  tints: mk("#ff9ccb", "#e86fb0", "#e8a0c0", "#ffc2e2", "#d98aa8", "#ffd9ec"),
  mesa: { cx: 0.2, cz: -3.6, rx: 4.4, rz: 1.15, h: 1.5, seed: 51, earth: ["#d98aa8", "#a85a82"], rock: ["#f0b8d0", "#d98aa8"], grass: ["#ffc2e2", "#ff8cc4"] },
  falls: [{ x: 1.8, w: 0.85 }, { x: -2.2, w: 0.4 }],
  lake: { sx: 1.1, sz: 0.72 },
  stream: { dir: -1, len: 6.8 },
  water: { deep: "#ff7ac4", shallow: "#ffd1ec", foam: "#ffffff", fall: "#ffb3dc", fallFoam: "#ffffff", mist: "#ffe3f3" },
  ambient: { kind: "points", count: 40, color: "#ffd1e8", size: 0.18, motion: "fall", opacity: 0.9, box: { x: 5, y0: 0.2, y1: 3.4, z: 3.4 } },
  place(c) {
    const { put, H, MT, WF, FZ, streamZ } = c;
    const { nat: NAT, deep: DEEP, rock: ROCK, neutral: N } = c.T;
    // cima: árboles de algodón y un pastel gigante
    put("w_tree_simple", -3.4, -3.8, 2.2, 0.4, NAT, MT);
    put("w_tree_small", -2.2, -3.6, 1.6, 1.0, DEEP, MT);
    put("w_tree_plateau", -0.9, -3.9, 2.0, 0.3, NAT, MT);
    put("w_tree_simple", 0.6, -3.9, 2.5, 1.7, DEEP, MT);
    put("w_tree_thin", 2.6, -3.8, 2.2, 0.6, NAT, MT);
    put("w_tree_small", 3.6, -3.4, 1.7, 2.4, DEEP, MT);
    put("w_cake", -0.2, -3.2, 0.9, 0.3, N, MT);
    put("w_candy_cane_red", 1.4, -3.2, 0.8, 0.6, N, MT);
    put("w_candy_cane_green", -2.8, -3.0, 0.75, 1.8, N, MT);
    put("w_bush_large", 1.2, -3.0, 0.45, 0, DEEP, MT);
    // pie de la meseta
    put("w_donut", WF - 0.9, FZ + 0.15, 0.55, 0.3, N);
    put("w_rock_large_a", WF + 0.9, FZ + 0.15, 0.5, 1, ROCK);
    put("w_rock_tall_b", -4.0, -2.3, 0.7, 1, ROCK);
    put("w_rock_large_c", 3.9, -2.3, 0.5, 2, ROCK);
    // bosque dulce oeste y este
    for (const [id, x, z, h, k] of [["w_tree_simple", -4.9, -2.0, 2.4, 0], ["w_tree_small", -4.3, -1.0, 1.7, 1], ["w_tree_thin", -5.0, 0.2, 2.6, 2], ["w_tree_plateau", -4.4, 1.3, 2.0, 3], ["w_tree_simple", -4.9, 2.4, 2.5, 4], ["w_tree_small", -3.9, 2.9, 1.6, 5]] as const) put(id, x, z, h, k * 1.1, k % 2 ? DEEP : NAT);
    for (const [id, x, z, h, k] of [["w_tree_thin", 5.0, -1.8, 2.5, 0], ["w_tree_simple", 5.1, 0.2, 2.3, 1], ["w_tree_small", 4.5, 1.6, 1.6, 2], ["w_tree_plateau", 5.0, 2.8, 2.0, 3]] as const) put(id, x, z, h, k * 1.3, k % 2 ? DEEP : NAT);
    // pueblo de golosinas
    put("w_cupcake", 4.4, -0.7, 1.5, 0.5, N);
    put("w_cupcake", -3.7, 0.4, 1.2, 1.4, N);
    put("w_icecream", 4.6, 0.9, 1.3, 0.3, N);
    put("w_icecream", -3.9, 1.8, 1.1, 2.0, N);
    put("w_donut", 3.0, 3.0, 0.5, 0.8, N);
    put("w_donut", -2.6, 3.1, 0.5, 2.0, N);
    put("w_cookie", 1.2, 3.1, 0.4, 0, N);
    put("w_gingerbread", -1.2, 2.8, 0.7, 0.4, N);
    put("w_gingerbread", 0.8, 2.6, 0.7, -0.5, N);
    for (let i = 0; i < 6; i++) put(i % 2 ? "w_candy_cane_green" : "w_candy_cane_red", -3.6 + i * 1.5, 3.45, 0.9 + (i % 3) * 0.15, i * 0.3, N);
    put("w_present_round", 2.2, 2.4, 0.5, 0.4, N);
    put("w_present_cube", 2.7, 2.7, 0.45, 1.0, N);
    put("w_present_round", -2.0, 2.3, 0.45, 2.2, N);
    put("w_mushroom_red_tall", 3.6, 3.1, 0.8, 1.2, N);
    put("w_mushroom_tan_tall", -3.2, 2.2, 0.7, 0.2, N);
    put("w_statue_ring", 0.1, -2.0, 0.8, 0, ROCK);
    put("w_bridge_wood", -2.0, streamZ, 0.62, Math.PI / 2, NAT, H(-2.0, streamZ) + 0.02);
    put("w_bush_large", 1.8, 3.4, 0.5, 0.5, DEEP);
  },
};

// ═════ 7 · Hielo (Lógica avanzada) ═══════════════════════════════════════════════════════════════
const W7: Spec = {
  models: [
    "w_tree_pine_snow", "w_tree_snow", "w_tree_pine_snow_small", "w_birch_snow_1", "w_birch_snow_3", "w_birch_dead_snow", "w_snowman", "w_snow_pile", "w_snow_bunker", "w_sled", "w_reindeer", "w_holiday_rocks",
    "w_holiday_lantern", "w_present_cube", "w_present_round", "w_crystals_large_a", "w_crystals_large_b", "w_crystals", "w_candy_cane_red", "w_rock_large_a", "w_rock_tall_b", "w_bridge_wood", "w_campfire_logs",
    "w_log_stack",
  ],
  tints: mk("#2e8a62", "#1f6e52", "#a8c6e0", "#f2fbff", "#8a6a50", "#dff0fb"),
  mesa: { cx: 0.4, cz: -3.6, rx: 4.5, rz: 1.15, h: 2.0, seed: 61, earth: ["#7fa4c8", "#5a7fa8"], rock: ["#c9e0f2", "#a8c6e0"], grass: ["#ffffff", "#e6f2fb"] },
  falls: [{ x: -1.0, w: 0.9 }, { x: 2.6, w: 0.4 }],
  lake: { sx: 1.2, sz: 0.78 },
  stream: { dir: 1 },
  water: { deep: "#7fc0e8", shallow: "#f2fbff", foam: "#ffffff", fall: "#cfeaff", fallFoam: "#ffffff", speed: 0.1, mist: "#eaf7ff" },
  ambient: { kind: "points", count: 70, color: "#ffffff", size: 0.15, motion: "fall", opacity: 0.95, box: { x: 5.5, y0: 0.1, y1: 4.0, z: 4 } },
  place(c) {
    const { put, H, MT, WF, FZ, streamZ } = c;
    const { nat: NAT, rock: ROCK, neutral: N } = c.T;
    const GI = gem("#8fe8ff", "#bcd8ee");
    // cima nevada
    put("w_tree_pine_snow", -3.4, -3.8, 2.8, 0.2, N, MT);
    put("w_tree_pine_snow", -2.0, -3.9, 3.3, 1.0, N, MT);
    put("w_birch_snow_1", 1.0, -3.8, 2.6, 0.5, N, MT);
    put("w_tree_pine_snow", 2.2, -3.9, 3.0, 0.7, N, MT);
    put("w_tree_snow", 3.5, -3.6, 2.2, 0.4, N, MT);
    put("w_tree_pine_snow_small", -0.6, -3.3, 1.5, 0.9, N, MT);
    put("w_crystals_large_b", 0.0, -3.4, 1.5, 0.3, GI, MT);
    put("w_crystals_large_a", -2.7, -3.1, 1.0, 1.6, GI, MT);
    put("w_snow_pile", 1.8, -3.1, 0.5, 0, N, MT);
    // pie de la meseta
    put("w_holiday_rocks", WF - 1.0, FZ + 0.12, 0.6, 1, N);
    put("w_crystals_large_a", WF + 0.95, FZ + 0.15, 0.9, 0.8, GI);
    put("w_rock_tall_b", -4.1, -2.3, 0.7, 1, ROCK);
    put("w_crystals_large_b", 3.9, -2.4, 1.1, 2.0, GI);
    // bosque helado
    for (const [id, x, z, h, k] of [["w_tree_pine_snow", -4.9, -2.0, 3.0, 0], ["w_birch_snow_3", -5.0, -0.4, 2.7, 1], ["w_tree_pine_snow", -4.6, 1.1, 3.2, 2], ["w_birch_dead_snow", -5.0, 2.3, 2.5, 3], ["w_tree_pine_snow_small", -4.1, -1.2, 1.7, 4], ["w_tree_snow", -4.2, 2.8, 2.0, 5]] as const) put(id, x, z, h, k * 1.2, N);
    for (const [id, x, z, h, k] of [["w_tree_pine_snow", 5.0, -1.9, 3.0, 0], ["w_birch_snow_1", 5.2, 0.0, 2.6, 1], ["w_tree_pine_snow", 4.7, 1.9, 2.8, 2], ["w_tree_pine_snow_small", 4.2, 3.0, 1.6, 3]] as const) put(id, x, z, h, k * 1.4, N);
    // aldea invernal: iglú, muñecos, trineo y renos
    put("w_snow_bunker", 4.4, 0.4, 1.1, -0.8, N);
    put("w_snowman", -3.4, 2.5, 0.9, 0.5, N);
    put("w_snowman", 3.3, 2.9, 0.75, -0.4, N);
    put("w_sled", -2.4, 3.1, 0.5, 0.9, N);
    put("w_reindeer", -1.3, 2.8, 0.8, 0.4, N);
    put("w_reindeer", 1.6, 3.0, 0.7, -0.6, N);
    put("w_holiday_lantern", -0.2, 2.5, 0.7, 0, N);
    put("w_holiday_lantern", 2.3, 2.4, 0.7, 0, N);
    put("w_present_cube", 0.8, 3.3, 0.4, 0.7, N);
    put("w_present_round", 1.2, 3.5, 0.38, 1.9, N);
    put("w_candy_cane_red", -0.6, 3.4, 0.7, 0.4, N);
    put("w_campfire_logs", -3.0, 3.0, 0.4, 0, N);
    put("w_snow_pile", -4.5, 0.2, 0.5, 0, N);
    put("w_snow_pile", 3.8, 1.4, 0.45, 0, N);
    put("w_crystals", -3.5, -1.9, 0.6, 0.9, GI);
    put("w_crystals", 3.0, 3.4, 0.55, 2, GI);
    put("w_bridge_wood", 2.4, streamZ, 0.62, Math.PI / 2, NAT, H(2.4, streamZ) + 0.02);
    put("w_rock_large_a", 4.9, 3.1, 0.5, 0.4, ROCK);
  },
};

// ═════ 8 · Selva (De bloques a texto) ════════════════════════════════════════════════════════════
const W8: Spec = {
  models: [
    "w_tree_palm_tall", "w_tree_palm_short", "w_palm_tall", "w_palm_short", "w_palm_bend", "w_tree_fat", "w_tree_detailed", "w_tree_tall", "w_tree_oak", "q_plant_1_big", "q_plant_7_big", "q_fern",
    "w_lily_large", "w_lily_small", "w_hanging_moss", "w_bush_large", "w_bush_detailed", "q_ruin_arch_round", "q_ruin_column", "w_column_short", "w_statue_head", "w_rock_large_a", "w_rock_large_c",
    "w_rock_tall_b", "w_bridge_wood", "w_ruin_bridge", "w_mushroom_red_group", "w_flower_red_a", "w_flower_yellow_a", "w_log_large", "w_canoe",
  ],
  tints: mk("#3fb04a", "#2a8f3c", "#7a6a50", "#4fa85a", "#8a5a36", "#8a9a86"),
  mesa: { cx: -1.8, cz: -3.6, rx: 3.5, rz: 1.2, h: 2.3, seed: 71, earth: ["#7a5a36", "#563a22"], rock: ["#7f8a78", "#566650"], grass: ["#6fd04a", "#2f9a3c"] },
  falls: [{ x: -2.6, w: 1.05 }, { x: -0.5, w: 0.45 }],
  lake: { sx: 1.25, sz: 0.8 },
  stream: { dir: 1, len: 7.6 },
  water: { deep: "#14867a", shallow: "#6fe0c8", fall: "#25c4b0" },
  ambient: { kind: "points", count: 46, color: "#d9ff7a", size: 0.16, motion: "float", additive: true, twinkle: true },
  place(c) {
    const { put, H, MT, WF, FZ, streamZ } = c;
    const { nat: NAT, deep: DEEP, rock: ROCK, neutral: N } = c.T;
    // templo en la cima
    put("q_ruin_arch_round", -2.6, -3.3, 1.8, 0, ROCK, MT);
    put("q_ruin_column", -3.7, -3.4, 1.3, 0, ROCK, MT);
    put("q_ruin_column", -1.5, -3.4, 1.1, 1, ROCK, MT);
    put("w_statue_head", -2.6, -3.9, 0.8, 0.2, ROCK, MT);
    put("w_tree_fat", -4.3, -3.7, 2.2, 0.4, DEEP, MT);
    put("w_tree_tall", -0.4, -3.8, 2.8, 1.0, DEEP, MT);
    put("w_palm_tall", 0.4, -3.4, 2.4, 0.3, NAT, MT);
    put("w_bush_large", -3.2, -3.0, 0.5, 0, DEEP, MT);
    put("w_bush_large", -1.9, -3.0, 0.5, 1, DEEP, MT);
    put("q_plant_7_big", -0.8, -3.1, 0.7, 0.4, NAT, MT);
    // pie de la meseta
    put("w_rock_large_a", WF - 1.0, FZ + 0.12, 0.55, 1, ROCK);
    put("w_rock_large_c", WF + 1.0, FZ + 0.18, 0.5, 3, ROCK);
    put("w_rock_tall_b", 0.8, -2.3, 0.7, 0.5, ROCK);
    put("w_hanging_moss", -3.0, -2.5, 0.6, 0, NAT, H(-3.0, -2.5) + 1.3);
    // jungla densa (oeste y este)
    for (const [id, x, z, h, k] of [["w_tree_palm_tall", -4.9, -2.0, 3.0, 0], ["w_tree_fat", -5.1, -0.4, 2.4, 1], ["w_palm_tall", -4.7, 1.0, 3.0, 2], ["w_tree_detailed", -4.9, 2.4, 2.4, 3], ["w_tree_palm_short", -4.2, -1.3, 2.0, 4], ["w_palm_bend", -4.1, 1.9, 2.2, 5], ["w_tree_oak", -4.3, 3.0, 2.2, 6]] as const) put(id, x, z, h, k * 1.2, k % 2 ? DEEP : NAT);
    for (const [id, x, z, h, k] of [["w_palm_tall", 5.0, -2.0, 3.0, 0], ["w_tree_fat", 5.1, 0.0, 2.5, 1], ["w_tree_palm_tall", 4.8, 1.8, 3.0, 2], ["w_palm_short", 4.2, 2.9, 2.0, 3], ["w_tree_detailed", 4.3, -0.9, 2.0, 4]] as const) put(id, x, z, h, k * 1.5, k % 2 ? DEEP : NAT);
    for (const [bx, bz] of [[-3.8, -1.7], [-3.8, 0.3], [-3.9, 1.5], [-3.7, 2.8], [4.0, -1.6], [4.0, 0.6], [3.9, 2.0]] as const) put("w_bush_large", bx, bz, 0.55, bx * 3, DEEP);
    put("q_plant_1_big", -3.4, 3.2, 0.6, 0.4, NAT);
    put("q_plant_7_big", 3.4, 3.3, 0.7, 1.4, NAT);
    put("q_plant_1_big", -1.0, 3.2, 0.6, 2.4, NAT);
    put("q_plant_7_big", 1.2, 3.3, 0.7, 0.9, NAT);
    put("q_fern", -2.0, 2.4, 0.45, 0.3, NAT);
    put("q_fern", 0.2, 2.4, 0.45, 1.3, NAT);
    put("q_fern", 2.2, 2.4, 0.45, 2.3, NAT);
    put("w_log_large", 1.0, 2.9, 0.5, 0.6, NAT);
    put("w_canoe", 3.0, streamZ + 0.55, 0.6, 0.1, N);
    put("w_bridge_wood", 2.4, streamZ, 0.62, Math.PI / 2, NAT, H(2.4, streamZ) + 0.02);
    put("w_column_short", -4.9, 3.2, 0.9, 0, ROCK);
    put("w_mushroom_red_group", 2.0, 3.2, 0.35, 0, N);
    put("w_lily_large", WF - 0.45, FZ + 0.45, 0.2, 0.4, N, H(WF, FZ + 0.4) + 0.03);
    put("w_lily_small", WF + 0.35, FZ + 0.55, 0.14, 1.4, N, H(WF, FZ + 0.5) + 0.03);
  },
};

// ═════ 9 · Galaxia (JavaScript y Python) ═════════════════════════════════════════════════════════
const W9: Spec = {
  models: [
    "w_rocket_base", "w_rocket_sides", "w_rocket_top", "w_rocket_fins", "w_dish_large", "w_rover", "w_hangar_round", "w_wireless", "w_generator", "w_sp_alien", "w_sp_astro", "w_crater", "w_meteor",
    "w_crystals", "w_crystals_large_a", "w_crystals_large_b", "w_space_rock_a", "w_sp_rocks_small", "w_sp_barrels", "w_planet_1", "w_planet_3", "w_planet_5", "w_geodesic", "w_rock_large_a", "w_rock_large_c", "w_rock_tall_b",
  ],
  tints: mk("#8f84ff", "#6a5ec8", "#5a4ec8", "#8f84ff", "#6a5ec8", "#aab0ff"),
  mesa: { cx: -0.2, cz: -3.6, rx: 4.7, rz: 1.15, h: 1.7, seed: 81, earth: ["#4a3f9a", "#2f2780"], rock: ["#6a5ec8", "#40358f"], grass: ["#8f84ff", "#5a4ec8"] },
  falls: [{ x: -1.8, w: 0.85 }, { x: 2.2, w: 0.45 }],
  lake: { sx: 1.1, sz: 0.72 },
  stream: null,
  water: { deep: "#4a3fd0", shallow: "#7be0ff", foam: "#ffffff", fall: "#7a5cff", fallFoam: "#e8f4ff", speed: 1.3, mist: "#c9b8ff" },
  ambient: { kind: "points", count: 70, color: "#ffffff", size: 0.13, motion: "float", additive: true, twinkle: true, box: { x: 6, y0: 0.2, y1: 4.8, z: 4.2 } },
  place(c) {
    const { put, putU, H, MT, WF, FZ } = c;
    const { rock: ROCK, neutral: N } = c.T;
    const GC = gem("#59e6f0", "#5a4ec8");
    const GP = gem("#ff8fe0", "#5a4ec8");
    // cohete (apilado con escala uniforme: base, cuerpo, punta y aletas)
    const rx = -4.3;
    const rz = 1.5;
    const y0 = H(rx, rz);
    const s = 0.6;
    c.shade(rx, y0, rz, 1.0);
    putU("w_rocket_base", rx, rz, s, 0, N, y0);
    putU("w_rocket_sides", rx, rz, s * 1.0, 0, N, y0 + 1.6 * s);
    putU("w_rocket_top", rx, rz, s, 0, N, y0 + 2.6 * s);
    putU("w_rocket_fins", rx, rz, s, 0, N, y0 + 0.1 * s);
    // estación en la meseta
    put("w_dish_large", 3.4, -3.2, 1.0, 0.6, N, MT);
    put("w_wireless", -3.4, -3.3, 0.8, 0.2, N, MT);
    put("w_generator", 0.6, -3.5, 0.7, 0, N, MT);
    put("w_crystals_large_b", -1.0, -3.4, 1.4, 0.3, GC, MT);
    put("w_crystals_large_a", 1.9, -3.3, 1.1, 1.4, GP, MT);
    put("w_sp_rocks_small", -2.4, -3.0, 0.5, 0, ROCK, MT);
    put("w_meteor", 4.0, -3.1, 0.6, 0, ROCK, MT);
    // hangar, rover y tripulación
    put("w_hangar_round", 4.4, 1.3, 1.2, -1.2, N);
    put("w_rover", 3.1, 2.7, 0.55, 0.5, N);
    put("w_sp_astro", -2.7, 2.6, 0.7, 0.4, N);
    put("w_sp_alien", -1.7, 3.0, 0.6, -0.4, N);
    put("w_sp_barrels", 4.2, 3.0, 0.5, 0.4, N);
    put("w_geodesic", -4.5, -2.0, 1.3, 0, N);
    put("w_dish_large", 4.9, -2.0, 0.9, 2.2, N);
    // cráteres, meteoritos y cuarzos
    put("w_crater", 1.8, 2.5, 1.1, 0, ROCK);
    put("w_crater", -0.2, 3.2, 0.9, 0, ROCK);
    put("w_crater", -4.4, -0.2, 1.0, 0, ROCK);
    put("w_meteor", 2.6, 3.3, 0.45, 0.3, ROCK);
    put("w_space_rock_a", -3.5, 3.1, 0.7, 1.0, ROCK);
    put("w_rock_large_a", -3.9, -2.9, 0.6, 1, ROCK);
    put("w_rock_tall_b", 3.9, -2.4, 0.7, 0.6, ROCK);
    put("w_crystals", WF - 0.9, FZ + 0.2, 0.7, 0.3, GC);
    put("w_crystals", WF + 0.9, FZ + 0.2, 0.7, 1.6, GP);
    put("w_crystals_large_a", 0.4, 3.0, 0.9, 0.9, GC);
    put("w_crystals", -3.2, -0.2, 0.55, 0.4, GP);
    put("w_crystals", 4.6, 0.0, 0.55, 2.4, GC);
    // planetas flotantes sobre la isla
    put("w_planet_1", -3.2, -2.0, 1.1, 0, N, H(-3.2, -2) + 3.6);
    put("w_planet_3", 3.4, -2.4, 0.9, 0, N, H(3.4, -2.4) + 4.1);
    put("w_planet_5", 0.6, -2.0, 0.7, 0, N, H(0.6, -2) + 4.6);
  },
};

// ═════ 10 · Castillo (Proyectos finales) ═════════════════════════════════════════════════════════
const W10: Spec = {
  models: [
    "w_tower_sq_base", "w_tower_sq_mid", "w_tower_sq_top", "w_tower_hex_base", "w_tower_hex_mid", "w_tower_hex_roof", "w_wall", "w_wall_corner", "w_wall_door", "w_gate", "w_flag_banner", "w_flag_pennant",
    "w_castle_stairs", "w_catapult", "w_castle_tree", "w_castle_tree_small", "w_ft_fountain", "w_ft_hedge", "w_ft_banner_red", "w_ft_lantern", "q_tree_common_1", "q_tree_common_3", "q_pine_1", "q_pine_3",
    "w_rock_large_a", "w_rock_large_c", "w_rock_tall_b", "w_bush_large", "w_flower_yellow_a", "w_flower_red_a", "w_barrel", "w_crate", "w_bench", "w_stall_cart", "w_bridge_wood",
  ],
  tints: mk("#6ab84a", "#4a9a3e", "#b08a54", "#8fd45a", "#a9764f", "#bfb8b0"),
  mesa: { cx: -0.2, cz: -3.5, rx: 4.7, rz: 1.25, h: 1.7, seed: 91, earth: ["#b08a54", "#76552e"], rock: ["#b0a8a0", "#8a8078"], grass: ["#b6e66a", "#6bb84a"], brook: false },
  falls: [{ x: -4.2, w: 0.55 }, { x: 4.0, w: 0.45 }],
  lake: { x: -4.2, sx: 0.95, sz: 0.65 },
  stream: null,
  water: { deep: "#1b86b8", shallow: "#6fe0e8", fall: "#2ec9cf" },
  ambient: { kind: "points", count: 26, color: "#ffe27a", size: 0.16, motion: "float", additive: true, twinkle: true },
  place(c) {
    const { put, putU, MT } = c;
    const { nat: NAT, deep: DEEP, rock: ROCK, flower: FLOWER, neutral: N } = c.T;
    const tower = (x: number, z: number, s: number) => {
      c.shade(x, MT, z, s * 0.9);
      putU("w_tower_sq_base", x, z, s, 0, N, MT);
      putU("w_tower_sq_mid", x, z, s, 0, N, MT + 1.0 * s);
      putU("w_tower_sq_top", x, z, s, 0, N, MT + 2.0 * s);
      putU("w_flag_pennant", x, z, s * 0.7, 0, N, MT + 3.3 * s);
    };
    // castillo sobre la meseta: torres en las esquinas, murallas y torre del homenaje hexagonal
    tower(-3.9, -3.6, 0.78);
    tower(3.5, -3.6, 0.78);
    for (let i = 0; i < 5; i++) {
      const x = -2.9 + i * 1.1;
      if (i === 2) putU("w_wall_door", x, -3.95, 0.8, 0, N, MT);
      else putU("w_wall", x, -3.95, 0.8, 0, N, MT);
    }
    putU("w_wall", -3.9, -2.9, 0.8, Math.PI / 2, N, MT);
    putU("w_wall", 3.5, -2.9, 0.8, Math.PI / 2, N, MT);
    c.shade(-0.4, MT, -3.2, 1.0);
    putU("w_tower_hex_base", -0.4, -3.2, 0.95, 0, N, MT);
    putU("w_tower_hex_mid", -0.4, -3.2, 0.95, 0, N, MT + 1.31 * 0.95);
    putU("w_tower_hex_roof", -0.4, -3.2, 0.95, 0, N, MT + 1.77 * 0.95);
    putU("w_flag_banner", -0.4, -3.2, 0.5, 0, N, MT + 2.55 * 0.95);
    put("w_castle_tree", -2.4, -3.0, 1.0, 0.4, NAT, MT);
    put("w_castle_tree", 1.8, -3.1, 1.0, 1.2, DEEP, MT);
    // escalinata y puerta
    putU("w_castle_stairs", -0.4, -2.45, 0.95, Math.PI, N, c.mesaY + 0.05);
    put("w_ft_lantern", -1.2, -2.3, 0.6, 0, N);
    put("w_ft_lantern", 0.4, -2.3, 0.6, 0, N);
    // fosos y rocas al pie
    put("w_rock_large_a", -3.0, -2.2, 0.55, 0.5, ROCK);
    put("w_rock_tall_b", 2.8, -2.3, 0.65, 1, ROCK);
    put("w_rock_large_c", 4.6, -2.3, 0.5, 2, ROCK);
    // bosque real a los lados
    for (const [id, x, z, h, k] of [["q_tree_common_1", -4.9, -1.2, 2.7, 0], ["q_pine_1", -5.0, 0.4, 3.2, 1], ["w_castle_tree", -4.6, 1.6, 1.8, 2], ["q_tree_common_3", -4.9, 2.7, 2.4, 3], ["w_castle_tree_small", -4.2, -0.4, 1.4, 4], ["w_castle_tree_small", -4.0, 2.2, 1.4, 5]] as const) put(id, x, z, h, k * 1.1, k % 2 ? DEEP : NAT);
    for (const [id, x, z, h, k] of [["q_tree_common_3", 5.0, -1.3, 2.7, 0], ["q_pine_3", 5.1, 0.4, 3.0, 1], ["w_castle_tree", 4.7, 1.8, 1.8, 2], ["q_tree_common_1", 4.9, 2.9, 2.2, 3], ["w_castle_tree_small", 4.3, -0.5, 1.4, 4]] as const) put(id, x, z, h, k * 1.3, k % 2 ? DEEP : NAT);
    for (const [bx, bz] of [[-3.8, -1.7], [-3.8, 0.8], [3.9, -1.6], [3.9, 0.9]] as const) put("w_bush_large", bx, bz, 0.5, bx * 2, DEEP);
    // plaza: fuente, setos, bancos, banderas y catapulta
    putU("w_ft_fountain", 0.0, 0.0, 0.34, 0, N);
    for (const x of [-2.6, -1.6, 1.6, 2.6]) putU("w_ft_hedge", x, 0.0, 0.8, Math.PI / 2, N);
    put("w_bench", -2.4, 2.9, 0.65, 0.1, NAT);
    put("w_bench", 2.2, 2.9, 0.65, -0.1, NAT);
    put("w_ft_banner_red", -3.2, 2.0, 1.1, 0, N);
    put("w_ft_banner_red", 3.4, 2.0, 1.1, Math.PI, N);
    put("w_catapult", 4.3, 3.0, 0.9, -0.6, N);
    put("w_stall_cart", -3.4, 3.2, 0.8, 0.5, NAT);
    put("w_barrel", -2.9, 3.4, 0.42, 0, NAT);
    put("w_crate", 0.8, 3.3, 0.4, 0.3, NAT);
    for (const [x, z, k] of [[-1.5, 2.6, 0], [-0.5, 3.2, 1], [1.2, 2.5, 2], [0.2, 3.5, 3]] as const) put(k % 2 ? "w_flower_red_a" : "w_flower_yellow_a", x, z, 0.3, k, FLOWER);
    put("w_bush_large", -1.2, 3.4, 0.5, 0.2, DEEP);
    put("w_bush_large", 3.0, 3.3, 0.5, 0.9, DEEP);
  },
};

export const SPECS: Spec[] = [W1, W2, W3, W4, W5, W6, W7, W8, W9, W10];
