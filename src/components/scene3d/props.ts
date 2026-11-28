import * as THREE from "three";
import type { Biome, Landmark, TreeKind } from "./biomes";
import { blob, flat, jitter, mix, paint, prep, rng, still, sway } from "./geo";

/** Resultado de una pieza: geometría iluminada y geometría que brilla por sí sola (lava, cristal, ventanas). */
export type Piece = { lit: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[] };
const piece = (): Piece => ({ lit: [], glow: [] });

const cyl = (rt: number, rb: number, h: number, seg: number, seed: number, jit = 0.02) =>
  prep(jitter(new THREE.CylinderGeometry(rt, rb, h, seg, 1), jit, seed));
const cone = (r: number, h: number, seg: number, seed: number, jit = 0.02) =>
  prep(jitter(new THREE.ConeGeometry(r, h, seg, 1), jit, seed));

/** Colores de las copas y plantas de cada bioma: [oscuro, claro]. */
const LEAF: Record<string, [string, string]> = {
  pradera: ["#2c9a3f", "#92e85c"],
  bosque: ["#1f7a45", "#5fcf7a"],
  playa: ["#2a9a4a", "#8be06a"],
  cristales: ["#7a58d0", "#c4a2ff"],
  volcan: ["#4a3a3e", "#7a5a5a"],
  algodon: ["#ff7ab6", "#ffd0e8"],
  hielo: ["#2c7a7a", "#8fe3d4"],
  selva: ["#17803a", "#6fe04f"],
  galaxia: ["#5a3fc8", "#b79cff"],
  castillo: ["#2f9a3f", "#9cec5c"],
};
const leaf = (b: Biome) => LEAF[b.id] ?? LEAF.pradera;

function trunk(h: number, r: number, seed: number, color: [string, string] = ["#6b4426", "#a8774a"]) {
  return sway(paint(cyl(r * 0.7, r, h, 6, seed), color[0], color[1], { ao: 0.25 }), 0.1).translate(0, h / 2, 0);
}

