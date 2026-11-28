import type { Tint } from "./assets3d";

/** Un modelo del catálogo: id del GLB, altura en casillas y peso (probabilidad) dentro de su grupo. */
export type Pick = { id: string; h: number; w?: number };

export type Kit = {
  /** Árboles altos (solo donde no tapan el camino). */
  trees: Pick[];
  /** Matorrales y rocas medianas. */
  mid: Pick[];
  /** Flores, helechos, hierba y detalles del suelo. */
  ground: Pick[];
  /** Hito del bioma: modelos GLB colocados al fondo de la isla (o un hito procedural). */
  landmark: { glb?: Pick[]; proc?: "crystals" | "volcano" | "icetower" | "candy" };
  /** Objetos junto al camino (barriles, antorchas, cofres…). */
  extras: Pick[];
  tint: Tint;
  /** Cuánta vegetación alta y baja lleva el bioma (0–1). */
  density: { tree: number; mid: number; ground: number };
  /** Plantas procedurales que complementan los modelos (cristales). */
  crystals: number;
};

const LEAF_PRADERA = "#86d84f";

export const KITS: Record<string, Kit> = {
  pradera: {
    trees: [
      { id: "q_tree_common_1", h: 1.7 },
      { id: "q_tree_common_2", h: 1.6 },
      { id: "q_tree_common_3", h: 1.9 },
      { id: "q_tree_common_4", h: 1.6 },
      { id: "q_tree_common_5", h: 1.7 },
      { id: "q_pine_1", h: 1.7, w: 0.6 },
    ],
    mid: [
      { id: "q_bush", h: 0.5 },
      { id: "q_bush_flowers", h: 0.55 },
      { id: "q_rock_medium_1", h: 0.42 },
      { id: "q_rock_medium_2", h: 0.4 },
    ],
    ground: [
      { id: "q_flower_3_group", h: 0.4 },
      { id: "q_flower_4_group", h: 0.42 },
      { id: "q_clover_1", h: 0.12 },
      { id: "q_grass_tall", h: 0.3 },
      { id: "q_mushroom", h: 0.18, w: 0.4 },
    ],
    landmark: { glb: [{ id: "q_windmill", h: 2.5 }, { id: "q_well", h: 0.9 }] },
    extras: [{ id: "q_barrel", h: 0.42 }, { id: "q_pebble_round_1", h: 0.16 }],
    tint: { leaf: LEAF_PRADERA },
    density: { tree: 0.5, mid: 0.4, ground: 0.8 },
    crystals: 0,
  },
  bosque: {
    trees: [
      { id: "q_pine_1", h: 1.9 },
      { id: "q_pine_2", h: 1.8 },
      { id: "q_pine_3", h: 2.0 },
      { id: "q_tree_common_3", h: 1.8, w: 0.6 },
      { id: "q_tree_twisted_1", h: 1.9, w: 0.5 },
    ],
    mid: [
      { id: "q_bush", h: 0.5 },
      { id: "q_rock_medium_3", h: 0.4 },
      { id: "k_stump_old", h: 0.3 },
      { id: "k_log_stack", h: 0.3 },
    ],
    ground: [
      { id: "q_fern", h: 0.32 },
      { id: "q_mushroom", h: 0.2 },
      { id: "q_mushroom_laetiporus", h: 0.22 },
      { id: "q_clover_1", h: 0.12 },
      { id: "q_plant_1_big", h: 0.4 },
    ],
    landmark: { glb: [{ id: "q_tree_twisted_2", h: 3.2 }, { id: "q_well", h: 0.85 }] },
    extras: [{ id: "q_torch", h: 0.6 }, { id: "q_barrel", h: 0.42 }],
    tint: { leaf: "#4aa766" },
    density: { tree: 0.72, mid: 0.35, ground: 0.8 },
    crystals: 0,
  },
  playa: {
    trees: [
      { id: "k_tree_palm_detailed_tall", h: 2.1 },
      { id: "k_tree_palm_bend", h: 1.8 },
      { id: "k_tree_palm_detailed_tall", h: 1.7 },
    ],
    mid: [
      { id: "k_cactus_tall", h: 0.9, w: 0.7 },
      { id: "k_cactus_short", h: 0.55, w: 0.7 },
      { id: "q_rock_medium_1", h: 0.4 },
      { id: "q_rock_medium_2", h: 0.36 },
    ],
    ground: [
      { id: "q_grass_tall", h: 0.28 },
      { id: "q_pebble_round_1", h: 0.15 },
      { id: "q_clover_1", h: 0.12 },
    ],
    landmark: { glb: [{ id: "q_ruin_arch_round", h: 1.7 }, { id: "q_ruin_column", h: 1.0 }] },
    extras: [{ id: "q_chest_wood", h: 0.38 }, { id: "q_barrel", h: 0.42 }],
    tint: { leaf: "#7fcf55", stone: "#f3d9a8", wood: "#e8c79a" },
    density: { tree: 0.4, mid: 0.4, ground: 0.45 },
    crystals: 0,
  },
  cristales: {
    trees: [
      { id: "q_tree_twisted_1", h: 1.8 },
      { id: "q_tree_twisted_2", h: 1.7 },
      { id: "q_tree_common_4", h: 1.6 },
    ],
    mid: [
      { id: "q_bush_flowers", h: 0.55 },
      { id: "q_rock_medium_3", h: 0.42 },
      { id: "q_bush", h: 0.5 },
    ],
    ground: [
      { id: "q_flower_4_group", h: 0.42 },
      { id: "q_flower_3_group", h: 0.4 },
      { id: "q_mushroom", h: 0.2 },
      { id: "q_fern", h: 0.3 },
    ],
    landmark: { proc: "crystals" },
    extras: [{ id: "q_pebble_round_1", h: 0.16 }],
    tint: { leaf: "#b690ff", stone: "#cbb8ff", wood: "#c8b0e8" },
    density: { tree: 0.4, mid: 0.35, ground: 0.7 },
    crystals: 7,
  },
  volcan: {
    trees: [
      { id: "q_tree_dead_1", h: 1.7 },
      { id: "q_tree_dead_2", h: 1.6 },
      { id: "q_tree_dead_3", h: 1.8 },
    ],
    mid: [
      { id: "q_rock_medium_1", h: 0.55 },
      { id: "q_rock_medium_2", h: 0.5 },
      { id: "q_rock_medium_3", h: 0.5 },
    ],
    ground: [
      { id: "q_pebble_round_1", h: 0.16 },
      { id: "q_mushroom_laetiporus", h: 0.2, w: 0.3 },
    ],
    landmark: { proc: "volcano" },
    extras: [{ id: "q_torch", h: 0.6 }, { id: "q_banner_1", h: 1.2, w: 0.5 }],
    tint: { stone: "#6a5a60", wood: "#4a3c40", leaf: "#6a4030" },
    density: { tree: 0.5, mid: 0.6, ground: 0.4 },
    crystals: 0,
  },
  algodon: {
    trees: [
      { id: "q_tree_common_1", h: 1.6 },
      { id: "q_tree_common_3", h: 1.8 },
      { id: "q_tree_common_5", h: 1.6 },
    ],
    mid: [
      { id: "q_bush_flowers", h: 0.55 },
      { id: "q_bush", h: 0.5 },
    ],
    ground: [
      { id: "q_flower_3_group", h: 0.4 },
      { id: "q_flower_4_group", h: 0.42 },
      { id: "q_clover_1", h: 0.12 },
    ],
    landmark: { proc: "candy" },
    extras: [{ id: "q_pebble_round_1", h: 0.16 }],
    tint: { leaf: "#ff8ec5", wood: "#d8a0b4", stone: "#f3c8dc" },
    density: { tree: 0.5, mid: 0.4, ground: 0.8 },
    crystals: 0,
  },
  hielo: {
    trees: [
      { id: "q_birch_snow_1", h: 1.8 },
      { id: "q_birch_snow_2", h: 1.7 },
      { id: "q_birch_snow_3", h: 1.9 },
      { id: "q_pine_1", h: 1.8, w: 0.7 },
      { id: "q_birch_dead_snow_1", h: 1.3, w: 0.5 },
      { id: "q_birch_dead_snow_2", h: 1.2, w: 0.5 },
    ],
    mid: [
      { id: "q_rock_medium_1", h: 0.45 },
      { id: "q_rock_medium_3", h: 0.42 },
      { id: "q_bush", h: 0.45, w: 0.5 },
    ],
    ground: [
      { id: "q_pebble_round_1", h: 0.16 },
      { id: "q_grass_tall", h: 0.26, w: 0.5 },
    ],
    landmark: { proc: "icetower" },
    extras: [{ id: "q_torch", h: 0.6 }],
    tint: { leaf: "#d6f1ff", stone: "#cfe3f5", wood: "#d8e4ee" },
    density: { tree: 0.55, mid: 0.4, ground: 0.4 },
    crystals: 6,
  },
  selva: {
    trees: [
      { id: "q_tree_twisted_1", h: 1.9 },
      { id: "q_tree_twisted_2", h: 1.8 },
      { id: "q_tree_twisted_3", h: 2.0 },
      { id: "k_tree_palm_detailed_tall", h: 1.9, w: 0.7 },
      { id: "q_tree_common_3", h: 1.8 },
    ],
    mid: [
      { id: "q_plant_1_big", h: 0.6 },
      { id: "q_plant_7_big", h: 0.6 },
      { id: "q_bush_flowers", h: 0.55 },
      { id: "q_rock_medium_2", h: 0.42 },
    ],
    ground: [
      { id: "q_fern", h: 0.36 },
      { id: "q_mushroom_laetiporus", h: 0.24 },
      { id: "q_flower_3_group", h: 0.44 },
      { id: "q_clover_1", h: 0.12 },
    ],
    landmark: { glb: [{ id: "q_ruin_arch_gothic", h: 1.9 }, { id: "q_ruin_column", h: 1.1 }] },
    extras: [{ id: "q_torch", h: 0.6 }, { id: "q_chest_wood", h: 0.38 }],
    tint: { leaf: "#3fcf4a", stone: "#a8c890" },
    density: { tree: 0.75, mid: 0.5, ground: 0.9 },
    crystals: 0,
  },
  galaxia: {
    trees: [
      { id: "q_tree_dead_1", h: 1.7 },
      { id: "q_tree_dead_3", h: 1.8 },
      { id: "q_tree_twisted_2", h: 1.7, w: 0.6 },
    ],
    mid: [
      { id: "q_rock_medium_1", h: 0.5 },
      { id: "q_rock_medium_3", h: 0.5 },
      { id: "q_bush_flowers", h: 0.5, w: 0.5 },
    ],
    ground: [
      { id: "q_mushroom", h: 0.22 },
      { id: "q_mushroom_laetiporus", h: 0.24 },
      { id: "q_fern", h: 0.3 },
    ],
    landmark: { proc: "crystals" },
    extras: [{ id: "q_torch", h: 0.6 }, { id: "q_ruin_column", h: 0.9, w: 0.5 }],
    tint: { leaf: "#9a6bff", stone: "#7a6fc8", wood: "#8a78c0", emissive: "#4a2a9a" },
    density: { tree: 0.4, mid: 0.45, ground: 0.6 },
    crystals: 9,
  },
  castillo: {
    trees: [
      { id: "q_tree_common_1", h: 1.6 },
      { id: "q_tree_common_4", h: 1.6 },
      { id: "q_pine_3", h: 1.8 },
    ],
    mid: [
      { id: "q_bush", h: 0.5 },
      { id: "q_rock_medium_1", h: 0.42 },
      { id: "q_rock_medium_2", h: 0.42 },
    ],
    ground: [
      { id: "q_flower_4_group", h: 0.42 },
      { id: "q_flower_3_group", h: 0.4 },
      { id: "q_clover_1", h: 0.12 },
      { id: "q_grass_tall", h: 0.3 },
    ],
    landmark: { glb: [{ id: "q_ruin_arch_gothic", h: 2.1 }, { id: "q_ruin_column", h: 1.2 }, { id: "q_banner_1", h: 1.5 }] },
    extras: [{ id: "q_barrel", h: 0.42 }, { id: "q_chest_wood", h: 0.38 }, { id: "q_torch", h: 0.6 }],
    tint: { leaf: "#8fd44f" },
    density: { tree: 0.5, mid: 0.4, ground: 0.7 },
    crystals: 0,
  },
};

/** Todos los modelos GLB que necesita un bioma (carga diferida: solo los de ese planeta). */
export function modelsOf(kit: Kit): string[] {
  const ids = [...kit.trees, ...kit.mid, ...kit.ground, ...kit.extras, ...(kit.landmark.glb ?? [])].map((p) => p.id);
  ids.push("q_ruin_bridge", "q_barrel");
  return [...new Set(ids)];
}
