import * as THREE from "three";
import type { Biome } from "./biomes";
import { Instancer, loadModels, type Tint } from "./assets3d";
import { buildMesa } from "./mesa";
import { fallGeometry, fallMaterial, lakeMaterial } from "./water";
import type { World } from "./world";

/**
 * Mundo 1 (Secuencias / Naturaleza) con el estándar definitivo: encima del terreno orgánico se compone, con modelos reales,
 * una meseta rocosa con cascada y laguna, un bosque, una granja con molino, un campamento y detalles de primer plano.
 * Cada pieza se coloca a mano (no al azar) para que la isla tenga primer plano, segundo plano y puntos de interés.
 */
export const HERO_MODELS = [
  "w_cliff_block_rock", "w_cliff_rock", "w_cliff_top_rock", "w_cliff_large_rock", "w_cliff_corner_rock", "w_cliff_corner_inner_rock", "w_cliff_steps_rock",
  "w_cliff_waterfall_rock", "w_cliff_waterfall_top_rock", "w_cliff_half_rock",
  "q_tree_common_1", "q_tree_common_2", "q_tree_common_3", "q_tree_common_4", "q_tree_common_5", "q_pine_1", "q_pine_2", "q_pine_3", "q_tree_twisted_1", "q_tree_twisted_2", "w_birch_1", "w_birch_3", "w_tree_plateau", "w_tree_oak", "w_tree_fat", "w_tree_detailed", "w_tree_tall",
  "w_rock_large_a", "w_rock_large_c", "w_rock_tall_b", "w_rock_small_a", "w_rock_small_d", "w_stone_large_b", "w_log_large", "w_log_stack", "w_stump_round",
  "w_mushroom_red_group", "w_mushroom_tan_group", "w_lily_large", "w_lily_small", "w_flower_red_a", "w_flower_yellow_a", "w_flower_purple_a", "w_bush_detailed", "w_bush_large", "w_grass_large", "w_hanging_moss",
  "w_fence_simple", "w_fence_gate", "w_tent_open", "w_campfire_logs", "w_canoe", "w_sign", "w_statue_obelisk", "w_path_wood", "w_crops_wheat", "w_crops_corn", "w_pot_large",
  "w_barn_small", "w_chicken_coop", "w_tower_windmill", "w_bench", "w_barrel", "w_crate", "w_stall_cart", "w_bridge_wood", "w_bridge_wood_round",
  "q_flower_3_group", "q_flower_4_group", "q_well", "q_windmill",
];

const NAT_BASE: Tint = { leaf: "#58c23e", wood: "#b9855c", stone: "#aab2b4", dirt: "#b88f63", sway: 0.03 };
const DEEP_FULL: Tint = { leaf: "#3aa63c", wood: "#a9764f", stone: "#aab2b4", dirt: "#b88f63", sway: 0.025 };
const ROCK: Tint = { leaf: "#6cbc4c", stone: "#aab2b4", dirt: "#8f8a84", sway: 0 };
const FLOWER: Tint = { leaf: "#6cbc4c", sway: 0.05 };
const NEUTRAL: Tint = { sway: 0 };

export type Hero = {
  group: THREE.Group;
  ready: Promise<void>;
  update: (t: number) => void;
  dispose: () => void;
};

