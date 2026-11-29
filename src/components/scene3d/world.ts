import * as THREE from "three";
import { parseLevel } from "@/engine/interpreter";
import type { Level } from "@/engine/types";
import type { Biome } from "./biomes";
import { Instancer, loadModels, type Template, type Tint } from "./assets3d";
import { KITS, modelsOf, type Kit, type Pick } from "./catalog";
import { col, flat, hash2, merge, mix, paint, prep, put, rng, slab, jitter, still } from "./geo";
import { landmark as procLandmark, tree as procTree } from "./props";
import { buildTerrain, grainTexture, type Terrain } from "./terrain";

export type Quality = { shadows: boolean; shadowSize: number; particles: number; lowPower: boolean; /** Solo la isla: sin paisaje lejano (el mapa general lo pone una vez para todas). */ lite?: boolean; /** Multiplica la densidad de vegetación del bioma (1 = normal). */ density?: number };

export type World = {
  group: THREE.Group;
  /** Límites de la isla en unidades del mundo (1 casilla = 1). */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  cell: (x: number, y: number) => THREE.Vector3;
  /** Borde de la isla (posición, normal del acantilado y altura). */
  edge: { x: number; z: number; nx: number; nz: number; y: number }[];
  /** Altura del terreno en un punto (x, z del mundo). */
  heightAt: (x: number, z: number) => number;
  uniforms: { uTime: { value: number } };
  /** Se resuelve cuando los modelos GLB ya están colocados. */
  ready: Promise<void>;
  setTaken: (taken: Set<string>) => void;
  update: (t: number, dt: number, calm: boolean) => void;
  dispose: () => void;
};

/** Material con viento para las piezas procedurales (cristales, hitos): se mece según la altura. */
function swayMaterial(uniforms: World["uniforms"], extra: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0, ...extra });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = uniforms.uTime;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aSway;\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float ph = uTime * 1.5 + position.x * 1.7 + position.z * 1.3;
        transformed.x += sin(ph) * aSway * 0.9;
        transformed.z += cos(ph * 0.8) * aSway * 0.55;`,
      );
  };
  return m;
}

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = false) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const checkerTex = () =>
  canvasTex(128, 128, (c) => {
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = "#1f2937";
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2 === 0) c.fillRect(x * 32, y * 32, 32, 32);
  });

const dashRingTex = () =>
  canvasTex(128, 128, (c) => {
    c.strokeStyle = "#22c55e";
    c.lineWidth = 9;
    c.lineCap = "round";
    c.setLineDash([22, 16]);
    c.beginPath();
    c.roundRect(14, 14, 100, 100, 22);
    c.stroke();
  });

const glowTex = () =>
  canvasTex(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });

const dotTex = () =>
  canvasTex(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.5, "rgba(255,255,255,0.8)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });

const fallTex = () =>
  canvasTex(
    64,
    256,
    (c) => {
      const r = rng(5);
      for (let i = 0; i < 26; i++) {
        c.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.55})`;
        c.fillRect(r() * 60, r() * 256, 2 + r() * 4, 30 + r() * 90);
      }
    },
    true,
  );

export function starGeometry(r1: number, r2: number, depth: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? r1 : r2;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2 });
  g.translate(0, 0, -depth / 2);
  return g;
}

const weighted = (list: Pick[], h: number) => {
  const total = list.reduce((n, p) => n + (p.w ?? 1), 0);
  let r = h * total;
  for (const p of list) {
    r -= p.w ?? 1;
    if (r <= 0) return p;
  }
  return list[list.length - 1];
};