/** Árbol u otra planta, con la base en (0,0,0). `h` aproximado en celdas. */
export function tree(kind: TreeKind, b: Biome, seed: number): { piece: Piece; tall: number } {
  const p = piece();
  const [ld, ll] = leaf(b);
  const r = rng(seed);
  switch (kind) {
    case "round": {
      p.lit.push(trunk(0.46, 0.075, seed));
      const main = sway(blob(0.34, 0.28, seed, ld, ll), 0.1).translate(0, 0.78, 0);
      const l = sway(blob(0.24, 0.3, seed + 1, ld, ll), 0.1).translate(-0.22, 0.58, 0.05);
      const rr = sway(blob(0.25, 0.3, seed + 2, ld, ll), 0.1).translate(0.23, 0.6, -0.04);
      const top = sway(blob(0.2, 0.3, seed + 3, ld, mix(ll, "#ffffff", 0.18)), 0.1).translate(-0.02, 1.0, 0.06);
      p.lit.push(main, l, rr, top);
      if (b.id === "pradera" || b.id === "castillo") {
        for (let i = 0; i < 4; i++) {
          const a = r() * 6.28;
          p.lit.push(sway(flat(prep(new THREE.IcosahedronGeometry(0.035, 0)), "#ff5d73"), 0.1).translate(Math.cos(a) * 0.3, 0.7 + r() * 0.3, Math.sin(a) * 0.3));
        }
      }
      return { piece: p, tall: 1.2 };
    }
    case "jungle": {
      p.lit.push(trunk(0.85, 0.08, seed, ["#5a3a22", "#9a6c3e"]));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + r();
        p.lit.push(sway(blob(0.3 + r() * 0.1, 0.3, seed + i, ld, ll), 0.1).translate(Math.cos(a) * 0.3, 1.0 + r() * 0.25, Math.sin(a) * 0.3));
      }
      p.lit.push(sway(blob(0.34, 0.3, seed + 9, ld, mix(ll, "#ffffff", 0.15)), 0.1).translate(0, 1.2, 0));
      return { piece: p, tall: 1.6 };
    }
    case "pine":
    case "snowpine": {
      p.lit.push(trunk(0.22, 0.06, seed));
      const tiers = [
        [0.34, 0.5, 0.36],
        [0.27, 0.46, 0.64],
        [0.19, 0.42, 0.9],
      ];
      tiers.forEach(([rad, h, y], i) => {
        p.lit.push(sway(paint(cone(rad, h, 7, seed + i, 0.03), ld, ll, { ao: 0.3 }), 0.12).translate(0, y, 0));
        if (kind === "snowpine")
          p.lit.push(sway(flat(cone(rad * 0.82, h * 0.55, 7, seed + i + 5, 0.03), "#ffffff", { facet: 0.03 }), 0.12).translate(0, y + h * 0.25, 0.01));
      });
      return { piece: p, tall: 1.2 };
    }
    case "palm": {
      const lean = 0.18 + r() * 0.12;
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        p.lit.push(
          sway(paint(cyl(0.05 - t * 0.012, 0.062 - t * 0.012, 0.2, 6, seed + i, 0.01), "#8a5a33", "#c28a52"), 0.1)
            .rotateZ(-lean * t * 0.9)
            .translate(lean * t * t * 1.4, 0.1 + i * 0.18, 0),
        );
      }
      const topX = lean * 1.4;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const frond = sway(paint(cone(0.1, 0.62, 4, seed + i, 0.02), ld, ll, { ao: 0.1 }), 0.1);
        frond.scale(1, 1, 0.35);
        frond.rotateZ(-Math.PI / 2 + 0.4);
        frond.translate(0.31, 0, 0);
        frond.rotateY(a);
        frond.translate(topX, 0.95, 0);
        p.lit.push(frond);
      }
      p.lit.push(sway(flat(prep(new THREE.IcosahedronGeometry(0.06, 0)), "#6b4426"), 0.1).translate(topX + 0.04, 0.92, 0.05));
      p.lit.push(sway(flat(prep(new THREE.IcosahedronGeometry(0.06, 0)), "#6b4426"), 0.1).translate(topX - 0.05, 0.9, -0.04));
      return { piece: p, tall: 1.3 };
    }
    case "cactus": {
      const g = "#3fae55";
      const d = "#1f7a3f";
      p.lit.push(sway(paint(cyl(0.1, 0.12, 0.72, 8, seed, 0.01), d, g, { ao: 0.3 }), 0.06).translate(0, 0.36, 0));
      p.lit.push(sway(paint(prep(new THREE.IcosahedronGeometry(0.1, 1)), d, g), 0.06).translate(0, 0.74, 0));
      p.lit.push(sway(paint(cyl(0.065, 0.07, 0.26, 8, seed + 1, 0.01), d, g), 0.06).rotateZ(Math.PI / 2).translate(0.19, 0.38, 0));
      p.lit.push(sway(paint(cyl(0.06, 0.065, 0.3, 8, seed + 2, 0.01), d, g), 0.06).translate(0.32, 0.52, 0));
      p.lit.push(sway(paint(cyl(0.06, 0.065, 0.2, 8, seed + 3, 0.01), d, g), 0.06).rotateZ(Math.PI / 2).translate(-0.16, 0.5, 0));
      p.lit.push(sway(paint(cyl(0.055, 0.06, 0.24, 8, seed + 4, 0.01), d, g), 0.06).translate(-0.27, 0.62, 0));
      p.lit.push(sway(flat(prep(new THREE.IcosahedronGeometry(0.045, 0)), "#ff6bb5"), 0.06).translate(0.02, 0.84, 0.04));
      return { piece: p, tall: 0.9 };
    }
    case "crystal": {
      const base = b.id === "hielo" ? ["#9fe6ff", "#e9fbff"] : b.id === "galaxia" ? ["#ff7ae0", "#ffd0f5"] : b.id === "volcan" ? ["#ff7a1c", "#ffd06a"] : ["#8fe9ff", "#e6fbff"];
      const spikes = [
        [0, 0, 0.9, 0.13, 0],
        [0.18, 0.06, 0.55, 0.1, 0.3],
        [-0.17, 0.04, 0.62, 0.1, -0.28],
        [0.05, -0.17, 0.45, 0.08, 0.1],
      ];
      spikes.forEach(([x, z, h, rad, tilt], i) => {
        const c = paint(cone(rad, h, 5, seed + i, 0.015), base[0], base[1], { ao: 0.05, facet: 0.1, topLight: 0.15 });
        p.lit.push(still(c).rotateZ(tilt).translate(x, h / 2 - 0.02, z));
        p.glow.push(still(flat(cone(rad * 0.4, h * 0.7, 5, seed + i + 9, 0), mix(base[0], "#ffffff", 0.4))).rotateZ(tilt).translate(x, h * 0.36, z));
      });
      p.lit.push(still(blob(0.2, 0.3, seed + 20, "#5a4f7a", "#9a8fb8")).scale(1.2, 0.5, 1.2).translate(0, 0.04, 0));
      return { piece: p, tall: 1.0 };
    }
    case "dead": {
      p.lit.push(sway(paint(cyl(0.05, 0.09, 0.7, 5, seed, 0.03), "#241c20", "#4a3c42"), 0.05).translate(0, 0.35, 0));
      p.lit.push(sway(paint(cyl(0.03, 0.05, 0.38, 5, seed + 1, 0.03), "#241c20", "#4a3c42"), 0.05).rotateZ(0.9).translate(0.17, 0.55, 0));
      p.lit.push(sway(paint(cyl(0.025, 0.04, 0.3, 5, seed + 2, 0.03), "#241c20", "#4a3c42"), 0.05).rotateZ(-0.8).translate(-0.14, 0.62, 0));
      p.glow.push(still(flat(cone(0.025, 0.22, 4, seed + 3, 0), "#ff7a1c")).translate(0.0, 0.2, 0.09));
      return { piece: p, tall: 0.9 };
    }
    case "candy": {
      p.lit.push(sway(paint(cyl(0.035, 0.04, 0.62, 6, seed, 0), "#fff5e6", "#ffffff"), 0.06).translate(0, 0.31, 0));
      const sphere = prep(new THREE.SphereGeometry(0.3, 12, 8));
      const pos = sphere.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(pos.count * 3);
      const c1 = new THREE.Color("#ff7ab6");
      const c2 = new THREE.Color("#fff2f8");
      const c3 = new THREE.Color("#ffc24a");
      for (let i = 0; i < pos.count; i++) {
        const ang = Math.atan2(pos.getZ(i), pos.getX(i)) + pos.getY(i) * 6;
        const k = Math.floor(((ang / Math.PI + 4) * 3) % 3);
        const c = k === 0 ? c1 : k === 1 ? c2 : c3;
        colors.set([c.r, c.g, c.b], i * 3);
      }
      sphere.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      p.lit.push(sway(sphere, 0.08).translate(0, 0.86, 0));
      return { piece: p, tall: 1.2 };
    }
  }
}