/** «full»: primer plano (todos los detalles). «map»: vista del archipiélago (sin microdetalles invisibles a esa distancia, menos llamadas de dibujo). */
export function decorateHero(world: World, biome: Biome, quality: { lowPower: boolean }, detail: "full" | "map" = "full"): Hero {
  void biome;
  const group = new THREE.Group();
  const H = world.heightAt;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(o: T) => (disposables.push(o), o);
  const fx: ((t: number) => void)[] = [];
  // sombras de contacto: manchas suaves bajo árboles, edificios y rocas grandes (anclan los objetos al suelo)
  const SHADOWED = /tree|pine|birch|barn|windmill|tent|rock_large|rock_tall|coop|well|cart|bench/;
  const shadowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d")!;
    const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, "rgba(0,0,0,0.55)");
    g.addColorStop(0.55, "rgba(0,0,0,0.28)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return track(new THREE.CanvasTexture(c));
  })();
  const shadowGeo = track(new THREE.PlaneGeometry(1, 1));
  const shadowMat = track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2 }));

  // mariposas y aves: vida discreta
  const wingGeo = track(new THREE.PlaneGeometry(0.1, 0.07));
  const butterflies = [
    { c: "#ffb347", cx: -1.4, cz: 0.2, r: 1.3, y: 0.55, s: 0.7 },
    { c: "#7ad7ff", cx: 1.0, cz: 2.7, r: 1.2, y: 0.45, s: 0.9 },
    { c: "#ff8fd0", cx: -3.4, cz: 1.2, r: 0.8, y: 0.7, s: 0.6 },
    { c: "#ffe45c", cx: 2.6, cz: 0.1, r: 1.0, y: 0.5, s: 1.0 },
  ].map((b) => {
    const g = new THREE.Group();
    const m = track(new THREE.MeshBasicMaterial({ color: b.c, side: THREE.DoubleSide }));
    const l = new THREE.Mesh(wingGeo, m);
    const r2 = new THREE.Mesh(wingGeo, m);
    l.position.x = -0.05;
    r2.position.x = 0.05;
    g.add(l, r2);
    group.add(g);
    return { ...b, g, l, r2 };
  });
  const birdGeo = track(new THREE.PlaneGeometry(0.22, 0.07));
  const birdMat = track(new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide }));
  const birds = [0, 1, 2].map((i) => {
    const g = new THREE.Group();
    const a = new THREE.Mesh(birdGeo, birdMat);
    const b = new THREE.Mesh(birdGeo, birdMat);
    a.position.x = -0.1;
    b.position.x = 0.1;
    g.add(a, b);
    group.add(g);
    return { g, a, b, ph: i * 2.1 };
  });
  const lowP = quality.lowPower;
  const full = detail === "full";
  const NAT = NAT_BASE;
  const DEEP = full ? DEEP_FULL : NAT_BASE;

  // ── Meseta orgánica con capas de roca ───────────────────────────────────────────────────────────
  const MESA_H = 1.8;
  const MESA_CX = -0.6;
  const mesa = buildMesa({ cx: MESA_CX, cz: -3.6, rx: 4.8, rz: 1.15, height: MESA_H, seed: 4, earth: ["#a8744a", "#8a5a38"], rock: ["#b0a395", "#8f8478"], grass: ["#7fd45a", "#4fa83e"] });
  const mesaY = H(MESA_CX, -3.3) - 0.05;
  mesa.mesh.position.y = mesaY;
  group.add(mesa.mesh);
  disposables.push(mesa);
  const MT = mesaY + MESA_H + 0.05;
  const WF = -1.4; // x de la cascada
  const FZ = mesa.frontZ(WF);
  // arroyo en la cima que desemboca en la cascada
  const brook = new THREE.Mesh(track(new THREE.CircleGeometry(0.5, 32)), track(lakeMaterial(world.uniforms, "#2f9ac8", "#8ae8ee")));
  brook.rotation.x = -Math.PI / 2;
  brook.scale.set(3.2, 1, 0.36);
  brook.position.set(WF - 1.4, MT + 0.03, -3.15);
  brook.renderOrder = 2;
  group.add(brook);

  // ── Agua: laguna al pie de la cascada, arroyo hasta el borde de la isla y lámina de la cascada ─────
  const lake = new THREE.Mesh(track(new THREE.CircleGeometry(0.62, 40)), track(lakeMaterial(world.uniforms)));
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(WF, H(WF, FZ + 0.4) + 0.015, FZ + 0.42);
  lake.scale.set(1.15, 1, 0.75);
  lake.renderOrder = 2;
  group.add(lake);
  const streamZ = FZ + 0.5;
  const stream = new THREE.Mesh(track(new THREE.CircleGeometry(0.5, 40)), track(lakeMaterial(world.uniforms, "#2f9ac8", "#8ae8ee")));
  stream.rotation.x = -Math.PI / 2;
  stream.scale.set(6.4, 1, 0.42);
  stream.position.set(WF + 3.45, H(WF + 3, streamZ) + 0.02, streamZ);
  stream.renderOrder = 2;
  group.add(stream);
  const fallMat = track(fallMaterial(world.uniforms));
  const sheet = new THREE.Mesh(track(fallGeometry(0.95, MESA_H + 0.1)), fallMat);
  sheet.position.set(WF, mesaY + MESA_H / 2 + 0.02, FZ + 0.02);
  sheet.renderOrder = 3;
  group.add(sheet);
  const mistTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d")!;
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(0.5, "rgba(255,255,255,0.35)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return track(new THREE.CanvasTexture(c));
  })();
  const mist = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: mistTex, color: "#ffffff", transparent: true, opacity: 0.5, depthWrite: false })));
  mist.scale.set(1.8, 1.0, 1);
  mist.position.set(WF, H(WF, FZ) + 0.3, FZ + 0.35);
  group.add(mist);
  // dos cascadas menores a los lados y espuma al pie de cada una
  const splashes: { s: THREE.Sprite; ph: number; x: number; z: number; y: number }[] = [];
  const addSplash = (x: number, z: number, y: number, n: number, scale: number) => {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: mistTex, color: "#ffffff", transparent: true, opacity: 0.8, depthWrite: false })));
      s.scale.setScalar(scale * (0.7 + (i % 3) * 0.2));
      group.add(s);
      splashes.push({ s, ph: i * 1.3, x: x + (i - n / 2) * 0.13, z, y });
    }
  };
  addSplash(WF, FZ + 0.12, H(WF, FZ) + 0.06, 6, 0.38);
  for (const wx of [-4.3, 2.1]) {
    const fz = mesa.frontZ(wx);
    const s2 = new THREE.Mesh(track(fallGeometry(0.42, MESA_H + 0.1)), fallMat);
    s2.position.set(wx, mesaY + MESA_H / 2 + 0.02, fz + 0.02);
    s2.renderOrder = 3;
    group.add(s2);
    addSplash(wx, fz + 0.1, H(wx, fz) + 0.05, 4, 0.3);
  }
  fx.push((t) => {
    splashes.forEach((q) => {
      q.s.position.set(q.x, q.y + 0.04 + Math.abs(Math.sin(t * 3.1 + q.ph)) * 0.1, q.z);
      q.s.material.opacity = 0.55 + Math.sin(t * 2.4 + q.ph) * 0.25;
    });
  });
  // segunda cascada: el arroyo cae por el borde este de la isla
  const edgeFall = new THREE.Mesh(track(fallGeometry(0.55, 3.4)), fallMat);
  edgeFall.rotation.y = Math.PI / 2;
  edgeFall.position.set(5.28, H(5, streamZ) - 1.55, streamZ);
  edgeFall.renderOrder = 3;
  group.add(edgeFall);
  const mist2 = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: mistTex, color: "#ffffff", transparent: true, opacity: 0.4, depthWrite: false })));
  mist2.scale.set(1.6, 1.0, 1);
  mist2.position.set(5.5, H(5, streamZ) - 3.0, streamZ);
  group.add(mist2);
  fx.push((t) => {
    mist.material.opacity = 0.42 + Math.sin(t * 1.3) * 0.08;
    mist.scale.x = 1.8 + Math.sin(t * 0.9) * 0.12;
    mist2.material.opacity = 0.34 + Math.sin(t * 1.1 + 1) * 0.07;
  });

  fx.push((t) => {
    butterflies.forEach((b, i) => {
      const a = t * b.s + i * 1.7;
      b.g.position.set(b.cx + Math.cos(a) * b.r, b.y + Math.sin(a * 2.3) * 0.12, b.cz + Math.sin(a * 1.3) * b.r * 0.7);
      b.g.rotation.y = -a + Math.PI / 2;
      const f = Math.sin(t * 22 + i) * 0.9;
      b.l.rotation.z = f;
      b.r2.rotation.z = -f;
    });
    birds.forEach((b) => {
      const a = t * 0.35 + b.ph;
      b.g.position.set(Math.cos(a) * 7, 4.2 + Math.sin(a * 1.7) * 0.3, Math.sin(a) * 4.5 - 1);
      b.g.rotation.y = -a;
      const f = Math.sin(t * 7 + b.ph) * 0.6;
      b.a.rotation.z = f;
      b.b.rotation.z = -f;
    });
  });

  // ── Composición con modelos reales ───────────────────────────────────────────────────────────────
  const ready = loadModels(HERO_MODELS).then((tpl) => {
    const inst = new Instancer(tpl, world.uniforms);
    const put = (id: string, x: number, z: number, h: number, ry = 0, tint: Tint = NAT, y?: number, sq = 1) => {
      const yy = y ?? H(x, z);
      if (SHADOWED.test(id)) {
        const s = new THREE.Mesh(shadowGeo, shadowMat);
        const rr = id.includes("barn") || id.includes("windmill") ? h * 0.55 : id.includes("tent") ? h * 0.8 : h * 0.3;
        s.rotation.x = -Math.PI / 2;
        s.position.set(x + 0.05, yy + 0.012, z + 0.05);
        s.scale.setScalar(rr * 2);
        s.renderOrder = 1;
        group.add(s);
      }
      // copas más anchas (frondosas): los árboles de Quaternius se ensanchan sin crecer en altura
      const wide = /^q_tree_(common|twisted)/.test(id) ? 1.4 : /^q_pine/.test(id) ? 1.22 : /^w_birch/.test(id) ? 1.25 : 1;
      return inst.add(id, tint, x, yy, z, h, ry, sq * wide);
    };
    const r = (a: number, b: number, k: number) => a + (Math.sin(k * 91.7) * 0.5 + 0.5) * (b - a);

    // Cima de la meseta: bosque alto y vistas
    put("q_tree_common_2", -4.1, -3.7, 2.50, 0.6, NAT, MT);
    put("q_pine_2", -3.0, -3.85, 3.25, 0.2, DEEP, MT);
    put("q_tree_common_3", -0.2, -3.7, 2.38, 2.1, NAT, MT);
    put("q_tree_common_4", 1.0, -3.75, 2.50, 1, NAT, MT);
    put("q_pine_3", 2.3, -3.8, 3.00, 0.4, DEEP, MT);
    put("q_tree_twisted_2", 3.6, -3.6, 2.25, 0.7, NAT, MT);
    put("q_tree_common_5", -1.9, -3.95, 2.3, 0.4, NAT, MT);
    put("q_tree_common_1", 3.0, -3.9, 2.3, 1.2, DEEP, MT);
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
    // rocas que enmarcan la cascada principal
    put("w_rock_large_a", WF - 0.85, FZ + 0.12, 0.5, 1, ROCK);
    put("w_rock_large_c", WF + 0.85, FZ + 0.18, 0.42, 3, ROCK);
    // pie de la meseta: rocas
    put("w_rock_tall_b", -4.3, -2.2, 0.75, 1, ROCK);
    put("w_rock_large_a", 1.5, -2.25, 0.55, 2, ROCK);
    put("w_rock_tall_b", 3.9, -2.3, 0.5, 0.4, ROCK);

    // Bosque del oeste (profundidad: de más a menos denso hacia el centro)
    const forest: [string, number, number, number, Tint][] = [
      ["q_tree_common_1", -4.9, -2.3, 2.50, NAT], ["w_birch_1", -5.1, -0.7, 2.75, NAT], ["q_tree_common_3", -4.8, 0.9, 2.62, NAT], ["q_pine_1", -5.1, 2.2, 3.25, DEEP],
      ["q_tree_twisted_1", -4.3, -1.3, 2.38, DEEP], ["w_birch_3", -4.4, 0.2, 2.38, NAT], ["q_tree_common_5", -4.2, 1.9, 2.25, NAT], ["q_tree_common_4", -4.0, -2.4, 2.12, NAT],
      ["q_pine_3", -4.7, 3.0, 2.88, DEEP],
    ];
    forest.forEach(([id, x, z, h, tn], i) => put(id, x, z, h, r(0, 6.28, i), tn));
    // copas llenas y arbustos al pie: bosque tupido
    put("q_tree_common_2", -4.55, -1.5, 2.3, 0.9, NAT);
    put("q_tree_common_4", -4.85, 1.6, 2.5, 2.2, DEEP);
    put("w_tree_detailed", -4.0, 0.9, 1.6, 0.3, NAT);
    put("w_tree_tall", -5.2, 0.2, 2.5, 1.1, DEEP);
    for (const [bx, bz] of [[-3.7, -1.9], [-3.8, 0.4], [-3.7, 1.7], [-4.3, 2.6], [-3.6, -0.7]]) put("w_bush_large", bx, bz, 0.55, bx * 3, DEEP);
    if (full) {
      put("w_mushroom_red_group", -3.7, -0.4, 0.32, 0.4, NEUTRAL);
      put("w_mushroom_tan_group", -3.9, 2.4, 0.3, 1.2, NEUTRAL);
      put("w_log_large", -3.8, 1.2, 0.5, 0.5, NAT);
      put("w_stump_round", -4.0, 2.9, 0.3, 0, NAT);
    }

    // Campamento (suroeste)
    if (full) {
      put("w_campfire_logs", -2.6, 2.7, 0.4, 0, NAT);
      put("w_bench", -1.9, 2.95, 0.75, 0.1, NAT);
      put("w_barrel", -3.4, 2.4, 0.45, 0, NAT);
      put("w_crate", -3.1, 3.0, 0.4, 0.5, NAT);
      put("w_sign", -3.9, -0.95, 0.6, 0.4, NAT);
    }

    // Granja y molino (este)
    put("w_tower_windmill", 4.7, -1.75, 2.3, -0.4, NEUTRAL);
    put("w_barn_small", 4.75, 1.55, 1.1, -1.35, NEUTRAL);
    put("q_tree_common_2", 5.0, -0.1, 2.38, 0.3, NAT);
    if (full) {
      for (let i = 0; i < 5; i++) put("w_fence_simple", 3.95, -0.6 + i * 0.5, 0.42, Math.PI / 2, NAT);
      put("w_fence_gate", 3.95, 1.9, 0.46, Math.PI / 2, NAT);
      for (let i = 0; i < 4; i++) {
        put("w_crops_wheat", 4.35, -0.6 + i * 0.4, 0.45, 0, FLOWER);
        put("w_crops_corn", 4.65, -0.5 + i * 0.4, 0.55, 0, FLOWER);
      }
      put("w_chicken_coop", 3.4, 2.75, 0.65, 0.3, NEUTRAL);
      put("w_crate", 5.0, 2.7, 0.4, 0.5, NAT);
      put("w_stall_cart", 2.4, 3.0, 0.8, -0.6, NAT);
      put("q_well", 4.9, 0.8, 0.85, 0, NEUTRAL);
    }

    // Puente de madera sobre el arroyo
    put("w_bridge_wood", 2.4, streamZ, 0.62, Math.PI / 2, NAT, H(2.4, streamZ) + 0.02);

    // Jardín interior (entre las dos filas del camino) y primer plano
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
      // Laguna: nenúfares y piedras
      put("w_lily_large", WF - 0.45, FZ + 0.45, 0.2, 0.4, NEUTRAL, H(WF, FZ + 0.4) + 0.03);
      put("w_lily_small", WF + 0.35, FZ + 0.55, 0.14, 1.4, NEUTRAL, H(WF, FZ + 0.5) + 0.03);
      put("w_lily_small", WF, FZ + 0.72, 0.12, 2.4, NEUTRAL, H(WF, FZ + 0.65) + 0.03);
      put("w_rock_small_d", WF - 0.9, FZ + 0.55, 0.25, 0, ROCK);
      put("w_log_stack", 0.2, -1.95, 0.35, 0.3, NAT);
    }

    inst.build(group, track as never, !lowP);
  });

  return {
    group,
    ready,
    update(t) {
      fx.forEach((f) => f(t));
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
