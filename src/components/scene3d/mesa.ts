import * as THREE from "three";
import { hash2 } from "./geo";
import { vnoise } from "./terrain";

/**
 * Meseta rocosa orgánica: un contorno irregular con capas geológicas visibles (bandas de tierra y roca con repisas),
 * un borde de césped que cuelga y una cima suave. Se usa como complemento de los modelos reales (árboles, rocas, cascada).
 */
export type MesaOpts = { cx: number; cz: number; rx: number; rz: number; height: number; seed: number; earth: [string, string]; rock: [string, string]; grass: [string, string] };

const C = (s: string) => new THREE.Color(s);

export function buildMesa(o: MesaOpts) {
  const N = 72;
  const bands = 7;
  const layers = [C(o.earth[0]), C(o.rock[0]), C(o.earth[1]), C(o.rock[1]), C(o.earth[0]), C(o.rock[0]), C(o.earth[1])];
  const outline = (k: number, i: number) => {
    const a = (i / N) * Math.PI * 2;
    const n = vnoise(Math.cos(a) * 1.4 + o.seed, Math.sin(a) * 1.4, o.seed) * 0.34 + vnoise(a * 3, k * 0.7, o.seed + 3) * 0.14;
    const ledge = 1 + (hash2(k, 3, o.seed) - 0.5) * 0.1 + (k === bands ? -0.04 : 0);
    // más ancha en la base (talud) y con repisas por banda
    const base = 1 + (1 - k / bands) * 0.1;
    const r = (0.86 + n) * ledge * base;
    return [o.cx + Math.cos(a) * o.rx * r, o.cz + Math.sin(a) * o.rz * r] as const;
  };
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const push = (x: number, y: number, z: number, c: THREE.Color, k = 1) => {
    pos.push(x, y, z);
    col.push(c.r * k, c.g * k, c.b * k);
    return pos.length / 3 - 1;
  };
  const rings: number[][] = [];
  for (let k = 0; k <= bands; k++) {
    const y = (k / bands) * o.height;
    const ring: number[] = [];
    for (let i = 0; i <= N; i++) {
      const [x, z] = outline(k, i);
      const band = layers[Math.min(bands - 1, k)];
      const shade = 0.78 + (k / bands) * 0.25 + (hash2(i, k, o.seed) - 0.5) * 0.08;
      const isTop = k === bands;
      ring.push(push(x, y + (isTop ? (vnoise(x * 1.5, z * 1.5, o.seed) - 0.5) * 0.08 : 0), z, isTop ? C(o.grass[1]) : band, isTop ? 1 : shade));
    }
    rings.push(ring);
  }
  for (let k = 0; k < bands; k++)
    for (let i = 0; i < N; i++) {
      const a = rings[k][i];
      const b = rings[k][i + 1];
      const c = rings[k + 1][i];
      const d = rings[k + 1][i + 1];
      idx.push(a, c, b, b, c, d);
    }
  // cima: abanico desde el centro con césped claro en el medio
  const topY = o.height;
  const centre = push(o.cx, topY + 0.04, o.cz, C(o.grass[0]));
  const top = rings[bands];
  for (let i = 0; i < N; i++) idx.push(centre, top[i + 1], top[i]);
  // suelo oculto (cierra la malla por abajo)
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  g.dispose();
  flat.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(flat, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  /** Z de la pared más adelantada cerca de x (para apoyar la cascada y la laguna justo delante). */
  const frontZ = (x: number) => {
    let best = -Infinity;
    for (let k = 0; k <= bands; k++)
      for (let i = 0; i < N; i++) {
        const [px, pz] = outline(k, i);
        if (Math.abs(px - x) < 0.3 && pz > best) best = pz;
      }
    return best;
  };
  return { mesh, frontZ, dispose: () => (flat.dispose(), mat.dispose()) };
}