/** Piezas pequeñas del suelo. */
export function small(kind: "bush" | "rock" | "flowers" | "mushroom" | "tuft", b: Biome, seed: number): Piece {
  const p = piece();
  const [ld, ll] = leaf(b);
  const r = rng(seed);
  switch (kind) {
    case "bush":
      p.lit.push(sway(blob(0.17, 0.3, seed, ld, ll), 0.1).translate(-0.1, 0.13, 0), sway(blob(0.18, 0.3, seed + 1, ld, ll), 0.1).translate(0.1, 0.14, 0.02), sway(blob(0.15, 0.3, seed + 2, ld, mix(ll, "#fff", 0.12)), 0.1).translate(0, 0.24, -0.02));
      for (let i = 0; i < 3; i++) p.lit.push(sway(flat(prep(new THREE.IcosahedronGeometry(0.03, 0)), ["#ff7ab8", "#ffd43b", "#ffffff"][i]), 0.1).translate((r() - 0.5) * 0.3, 0.2 + r() * 0.15, 0.14));
      break;
    case "rock": {
      const hue = b.rock;
      p.lit.push(still(paint(prep(jitter(new THREE.DodecahedronGeometry(0.18, 0), 0.07, seed)), hue[1], hue[0], { ao: 0.35, facet: 0.08 })).scale(1, 0.75, 1).translate(0, 0.1, 0));
      p.lit.push(still(paint(prep(jitter(new THREE.DodecahedronGeometry(0.1, 0), 0.05, seed + 1)), hue[1], hue[0], { ao: 0.3 })).translate(0.2, 0.06, 0.08));
      if (b.glow && (b.id === "volcan" || b.id === "hielo")) p.glow.push(still(flat(cone(0.04, 0.3, 4, seed + 3, 0), b.glow)).translate(-0.05, 0.22, 0.1));
      break;
    }
    case "flowers": {
      const cols = ["#ff7ab8", "#ffd43b", "#ffffff", "#9b8cff", "#ff9a4d"];
      for (let i = 0; i < 4; i++) {
        const x = (r() - 0.5) * 0.4;
        const z = (r() - 0.5) * 0.3;
        const h = 0.12 + r() * 0.1;
        p.lit.push(sway(flat(cyl(0.008, 0.01, h, 4, seed + i, 0), "#3fa34d"), 0.3).translate(x, h / 2, z));
        p.lit.push(sway(flat(prep(new THREE.IcosahedronGeometry(0.045, 0)), cols[(seed + i) % cols.length]), 0.3).translate(x, h + 0.02, z));
      }
      break;
    }
    case "mushroom":
      p.lit.push(still(flat(cyl(0.035, 0.045, 0.1, 6, seed, 0), "#fff3e0")).translate(0, 0.05, 0));
      p.lit.push(still(paint(prep(new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), "#d92c40", "#ff6a78")).translate(0, 0.1, 0));
      p.lit.push(still(flat(prep(new THREE.IcosahedronGeometry(0.018, 0)), "#ffffff")).translate(0.04, 0.17, 0.03));
      p.lit.push(still(flat(prep(new THREE.IcosahedronGeometry(0.015, 0)), "#ffffff")).translate(-0.04, 0.16, -0.02));
      if (b.glow) p.glow.push(still(flat(prep(new THREE.IcosahedronGeometry(0.02, 0)), b.glow)).translate(0, 0.2, 0));
      break;
    default:
      for (let i = 0; i < 5; i++) {
        const x = (r() - 0.5) * 0.28;
        const z = (r() - 0.5) * 0.2;
        p.lit.push(sway(paint(cone(0.025, 0.16 + r() * 0.1, 3, seed + i, 0), ld, ll, { ao: 0.1 }), 0.4).translate(x, 0.09, z).rotateZ((r() - 0.5) * 0.4));
      }
  }
  return p;
}

