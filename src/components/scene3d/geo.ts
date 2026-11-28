import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Aleatorio determinista (el mundo de cada reto es siempre el mismo). */
export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash2 = (x: number, y: number, s: number) => Math.abs(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453) % 1;

const tmp = new THREE.Color();
export const col = (c: string | THREE.Color) => new THREE.Color(c as THREE.ColorRepresentation);
export const mix = (a: string, b: string, t: number) => "#" + tmp.set(a).lerp(new THREE.Color(b), t).getHexString();

/** Prepara una geometría: sin índices ni UV (así todas se pueden fusionar en una sola malla). */
export function prep(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  out.deleteAttribute("uv");
  out.computeVertexNormals();
  return out;
}

/** Sin índices ni UV y con normales suaves en las curvas pero aristas marcadas en los cantos (bisel de «juguete»). */
export function crease(g: THREE.BufferGeometry, angle = Math.PI / 4): THREE.BufferGeometry {
  g.deleteAttribute("uv");
  const out = toCreasedNormals(g, angle);
  g.dispose();
  return out;
}

/** Desplaza los vértices de forma determinista (los vértices compartidos se mueven igual: sin grietas). */
export function jitter(g: THREE.BufferGeometry, amount: number, seed = 1): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = Math.round(p.getX(i) * 1000);
    const y = Math.round(p.getY(i) * 1000);
    const z = Math.round(p.getZ(i) * 1000);
    p.setXYZ(
      i,
      p.getX(i) + (hash2(x, y, seed) - 0.5) * amount,
      p.getY(i) + (hash2(y, z, seed + 3) - 0.5) * amount,
      p.getZ(i) + (hash2(z, x, seed + 7) - 0.5) * amount,
    );
  }
  return g;
}

type PaintOpts = { ao?: number; facet?: number; seed?: number; topLight?: number };

/**
 * Pinta la geometría con un degradado vertical (abajo → arriba), oscurece la base (oclusión ambiental falsa
 * horneada), da un brillo suave a cada cara y aclara las caras que miran al cielo.
 */
export function paint(g: THREE.BufferGeometry, bottom: string, top: string, o: PaintOpts = {}): THREE.BufferGeometry {
  const { ao = 0.18, facet = 0.06, seed = 1, topLight = 0.06 } = o;
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const h = Math.max(1e-4, bb.max.y - bb.min.y);
  const p = g.attributes.position as THREE.BufferAttribute;
  const n = g.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(p.count * 3);
  const cb = col(bottom);
  const ct = col(top);
  const c = new THREE.Color();
  const r = rng(seed * 977 + 13);
  let face = 1;
  for (let i = 0; i < p.count; i++) {
    if (i % 3 === 0) face = 1 + (r() - 0.5) * 2 * facet;
    const t = (p.getY(i) - bb.min.y) / h;
    c.copy(cb).lerp(ct, t);
    const occl = 1 - ao * (1 - t) * (1 - t);
    const up = Math.max(0, n.getY(i));
    const k = occl * face * (1 + topLight * up);
    colors[i * 3] = c.r * k;
    colors[i * 3 + 1] = c.g * k;
    colors[i * 3 + 2] = c.b * k;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

/** Color plano con luz por cara. */
export function flat(g: THREE.BufferGeometry, color: string, o: PaintOpts = {}) {
  return paint(g, color, color, { ao: 0, ...o });
}

/** Marca cuánto se mece una pieza con el viento. El valor por vértice se calcula al fusionar, según su altura final. */
export function sway(g: THREE.BufferGeometry, k: number): THREE.BufferGeometry {
  g.userData.swayK = k;
  return g;
}
export function still(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.userData.swayK = 0;
  return g;
}

export type Place = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number; sx?: number; sy?: number; sz?: number };
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
export function put(g: THREE.BufferGeometry, p: Place): THREE.BufferGeometry {
  e.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0);
  q.setFromEuler(e);
  const s = p.s ?? 1;
  m4.compose(new THREE.Vector3(p.x ?? 0, p.y ?? 0, p.z ?? 0), q, new THREE.Vector3((p.sx ?? 1) * s, (p.sy ?? 1) * s, (p.sz ?? 1) * s));
  g.applyMatrix4(m4);
  return g;
}

/** Une varias geometrías (todas con position, normal y color) en una sola. El viento se calcula con la altura final. */
export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (list.length === 0) return null;
  for (const g of list) {
    if (!g.attributes.color) flat(g, "#ffffff");
    const k = (g.userData.swayK as number | undefined) ?? 0;
    const p = g.attributes.position as THREE.BufferAttribute;
    const a = new Float32Array(p.count);
    if (k > 0) for (let i = 0; i < p.count; i++) a[i] = Math.max(0, p.getY(i)) * k;
    g.setAttribute("aSway", new THREE.BufferAttribute(a, 1));
  }
  const out = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return out;
}

/** Esfera irregular de pocos polígonos: base de copas, arbustos y piedras. */
export function blob(r: number, jit: number, seed: number, bottom: string, top: string, detail = 1): THREE.BufferGeometry {
  const g = jitter(new THREE.IcosahedronGeometry(r, detail), r * jit, seed);
  return paint(prep(g), bottom, top, { seed, ao: 0.28, facet: 0.05 });
}

/** Losa con bordes redondeados y bisel (para terreno, camino y robot). Su cara de arriba está en y = depth. */
export function slab(w: number, d: number, depth: number, radius: number, bevel: number): THREE.BufferGeometry {
  const hw = w / 2 - bevel;
  const hd = d / 2 - bevel;
  const r = Math.max(0.001, Math.min(radius, hw, hd));
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r);
  s.quadraticCurveTo(hw, hd, hw - r, hd);
  s.lineTo(-hw + r, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - r);
  s.lineTo(-hw, -hd + r);
  s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.001, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  // La extrusión crece en +Z: se acuesta para que crezca hacia arriba (+Y).
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  return crease(g);
}