/** Isla flotante + paisaje del bioma para un reto. Solo lee el mapa: no cambia ninguna regla del juego. */
export function buildWorld(level: Level, biome: Biome, quality: Quality): World {
  const map = parseLevel(level);
  const base: Kit = KITS[biome.id] ?? KITS.pradera;
  // en móviles y equipos modestos la vegetación es más ligera (menos triángulos)
  const dens = (quality.lowPower ? 0.62 : 1) * (quality.density ?? 1);
  const kit: Kit = { ...base, density: { tree: base.density.tree * dens, mid: base.density.mid * dens, ground: base.density.ground * (quality.lowPower ? 0.7 : 1) } };
  const cols = map.width;
  const rows = map.height;
  const seed = level.level * 10 + level.challenge;
  const R = rng(seed * 31 + 7);
  const uniforms = { uTime: { value: 0 } };
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(o: T) => (disposables.push(o), o);

  const wx = (x: number) => x - cols / 2 + 0.5;
  const wz = (y: number) => y - rows / 2 + 0.5;
  const isPath = (x: number, y: number) => x >= 0 && y >= 0 && x < cols && y < rows && level.rows[y][x] !== "#";
  const key = (x: number, y: number) => `${x},${y}`;

  // ── Forma de la isla: camino + orilla de césped con contorno irregular ─────────────────────────
  const land = new Map<string, { x: number; y: number; path: boolean }>();
  const add = (x: number, y: number) => {
    if (!land.has(key(x, y))) land.set(key(x, y), { x, y, path: isPath(x, y) });
  };
  for (let y = -1; y <= rows; y++)
    for (let x = -1; x <= cols; x++) {
      if (isPath(x, y)) add(x, y);
      else {
        let ortho = false;
        let diag = false;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            if (isPath(x + dx, y + dy)) {
              if (dx === 0 || dy === 0) ortho = true;
              else diag = true;
            }
          }
        if (ortho || (diag && hash2(x, y, seed) < 0.72)) add(x, y);
      }
    }
  for (let y = -2; y <= rows + 1; y++)
    for (let x = -2; x <= cols + 1; x++) {
      if (land.has(key(x, y))) continue;
      const near = land.has(key(x - 1, y)) || land.has(key(x + 1, y)) || land.has(key(x, y - 1)) || land.has(key(x, y + 1));
      if (near && hash2(x, y, seed + 5) < 0.3) add(x, y);
    }
  // Casillas extra al norte para el hito (quedan detrás del camino y no lo tapan).
  const minLandY = Math.min(...[...land.values()].map((c) => c.y));
  const northRow = [...land.values()].filter((c) => c.y === minLandY && !c.path);
  const pick = northRow.length ? northRow[Math.floor(hash2(1, 2, seed) * northRow.length)] : [...land.values()][0];
  add(pick.x, minLandY - 1);
  add(pick.x + 1, minLandY - 1);
  const landList = [...land.values()].sort((a, b) => a.y - b.y || a.x - b.x);

  const xs = landList.map((c) => wx(c.x));
  const zs = landList.map((c) => wz(c.y));
  const bounds = { minX: Math.min(...xs) - 0.5, maxX: Math.max(...xs) + 0.5, minZ: Math.min(...zs) - 0.5, maxZ: Math.max(...zs) + 0.5 };
  const cx0 = (bounds.minX + bounds.maxX) / 2;
  const cz0 = (bounds.minZ + bounds.maxZ) / 2;

  // ── Terreno orgánico ───────────────────────────────────────────────────────────────────────────
  const pathCells = landList.filter((cell) => cell.path);
  const terrain = buildTerrain({
    cells: landList.map((c) => ({ x: wx(c.x), z: wz(c.y) })),
    path: pathCells.map((c) => ({ x: wx(c.x), z: wz(c.y) })),
    biome,
    seed,
    lowPower: quality.lowPower,
  });
  group.add(terrain.group);
  const H = terrain.heightAt;

  // ── Camino de piedra, salida y meta ───────────────────────────────────────────────────────────
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  const grain = track(grainTexture());
  const slabG = track(paint(slab(0.9, 0.9, 0.17, 0.17, 0.055), biome.pathTint, biome.path, { ao: 0.22, facet: 0, topLight: 0.12 }));
  const pathM = new THREE.InstancedMesh(slabG, track(new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.72, metalness: 0 })), pathCells.length);
  const startCell = pathCells.find((p) => level.rows[p.y][p.x] === "S");
  const goalCell = pathCells.find((p) => level.rows[p.y][p.x] === "G");
  pathCells.forEach((cell, i) => {
    m.makeTranslation(wx(cell.x), 0.0, wz(cell.y));
    pathM.setMatrixAt(i, m);
    const t = 0.93 + hash2(cell.x, cell.y, seed + 12) * 0.1;
    const ch = level.rows[cell.y][cell.x];
    if (ch === "S") c.set("#c8f5da");
    else if (ch === "G") c.set("#ffe27a");
    else c.setRGB(t, t, t);
    pathM.setColorAt(i, c);
  });
  pathM.castShadow = true;
  pathM.receiveShadow = true;
  group.add(pathM);

  const flagGroup = new THREE.Group();
  let flagCloth: THREE.Mesh | null = null;
  let goalRing: THREE.Mesh | null = null;
  const topY = 0.17;
  if (startCell) {
    const tex = track(dashRingTex());
    const ring = new THREE.Mesh(track(new THREE.PlaneGeometry(0.8, 0.8)), track(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(wx(startCell.x), topY + 0.004, wz(startCell.y));
    group.add(ring);
    const pole = new THREE.Mesh(track(prep(flat(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 5), "#e5e7eb"))), track(new THREE.MeshStandardMaterial({ vertexColors: true })));
    pole.position.set(wx(startCell.x) - 0.3, topY + 0.21, wz(startCell.y) - 0.3);
    const cloth = new THREE.Mesh(track(prep(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.08, 0), new THREE.Vector3(0.22, 0.0, 0), new THREE.Vector3(0, -0.08, 0)]))), track(new THREE.MeshBasicMaterial({ color: "#22c55e", side: THREE.DoubleSide })));
    cloth.position.set(0.012, 0.15, 0);
    pole.add(cloth);
    pole.castShadow = true;
    group.add(pole);
  }
  if (goalCell) {
    const gx = wx(goalCell.x);
    const gz = wz(goalCell.y);
    const tex = track(checkerTex());
    const plate = new THREE.Mesh(track(new THREE.PlaneGeometry(0.62, 0.62)), track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })));
    plate.rotation.x = -Math.PI / 2;
    plate.position.set(gx, topY + 0.004, gz);
    plate.receiveShadow = true;
    group.add(plate);
    goalRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.4, 0.035, 8, 28)), track(new THREE.MeshBasicMaterial({ color: "#ffc524", transparent: true, opacity: 0.95 })));
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(gx, topY + 0.03, gz);
    group.add(goalRing);
    flagGroup.position.set(gx - 0.34, topY, gz - 0.34);
    const pole = new THREE.Mesh(track(prep(paint(new THREE.CylinderGeometry(0.02, 0.025, 1.15, 6), "#cfd6df", "#ffffff", { ao: 0.1 }))), track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })));
    pole.position.y = 0.575;
    pole.castShadow = true;
    const ball = new THREE.Mesh(track(prep(new THREE.IcosahedronGeometry(0.055, 1))), track(new THREE.MeshStandardMaterial({ color: "#ffc524", roughness: 0.3, metalness: 0.3, emissive: "#a86f00", emissiveIntensity: 0.4 })));
    ball.position.y = 1.18;
    const clothG = track(new THREE.PlaneGeometry(0.5, 0.32, 10, 4));
    clothG.translate(0.25, 0, 0);
    flagCloth = new THREE.Mesh(clothG, track(new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.7 })));
    flagCloth.position.set(0.03, 0.98, 0);
    flagCloth.castShadow = true;
    flagGroup.add(pole, ball, flagCloth);
    group.add(flagGroup);
  }

  // ── Estrellas (los objetos que se recogen) ──────────────────────────────────────────────────────
  const coins = new Map<string, THREE.Object3D>();
  const starG = track(starGeometry(0.2, 0.09, 0.07));
  const starMat = track(new THREE.MeshStandardMaterial({ color: "#ffc524", roughness: 0.28, metalness: 0.35, emissive: "#ff9a00", emissiveIntensity: 0.45 }));
  const haloMat = track(new THREE.SpriteMaterial({ map: track(glowTex()), color: "#ffd75a", transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  for (const cell of pathCells) {
    if (level.rows[cell.y][cell.x] !== "*") continue;
    const g = new THREE.Group();
    const s = new THREE.Mesh(starG, starMat);
    s.castShadow = true;
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(0.8);
    g.add(s, halo);
    g.position.set(wx(cell.x), 0.52, wz(cell.y));
    group.add(g);
    coins.set(key(cell.x, cell.y), g);
  }

  // ── Colocación de vegetación, hito y objetos ───────────────────────────────────────────────────
  const clearNorth = (cx: number, cy: number, depth: number, wide: number) => {
    for (let dy = 1; dy <= depth; dy++) for (let dx = -wide; dx <= wide; dx++) if (isPath(cx + dx, cy - dy)) return false;
    return true;
  };
  const pathAdjacent = (cx: number, cy: number) => isPath(cx - 1, cy) || isPath(cx + 1, cy) || isPath(cx, cy - 1) || isPath(cx, cy + 1);

  const lmCell = landList.find((cell) => !cell.path && cell.y === minLandY - 1) ?? landList.find((cell) => !cell.path)!;
  const used = new Set<string>([key(lmCell.x, lmCell.y), key(lmCell.x + 1, lmCell.y)]);

  // Estanques
  const lava = biome.id === "volcan";
  const glowBase = lava ? 1.0 : 0.22;
  const ponds: THREE.Mesh[] = [];
  const ripples: THREE.Mesh[] = [];
  if (biome.pond) {
    const candidates = landList.filter((cell) => !cell.path && !used.has(key(cell.x, cell.y)) && pathAdjacent(cell.x, cell.y) && hash2(cell.x, cell.y, seed + 40) < 0.4);
    for (const cell of candidates.slice(0, 2)) {
      used.add(key(cell.x, cell.y));
      const px = wx(cell.x);
      const pz = wz(cell.y);
      const y = H(px, pz);
      const water = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 20)),
        track(new THREE.MeshStandardMaterial({ color: biome.pond, roughness: 0.08, metalness: 0.2, emissive: biome.pond, emissiveIntensity: lava ? 1.0 : 0.25, transparent: !lava, opacity: lava ? 1 : 0.94 })),
      );
      water.position.set(px, y - 0.012, pz);
      water.receiveShadow = true;
      group.add(water);
      ponds.push(water);
      const rim = new THREE.Mesh(track(prep(jitter(paint(new THREE.TorusGeometry(0.4, 0.075, 6, 16), biome.rock[1], biome.rock[0], { ao: 0.1 }), 0.05, seed + cell.x))), track(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 })));
      rim.rotation.x = -Math.PI / 2;
      rim.position.set(px, y + 0.02, pz);
      rim.castShadow = true;
      group.add(rim);
      const ring = new THREE.Mesh(track(new THREE.RingGeometry(0.1, 0.13, 24)), track(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide })));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(px, y + 0.02, pz);
      group.add(ring);
      ripples.push(ring);
    }
  }

  // Piezas procedurales: cristales y el hito cuando el bioma no tiene un modelo equivalente
  const procLit: THREE.BufferGeometry[] = [];
  const procGlow: THREE.BufferGeometry[] = [];
  const placeProc = (p: { lit: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[] }, x: number, z: number, s: number, ry: number) => {
    const y = H(x, z);
    for (const g of p.lit) procLit.push(put(g, { x, y, z, s, ry }));
    for (const g of p.glow) procGlow.push(put(g, { x, y, z, s, ry }));
  };
  if (kit.landmark.proc) placeProc(procLandmark(kit.landmark.proc, biome, seed).piece, wx(lmCell.x) + 0.5, wz(lmCell.y), 1.15, 0);

  // Reparto sobre el césped (cada elemento se apoya en la altura real del terreno)
  type Placement = { pick: Pick; x: number; z: number; ry: number; sq: number };
  const trees: Placement[] = [];
  const mids: Placement[] = [];
  const grounds: Placement[] = [];
  const extras: Placement[] = [];
  landList.forEach((cell, idx) => {
    if (cell.path || used.has(key(cell.x, cell.y))) return;
    const cx = wx(cell.x);
    const cz = wz(cell.y);
    const hh = (k: number) => hash2(cell.x * 7 + k, cell.y * 3 + k, seed + k);
    const jit = (k: number, a = 0.3) => (hh(k) - 0.5) * 2 * a;
    const tallOk = clearNorth(cell.x, cell.y, 2, 1);
    if (tallOk && hh(1) < kit.density.tree && kit.trees.length) {
      trees.push({ pick: weighted(kit.trees, hh(2)), x: cx + jit(3), z: cz + jit(4), ry: hh(5) * 6.28, sq: 1 });
      if (hh(6) < kit.density.tree * 0.32) trees.push({ pick: weighted(kit.trees, hh(7)), x: cx + jit(8, 0.4), z: cz + jit(9, 0.4), ry: hh(10) * 6.28, sq: 1 });
    }
    if (hh(11) < kit.density.mid && kit.mid.length) mids.push({ pick: weighted(kit.mid, hh(12)), x: cx + jit(13), z: cz + jit(14), ry: hh(15) * 6.28, sq: 1 });
    const n = Math.round(kit.density.ground * (1 + hh(16) * 3));
    for (let k = 0; k < n && kit.ground.length; k++) grounds.push({ pick: weighted(kit.ground, hh(20 + k)), x: cx + jit(30 + k, 0.42), z: cz + jit(40 + k, 0.42), ry: hh(50 + k) * 6.28, sq: 1 });
    if (kit.extras.length && pathAdjacent(cell.x, cell.y) && hh(60) < 0.22) extras.push({ pick: weighted(kit.extras, hh(61)), x: cx + jit(62, 0.3), z: cz + jit(63, 0.3), ry: hh(64) * 6.28, sq: 1 });
    if (kit.crystals > 0 && hh(70) < kit.crystals * 0.045 && cell.y <= Math.floor(rows / 2)) {
      const kind = procTree("crystal", biome, seed * 100 + idx);
      placeProc(kind.piece, cx + jit(72, 0.3), cz + jit(73, 0.3), 0.8 + hh(74) * 0.5, hh(75) * 6.28);
    }
  });

  const mergedProc = merge(procLit);
  const mergedGlow = merge(procGlow);
  if (mergedProc) {
    const mesh = new THREE.Mesh(track(mergedProc), track(swayMaterial(uniforms)));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  if (mergedGlow) group.add(new THREE.Mesh(track(mergedGlow), track(new THREE.MeshBasicMaterial({ vertexColors: true }))));

  // ── Paisaje lejano: montañas, mar de nubes, nubes, islotes con puente y cascada ─────────────────
  const peaks: THREE.BufferGeometry[] = [];
  for (let i = 0; i < (quality.lite ? 0 : 18); i++) {
    const a = (i / 18) * Math.PI * 2 + R() * 0.3;
    const dist = 26 + R() * 24;
    const hgt = 6 + R() * 11;
    const rad = 3.2 + R() * 4.5;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist - 10;
    const g = prep(jitter(new THREE.ConeGeometry(rad, hgt, 7 + (i % 2), 4), 0.9, seed + i));
    paint(g, mix(biome.mountains[1], biome.sky[2], 0.35), biome.mountains[0], { ao: 0.0, facet: 0.12, seed: i });
    still(g);
    put(g, { x, y: -11 + hgt / 2, z, ry: R() * 3 });
    peaks.push(g);
    if (biome.snowCaps && hgt > 8) {
      const cap = prep(jitter(new THREE.ConeGeometry(rad * 0.4, hgt * 0.36, 7 + (i % 2), 2), 0.5, seed + i + 50));
      flat(cap, "#ffffff", { facet: 0.05 });
      still(cap);
      put(cap, { x, y: -11 + hgt * 0.83, z, ry: R() * 3 });
      peaks.push(cap);
    }
  }
  const peakG = merge(peaks);
  if (peakG) group.add(new THREE.Mesh(track(peakG), track(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))));

  // Nubes: esferas suaves, blancas arriba y azuladas abajo (volumen sin depender de la luz del sol)
  const puffGeo = track(new THREE.IcosahedronGeometry(1, 2));
  {
    const nrm = puffGeo.attributes.normal as THREE.BufferAttribute;
    const cols3 = new Float32Array(nrm.count * 3);
    const hi = col(biome.cloud);
    const lo = col(mix(biome.cloud, biome.night ? "#6a58c8" : "#b4cdee", 0.55));
    const cc = new THREE.Color();
    for (let i = 0; i < nrm.count; i++) {
      const k = Math.min(1, Math.max(0, nrm.getY(i) * 0.55 + 0.5));
      cc.copy(lo).lerp(hi, k * k * (3 - 2 * k));
      cols3.set([cc.r, cc.g, cc.b], i * 3);
    }
    puffGeo.setAttribute("color", new THREE.BufferAttribute(cols3, 3));
  }
  const cloudMat = track(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const nSea = quality.lite ? 0 : quality.lowPower ? 40 : 70;
  const seaMesh = new THREE.InstancedMesh(puffGeo, cloudMat, nSea);
  const sm = new THREE.Matrix4();
  for (let i = 0; i < nSea; i++) {
    const a = R() * Math.PI * 2;
    const dist = 12 + R() * 48;
    const s = 1.8 + R() * 3.6;
    sm.compose(new THREE.Vector3(Math.cos(a) * dist, -11.2 + R() * 2.4, Math.sin(a) * dist - 8), new THREE.Quaternion(), new THREE.Vector3(s * 1.5, s * 0.6, s));
    seaMesh.setMatrixAt(i, sm);
  }
  group.add(seaMesh);

  const clouds: { g: THREE.Group; v: number; x0: number }[] = [];
  const nClouds = quality.lite ? 0 : quality.lowPower ? 7 : 11;
  for (let i = 0; i < nClouds; i++) {
    const cg = new THREE.Group();
    const n = 5 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const rr = 0.55 + R() * 0.55;
      puff.position.set((k - n / 2) * 0.85 + R() * 0.3, R() * 0.4 + (k % 2) * 0.25, (R() - 0.5) * 0.8);
      puff.scale.set(rr * 1.25, rr * 0.82, rr);
      cg.add(puff);
    }
    const side = i % 2 === 0 ? -1 : 1;
    const x0 = side * (bounds.maxX + 5 + R() * 18);
    const high = i % 3;
    cg.position.set(x0, high === 0 ? -7 - R() * 2 : high === 1 ? 1.5 + R() * 3.5 : -3.5 + R() * 3, bounds.minZ - 12 + R() * 14);
    cg.scale.setScalar(0.9 + R() * 0.9);
    group.add(cg);
    clouds.push({ g: cg, v: 0.12 + R() * 0.2, x0 });
  }

  // Islotes vecinos con su propio terreno; el primero se une a la isla con un puente y otro tiene una cascada
  type Islet = { g: THREE.Group; y0: number; ph: number; terrain: Terrain; cells: { x: number; z: number }[]; pos: THREE.Vector3 };
  const islets: Islet[] = [];
  const waterTex = track(fallTex());
  const rightEdge = terrain.edge.filter((e) => e.nx > 0.7).sort((a, b) => Math.abs(a.z - cz0) - Math.abs(b.z - cz0))[0];
  const leftEdge = terrain.edge.filter((e) => e.nx < -0.7).sort((a, b) => Math.abs(a.z - cz0) - Math.abs(b.z - cz0))[0];
  const slots: { x: number; y: number; z: number; n: number; bridge?: boolean; falls?: boolean }[] = [];
  if (rightEdge) slots.push({ x: rightEdge.x + 3.4, y: -0.1, z: rightEdge.z - 0.2, n: 3, bridge: true });
  if (leftEdge) slots.push({ x: leftEdge.x - 3.0, y: -1.4, z: leftEdge.z + 1.4, n: 3, falls: true });
  slots.push({ x: bounds.maxX + 6.5, y: -3.3, z: cz0 + 3.4, n: 2 }, { x: bounds.minX - 5.5, y: 2.0, z: cz0 - 5.5, n: 2 }, { x: cx0 + 2, y: 2.2, z: bounds.minZ - 7.5, n: 2 });
  const nIslets = quality.lite ? 0 : quality.lowPower ? 3 : 5;
  slots.slice(0, nIslets).forEach((slot, i) => {
    const g = new THREE.Group();
    const cells = slot.n === 3 ? [{ x: -0.5, z: 0 }, { x: 0.5, z: 0 }, { x: 0, z: 0.9 }] : [{ x: -0.4, z: 0 }, { x: 0.45, z: 0.1 }];
    const t = buildTerrain({ cells, path: [], biome, seed: seed + 100 + i, lowPower: true });
    g.add(t.group);
    g.position.set(slot.x, slot.y, slot.z);
    group.add(g);
    islets.push({ g, y0: slot.y, ph: R() * 6, terrain: t, cells, pos: g.position });
    if (slot.falls) {
      // cascada: sale por el borde del islote y cae hasta el mar de nubes
      const e = t.edge.filter((q) => q.nx < -0.6).sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0] ?? t.edge[0];
      const mat = track(new THREE.MeshBasicMaterial({ map: waterTex, color: "#e9fbff", transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false }));
      const fall = new THREE.Mesh(track(new THREE.PlaneGeometry(0.5, 11)), mat);
      fall.position.set(e.x - 0.05, e.y - 5.4, e.z);
      fall.rotation.y = Math.atan2(e.nx, e.nz);
      g.add(fall);
      const stream = new THREE.Mesh(track(new THREE.PlaneGeometry(0.9, 0.4)), mat);
      stream.rotation.x = -Math.PI / 2;
      stream.position.set(e.x + 0.4, e.y + 0.025, e.z);
      g.add(stream);
      const mist = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: track(glowTex()), color: "#ffffff", transparent: true, opacity: 0.8, depthWrite: false })));
      mist.scale.setScalar(3.2);
      mist.position.set(e.x - 0.2, e.y - 10.8, e.z);
      g.add(mist);
    }
  });

  // Puente de cuerdas entre la isla y el primer islote
  const bridgeSegments: { x: number; y: number; z: number; ry: number }[] = [];
  const bridgeIslet = slots[0]?.bridge ? islets[0] : null;
  if (bridgeIslet && rightEdge) {
    const x0 = rightEdge.x - 0.15;
    const x1 = bridgeIslet.pos.x - 0.95;
    const y0 = rightEdge.y;
    const y1 = bridgeIslet.pos.y + 0.1;
    const z0 = rightEdge.z;
    const z1 = bridgeIslet.pos.z;
    const n = Math.max(3, Math.round((x1 - x0) / 0.62));
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      bridgeSegments.push({ x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u - Math.sin(Math.PI * u) * 0.28, z: z0 + (z1 - z0) * u, ry: Math.PI / 2 + (R() - 0.5) * 0.1 });
    }
    for (const side of [-0.34, 0.34]) {
      const pts = bridgeSegments.map((s) => new THREE.Vector3(s.x, s.y + 0.42, s.z + side));
      const tube = new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.02, 5, false)), track(new THREE.MeshStandardMaterial({ color: "#b98a52", roughness: 0.9 })));
      tube.castShadow = true;
      group.add(tube);
      for (const idx of [0, bridgeSegments.length - 1]) {
        const s = bridgeSegments[idx];
        const post = new THREE.Mesh(track(prep(paint(new THREE.CylinderGeometry(0.035, 0.045, 0.5, 6), "#6b4426", "#a8774a", { ao: 0.2 }))), track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));
        post.position.set(s.x, s.y + 0.25, s.z + side);
        post.castShadow = true;
        group.add(post);
      }
    }
  }

  // Partículas ambientales
  const nP = quality.lite ? 0 : quality.particles;
  const pPos = new Float32Array(nP * 3);
  const pSeed = new Float32Array(nP * 3);
  const spanX = bounds.maxX - bounds.minX + 6;
  const spanZ = bounds.maxZ - bounds.minZ + 6;
  for (let i = 0; i < nP; i++) {
    pSeed.set([R(), R(), R()], i * 3);
    pPos.set([bounds.minX - 3 + R() * spanX, R() * 4, bounds.minZ - 3 + R() * spanZ], i * 3);
  }
  const pGeo = track(new THREE.BufferGeometry());
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  const pts = new THREE.Points(
    pGeo,
    track(new THREE.PointsMaterial({ color: biome.particleColor, size: biome.particles === "snow" ? 0.11 : 0.08, map: track(dotTex()), transparent: true, opacity: 0.85, depthWrite: false, sizeAttenuation: true, blending: biome.particles === "embers" || biome.particles === "sparkles" || biome.particles === "fireflies" ? THREE.AdditiveBlending : THREE.NormalBlending })),
  );
  pts.frustumCulled = false;
  group.add(pts);

  // ── Modelos GLB (carga diferida, instanciados) ──────────────────────────────────────────────────
  const tint: Tint = kit.tint;
  const ready = loadModels(modelsOf(kit)).then((tpl: Map<string, Template>) => {
    const inst = new Instancer(tpl, uniforms);
    const place = (p: Placement) => {
      const y = H(p.x, p.z);
      inst.add(p.pick.id, tint, p.x, y, p.z, p.pick.h * (0.9 + hash2(p.x * 9, p.z * 9, seed) * 0.28), p.ry, p.sq);
    };
    trees.forEach(place);
    mids.forEach(place);
    grounds.forEach(place);
    extras.forEach(place);
    // hito del bioma
    if (kit.landmark.glb) {
      const base = { x: wx(lmCell.x) + 0.5, z: wz(lmCell.y) };
      kit.landmark.glb.forEach((p, i) => {
        const dx = i === 0 ? 0 : (i % 2 ? 1 : -1) * (0.85 + Math.floor((i - 1) / 2) * 0.5);
        const x = base.x + dx;
        const z = base.z + (i === 0 ? 0 : 0.3);
        inst.add(p.id, tint, x, H(x, z), z, p.h, i === 0 ? 0 : i % 2 ? -0.3 : 0.3, 1);
      });
    }
    // tablones del puente
    for (const s of bridgeSegments) {
      const mt = new THREE.Matrix4().makeTranslation(s.x, s.y, s.z);
      inst.addMatrix("q_ruin_bridge", { wood: "#caa070", stone: "#caa070" }, mt.multiply(new THREE.Matrix4().makeRotationY(s.ry)).multiply(new THREE.Matrix4().makeScale(0.27, 0.34, 0.3)));
    }
    inst.build(group, track, quality.shadows);

    // árboles, rocas y flores de los islotes
    islets.forEach((it, i) => {
      const ii = new Instancer(tpl, uniforms);
      it.cells.forEach((cell, k) => {
        const pickTree = weighted(kit.trees, hash2(i, k, seed));
        ii.add(pickTree.id, tint, cell.x + (hash2(k, i, seed + 1) - 0.5) * 0.5, it.terrain.heightAt(cell.x, cell.z), cell.z + (hash2(i, k, seed + 2) - 0.5) * 0.3, pickTree.h * 0.82, hash2(k, k, i) * 6.28, 1);
        if (kit.mid.length) {
          const mp = weighted(kit.mid, hash2(k, i, seed + 3));
          ii.add(mp.id, tint, cell.x + 0.3, it.terrain.heightAt(cell.x + 0.3, cell.z + 0.25), cell.z + 0.25, mp.h, 1, 1);
        }
        if (kit.ground.length) {
          const gp = weighted(kit.ground, hash2(i, k, seed + 4));
          ii.add(gp.id, tint, cell.x - 0.25, it.terrain.heightAt(cell.x - 0.25, cell.z - 0.2), cell.z - 0.2, gp.h, 2, 1);
        }
      });
      ii.build(it.g, track, quality.shadows);
    });
  });

  // ── Animación ambiental ───────────────────────────────────────────────────────────────────────
  const clothPos = flagCloth ? (flagCloth.geometry.attributes.position as THREE.BufferAttribute) : null;
  const clothBase = clothPos ? Float32Array.from(clothPos.array as Float32Array) : null;
  const drift = bounds.maxX + 40;

  function update(t: number, dt: number, calm: boolean) {
    uniforms.uTime.value = calm ? 0 : t;
    const k = calm ? 0 : 1;
    coins.forEach((o, kk) => {
      if (!o.visible) return;
      const [cx, cy] = kk.split(",").map(Number);
      o.rotation.y = t * 2.2 + cx;
      o.position.y = 0.52 + Math.sin(t * 2.4 + cy) * 0.05 * (k || 0.4);
    });
    if (goalRing) {
      const s = 1 + Math.sin(t * 3) * 0.06 * (k || 0.3);
      goalRing.scale.set(s, s, 1);
    }
    if (clothPos && clothBase) {
      for (let i = 0; i < clothPos.count; i++) {
        const bx = clothBase[i * 3];
        clothPos.setZ(i, Math.sin(bx * 9 - t * 5.5) * 0.045 * (bx / 0.5) * (k || 0.3));
      }
      clothPos.needsUpdate = true;
      flagCloth!.geometry.computeVertexNormals();
    }
    ponds.forEach((p, i) => {
      (p.material as THREE.MeshStandardMaterial).emissiveIntensity = glowBase + Math.sin(t * 1.6 + i) * (lava ? 0.25 : 0.08) * (k || 0.3);
    });
    ripples.forEach((r, i) => {
      const u = ((t * 0.5 + i * 0.37) % 1) * (k || 0.5);
      r.scale.setScalar(1 + u * 2.6);
      (r.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - u);
    });
    if (!calm) {
      clouds.forEach((cl) => {
        cl.g.position.x = ((cl.x0 + t * cl.v * 3 + drift) % (drift * 2)) - drift;
      });
      islets.forEach((it) => {
        // el islote del puente no se mueve, para que el puente siga apoyado en sus dos extremos
        it.g.position.y = it.y0 + (it === bridgeIslet ? 0 : Math.sin(t * 0.6 + it.ph) * 0.14);
      });
      waterTex.offset.y = -t * 0.9;
      const arr = pGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < nP; i++) {
        const a = pSeed[i * 3];
        const b = pSeed[i * 3 + 1];
        const cc = pSeed[i * 3 + 2];
        let x = pPos[i * 3];
        let y = pPos[i * 3 + 1];
        let z = pPos[i * 3 + 2];
        if (biome.particles === "snow") {
          y -= dt * (0.35 + a * 0.4);
          x += Math.sin(t + b * 6) * dt * 0.2;
          if (y < -0.6) y = 4;
        } else if (biome.particles === "embers") {
          y += dt * (0.3 + a * 0.5);
          x += Math.sin(t * 1.3 + b * 6) * dt * 0.3;
          if (y > 4.2) y = -0.2;
        } else {
          y += Math.sin(t * (0.6 + a) + b * 9) * dt * 0.25;
          x += Math.cos(t * (0.4 + cc) + a * 9) * dt * 0.2;
          z += Math.sin(t * (0.5 + b) + cc * 9) * dt * 0.2;
          if (y < 0.1) y = 0.1;
          if (y > 3.8) y = 3.8;
        }
        pPos[i * 3] = x;
        pPos[i * 3 + 1] = y;
        pPos[i * 3 + 2] = z;
        arr.setXYZ(i, x, y, z);
      }
      arr.needsUpdate = true;
      (pts.material as THREE.PointsMaterial).opacity = biome.particles === "sparkles" ? 0.6 + Math.sin(t * 4) * 0.25 : 0.85;
    }
  }

  function setTaken(taken: Set<string>) {
    coins.forEach((o, kk) => {
      o.visible = !taken.has(kk);
    });
  }

  function dispose() {
    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    for (const d of disposables) d.dispose();
    terrain.dispose();
    islets.forEach((i) => i.terrain.dispose());
    pathM.dispose();
    seaMesh.dispose();
  }

  return {
    group,
    bounds,
    cell: (x, y) => new THREE.Vector3(wx(x), topY, wz(y)),
    edge: terrain.edge,
    heightAt: H,
    uniforms,
    ready,
    setTaken,
    update,
    dispose,
  };
}