/** Hito del bioma, apoyado en el suelo, ocupa más o menos una casilla. */
export function landmark(kind: Landmark, b: Biome, seed: number): { piece: Piece; tall: number } {
  const p = piece();
  const [ld, ll] = leaf(b);
  switch (kind) {
    case "hut": {
      p.lit.push(still(paint(cyl(0.42, 0.46, 0.4, 10, seed, 0.01), "#cdbfa0", "#fff3d2", { ao: 0.3 })).translate(0, 0.2, 0));
      const dome = prep(new THREE.SphereGeometry(0.46, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2));
      p.lit.push(still(paint(dome, "#2a62c9", "#7fb4ff", { ao: 0.2, topLight: 0.12 })).translate(0, 0.4, 0));
      p.lit.push(still(flat(cone(0.04, 0.2, 6, seed, 0), "#ffcf3a")).translate(0, 0.98, 0));
      p.lit.push(still(flat(prep(new THREE.BoxGeometry(0.2, 0.28, 0.06)), "#8a5a33")).translate(0, 0.14, 0.45));
      p.lit.push(still(flat(prep(new THREE.BoxGeometry(0.34, 0.06, 0.16)), "#bfb29a")).translate(0, 0.03, 0.54));
      p.glow.push(still(flat(prep(new THREE.BoxGeometry(0.1, 0.1, 0.03)), "#ffe9a0")).translate(-0.28, 0.26, 0.37).rotateY(0));
      p.glow.push(still(flat(prep(new THREE.BoxGeometry(0.1, 0.1, 0.03)), "#ffe9a0")).translate(0.28, 0.26, 0.37));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        p.lit.push(still(flat(prep(new THREE.BoxGeometry(0.05, 0.12, 0.05)), "#e8dcc0")).translate(Math.cos(a) * 0.62, 0.06, Math.sin(a) * 0.62));
      }
      return { piece: p, tall: 1.0 };
    }
    case "bigtree": {
      p.lit.push(sway(paint(cyl(0.2, 0.3, 1.1, 8, seed, 0.03), "#5a3a22", "#a8774a", { ao: 0.3 }), 0.04).translate(0, 0.55, 0));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.5;
        p.lit.push(still(paint(cone(0.1, 0.34, 4, seed + i, 0.02), "#4a2e18", "#8a5a33")).rotateZ(0.9).rotateY(a).translate(Math.cos(a) * 0.27, 0.1, Math.sin(a) * 0.27));
      }
      const spots: [number, number, number, number][] = [[0, 1.55, 0, 0.62], [-0.42, 1.28, 0.08, 0.44], [0.42, 1.3, -0.06, 0.46], [0.05, 1.28, 0.42, 0.4], [-0.05, 1.3, -0.4, 0.42], [0.1, 1.95, 0.02, 0.4]];
      spots.forEach(([x, y, z, rad], i) => p.lit.push(sway(blob(rad, 0.28, seed + i, ld, ll, 2), 0.05).translate(x, y, z)));
      return { piece: p, tall: 2.3 };
    }
    case "crystals": {
      const pal = b.id === "galaxia" ? ["#7a3fd0", "#ff9af0"] : ["#6ad0ff", "#e8fbff"];
      const big: [number, number, number, number, number][] = [[0, 0, 1.5, 0.2, 0], [0.3, 0.1, 0.9, 0.14, 0.3], [-0.28, 0.08, 1.05, 0.15, -0.28], [0.08, -0.3, 0.7, 0.12, 0.12], [-0.1, 0.28, 0.6, 0.1, -0.1]];
      big.forEach(([x, z, h, rad, tilt], i) => {
        p.lit.push(still(paint(cone(rad, h, 6, seed + i, 0.015), pal[0], pal[1], { ao: 0.05, facet: 0.12, topLight: 0.2 })).rotateZ(tilt).translate(x, h / 2 - 0.02, z));
        p.glow.push(still(flat(cone(rad * 0.35, h * 0.7, 6, seed + i + 9, 0), mix(pal[1], "#ffffff", 0.5))).rotateZ(tilt).translate(x, h * 0.36, z));
      });
      p.lit.push(still(blob(0.4, 0.3, seed + 30, b.rock[1], b.rock[0])).scale(1.15, 0.45, 1.15).translate(0, 0.05, 0));
      return { piece: p, tall: 1.7 };
    }
    case "volcano": {
      const cone9 = prep(jitter(new THREE.CylinderGeometry(0.2, 0.7, 1.15, 9, 1), 0.07, seed));
      p.lit.push(still(paint(cone9, "#241c20", "#6a5560", { ao: 0.2, facet: 0.1 })).translate(0, 0.58, 0));
      p.glow.push(still(flat(prep(new THREE.CircleGeometry(0.17, 9)), "#ffb03a")).rotateX(-Math.PI / 2).translate(0, 1.14, 0));
      [-0.5, 0.2, 1.6].forEach((a, i) => {
        const g = still(flat(prep(new THREE.BoxGeometry(0.07, 0.95, 0.03)), "#ff7a1c"));
        g.translate(0, -0.1, 0.0).rotateX(0.2).translate(0, 0.55, 0.0);
        g.rotateY(a);
        const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        g.translate(dir.x * 0.34 * 1.0, 0, dir.z * 0.34 * 1.0);
        p.glow.push(g.translate(0, i * 0.02, 0));
      });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.6;
        p.lit.push(still(paint(cone(0.09, 0.5, 4, seed + i, 0.02), "#1a1418", "#4a3a42")).rotateZ(0.5).rotateY(a).translate(Math.cos(a) * 0.55, 0.2, Math.sin(a) * 0.55));
      }
      return { piece: p, tall: 1.4 };
    }
    case "icetower": {
      p.lit.push(still(blob(0.55, 0.2, seed, "#c9e4f5", "#ffffff")).scale(1.1, 0.3, 1.1).translate(0, 0.05, 0));
      p.lit.push(still(paint(cyl(0.3, 0.36, 1.1, 8, seed, 0.015), "#6f84a8", "#bccbe0", { ao: 0.3, facet: 0.1 })).translate(0, 0.62, 0));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        if (i % 2 === 0) p.lit.push(still(flat(prep(new THREE.BoxGeometry(0.12, 0.12, 0.1)), "#a9bad2")).rotateY(-a).translate(Math.cos(a) * 0.31, 1.22, Math.sin(a) * 0.31));
      }
      p.glow.push(still(flat(prep(new THREE.BoxGeometry(0.08, 0.16, 0.04)), "#9ff0ff")).translate(0, 0.66, 0.31));
      p.lit.push(still(paint(cone(0.17, 0.65, 6, seed + 4, 0.01), "#6fd6ff", "#e8fbff", { ao: 0.02, topLight: 0.2 })).translate(0, 1.55, 0));
      p.glow.push(still(flat(cone(0.07, 0.45, 6, seed + 5, 0), "#ffffff")).translate(0, 1.55, 0));
      return { piece: p, tall: 2.0 };
    }
    case "castle": {
      const stone: [string, string] = ["#b8aea4", "#f2e8dc"];
      p.lit.push(still(paint(prep(new THREE.BoxGeometry(0.62, 0.9, 0.62)), stone[0], stone[1], { ao: 0.3 })).translate(0, 0.45, 0));
      p.lit.push(still(flat(prep(new THREE.BoxGeometry(0.7, 0.1, 0.7)), "#d9cfc2")).translate(0, 0.94, 0));
      [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]].forEach(([x, z], i) => {
        p.lit.push(still(paint(cyl(0.15, 0.17, 1.2, 8, seed + i, 0.01), stone[0], stone[1], { ao: 0.3 })).translate(x, 0.6, z));
        p.lit.push(still(paint(cone(0.2, 0.42, 8, seed + i, 0.01), "#c0352e", "#ff7a6a", { ao: 0.1 })).translate(x, 1.4, z));
      });
      p.lit.push(still(flat(prep(new THREE.BoxGeometry(0.22, 0.36, 0.06)), "#5a3a22")).translate(0, 0.18, 0.33));
      p.glow.push(still(flat(prep(new THREE.BoxGeometry(0.08, 0.12, 0.03)), "#ffe9a0")).translate(-0.2, 0.62, 0.32));
      p.glow.push(still(flat(prep(new THREE.BoxGeometry(0.08, 0.12, 0.03)), "#ffe9a0")).translate(0.2, 0.62, 0.32));
      p.lit.push(still(flat(cyl(0.012, 0.012, 0.4, 4, seed, 0), "#e6e6e6")).translate(0, 1.2, 0));
      p.lit.push(sway(flat(prep(new THREE.BoxGeometry(0.18, 0.1, 0.01)), "#ffcf3a"), 0.2).translate(0.1, 1.34, 0));
      return { piece: p, tall: 1.7 };
    }
    case "candy": {
      p.lit.push(still(paint(cone(0.34, 0.5, 14, seed, 0), "#e0a05a", "#ffd9a0", { ao: 0.2 })).rotateX(Math.PI).translate(0, 0.25, 0));
      [0.62, 0.8, 0.96].forEach((y, i) => p.lit.push(still(paint(prep(new THREE.SphereGeometry(0.36 - i * 0.07, 12, 8)), "#ff74b0", "#ffd0e6", { ao: 0.15 })).scale(1, 0.55, 1).translate(0, y, 0)));
      p.lit.push(still(flat(prep(new THREE.IcosahedronGeometry(0.07, 1)), "#d92c40")).translate(0, 1.1, 0));
      return { piece: p, tall: 1.3 };
    }
  }
}
