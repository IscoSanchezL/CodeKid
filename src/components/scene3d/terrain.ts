import * as THREE from "three";
import type { Biome } from "./biomes";
import { col, hash2, mix } from "./geo";

/** Ruido de valores suave (determinista) para colinas, manchas de color y vetas de roca. */
export function vnoise(x: number, z: number, s = 0): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, s);
  const b = hash2(xi + 1, zi, s);
  const c = hash2(xi, zi + 1, s);
  const d = hash2(xi + 1, zi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Distancia con signo a una casilla redondeada (negativa dentro). */
function boxSd(px: number, pz: number, r = 0.3) {
  const qx = Math.abs(px) - (0.5 - r);
  const qz = Math.abs(pz) - (0.5 - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

/** Textura de grano muy suave que da superficie a la hierba, la tierra y la roca. */
export function grainTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const c = cv.getContext("2d")!;
  const img = c.createImageData(256, 256);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      // ruido que se repite sin costuras: suma de ondas
      const n = 0.5 + 0.18 * Math.sin(x * 0.18 + Math.sin(y * 0.11) * 2) + 0.14 * Math.sin(y * 0.23 + Math.sin(x * 0.17) * 2) + (hash2(x, y, 3) - 0.5) * 0.18;
      const v = Math.round(255 * (0.82 + 0.18 * Math.min(1, Math.max(0, n))));
      const i = (y * 256 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  c.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export type Terrain = {
  group: THREE.Group;
  /** Altura del terreno en un punto (para apoyar árboles y rocas). */
  heightAt: (x: number, z: number) => number;
  /** Puntos del borde de la isla (para cascadas y puentes): posición y hacia dónde mira el acantilado. */
  edge: { x: number; z: number; nx: number; nz: number; y: number }[];
  dispose: () => void;
};

type Opts = { cells: { x: number; z: number }[]; path: { x: number; z: number }[]; biome: Biome; seed: number; lowPower: boolean };

/**
 * Isla orgánica continua: césped con colinas suaves lejos del camino, orilla redondeada, acantilado de tierra con estratos y una
 * panza de roca facetada que se afina hacia abajo. El camino queda plano para que el tablero se lea siempre bien.
 */
export function buildTerrain({ cells, path, biome, seed, lowPower }: Opts): Terrain {
  const R = lowPower ? 5 : 6;
  const pad = 1.4;
  const minX = Math.min(...cells.map((c) => c.x)) - 0.5 - pad;
  const maxX = Math.max(...cells.map((c) => c.x)) + 0.5 + pad;
  const minZ = Math.min(...cells.map((c) => c.z)) - 0.5 - pad;
  const maxZ = Math.max(...cells.map((c) => c.z)) + 0.5 + pad;
  const nx = Math.ceil((maxX - minX) * R) + 1;
  const nz = Math.ceil((maxZ - minZ) * R) + 1;
  const step = 1 / R;
  const idx = (i: number, j: number) => j * nx + i;
  const px = (i: number) => minX + i * step;
  const pz = (j: number) => minZ + j * step;

  // Campo de distancias a la isla y al camino
  let sd = new Float32Array(nx * nz).fill(9);
  const pd = new Float32Array(nx * nz).fill(9);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = px(i);
      const z = pz(j);
      let d = 9;
      for (const c of cells) {
        const dx = x - c.x;
        const dz = z - c.z;
        if (Math.abs(dx) > 2 || Math.abs(dz) > 2) continue;
        d = Math.min(d, boxSd(dx, dz));
      }
      sd[idx(i, j)] = d;
      let e = 9;
      for (const c of path) {
        const dx = x - c.x;
        const dz = z - c.z;
        if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
        e = Math.min(e, boxSd(dx, dz, 0.05));
      }
      pd[idx(i, j)] = e;
    }
  // suaviza el contorno (redondea las esquinas entrantes)
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float32Array(sd);
    for (let j = 1; j < nz - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        let s = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) s += sd[idx(i + di, j + dj)] * (di === 0 && dj === 0 ? 2 : 1);
        out[idx(i, j)] = s / 10;
      }
    sd = out;
  }

  const hillAt = (x: number, z: number, pdist: number) => {
    const n = vnoise(x * 0.65, z * 0.65, seed) * 0.62 + vnoise(x * 1.5 + 7, z * 1.5, seed + 1) * 0.3 + vnoise(x * 3.1, z * 3.1 + 3, seed + 2) * 0.08;
    return Math.max(0, n - 0.18) * 0.78 * smooth(0.75, 2.1, pdist);
  };
  const sdAt = (x: number, z: number) => {
    const fi = (x - minX) * R;
    const fj = (z - minZ) * R;
    const i = Math.min(nx - 2, Math.max(0, Math.floor(fi)));
    const j = Math.min(nz - 2, Math.max(0, Math.floor(fj)));
    const u = fi - i;
    const v = fj - j;
    const a = sd[idx(i, j)];
    const b = sd[idx(i + 1, j)];
    const c = sd[idx(i, j + 1)];
    const d = sd[idx(i + 1, j + 1)];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const pdAt = (x: number, z: number) => {
    const i = Math.min(nx - 1, Math.max(0, Math.round((x - minX) * R)));
    const j = Math.min(nz - 1, Math.max(0, Math.round((z - minZ) * R)));
    return pd[idx(i, j)];
  };
  const shoulder = (d: number) => 0.13 * smooth(-0.3, 0.02, d);
  const heightAt = (x: number, z: number) => hillAt(x, z, pdAt(x, z)) - shoulder(sdAt(x, z));

  // Vértices y triángulos de la tapa
  const TOL = 0.07;
  const vid = new Int32Array(nx * nz).fill(-1);
  const verts: number[] = [];
  const vx: number[] = [];
  const vz: number[] = [];
  const vsd: number[] = [];
  const use = (i: number, j: number) => {
    const k = idx(i, j);
    if (vid[k] >= 0) return vid[k];
    let x = px(i);
    let z = pz(j);
    let d = sd[k];
    if (d > 0) {
      const gx = (sd[idx(Math.min(nx - 1, i + 1), j)] - sd[idx(Math.max(0, i - 1), j)]) / (2 * step);
      const gz = (sd[idx(i, Math.min(nz - 1, j + 1))] - sd[idx(i, Math.max(0, j - 1))]) / (2 * step);
      const g = Math.hypot(gx, gz) || 1;
      x -= (gx / g) * d;
      z -= (gz / g) * d;
      d = 0;
    }
    const id = vx.length;
    vx.push(x);
    vz.push(z);
    vsd.push(d);
    vid[k] = id;
    return id;
  };
  const tris: number[] = [];
  for (let j = 0; j < nz - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = sd[idx(i, j)];
      const b = sd[idx(i + 1, j)];
      const c = sd[idx(i, j + 1)];
      const d = sd[idx(i + 1, j + 1)];
      const flip = (i + j) % 2 === 0;
      const t = flip
        ? [[a, c, b, i, j, i, j + 1, i + 1, j], [b, c, d, i + 1, j, i, j + 1, i + 1, j + 1]]
        : [[a, c, d, i, j, i, j + 1, i + 1, j + 1], [a, d, b, i, j, i + 1, j + 1, i + 1, j]];
      for (const q of t) {
        if (q[0] <= TOL && q[1] <= TOL && q[2] <= TOL) {
          const v0 = use(q[3], q[4]);
          const v1 = use(q[5], q[6]);
          const v2 = use(q[7], q[8]);
          // sentido antihorario visto desde arriba
          const cross = (vx[v1] - vx[v0]) * (vz[v2] - vz[v0]) - (vz[v1] - vz[v0]) * (vx[v2] - vx[v0]);
          // normal hacia arriba (+y) cuando el producto vale < 0
          if (cross < 0) tris.push(v0, v1, v2);
          else tris.push(v0, v2, v1);
        }
      }
    }
  void verts;
  const nv = vx.length;
  // Aristas del borde (usadas por un solo triángulo)
  const edgeUse = new Map<string, { a: number; b: number; c: number; n: number }>();
  for (let t = 0; t < tris.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = tris[t + e];
      const b = tris[t + ((e + 1) % 3)];
      const c = tris[t + ((e + 2) % 3)];
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      const f = edgeUse.get(k);
      if (f) f.n++;
      else edgeUse.set(k, { a, b, c, n: 1 });
    }
  }
  const boundary = [...edgeUse.values()].filter((e) => e.n === 1);

  // Suaviza el contorno de la isla (quita los escalones de la rejilla)
  {
    const nb = new Map<number, number[]>();
    for (const e of boundary) {
      (nb.get(e.a) ?? nb.set(e.a, []).get(e.a)!).push(e.b);
      (nb.get(e.b) ?? nb.set(e.b, []).get(e.b)!).push(e.a);
    }
    for (let pass = 0; pass < 6; pass++) {
      const nxs = new Map<number, [number, number]>();
      nb.forEach((list, v) => {
        let sx = 0;
        let sz = 0;
        for (const o of list) {
          sx += vx[o];
          sz += vz[o];
        }
        nxs.set(v, [(vx[v] * 1 + sx / list.length) / 2, (vz[v] * 1 + sz / list.length) / 2]);
      });
      nxs.forEach(([x, z], v) => {
        vx[v] = x;
        vz[v] = z;
      });
    }
  }
  const top = new Float32Array(nv * 3);
  for (let v = 0; v < nv; v++) {
    top[v * 3] = vx[v];
    top[v * 3 + 1] = heightAt(vx[v], vz[v]);
    top[v * 3 + 2] = vz[v];
  }

  const D0 = 0.5;
  const baseY = (v: number) => top[v * 3 + 1] - D0 - (vnoise(vx[v] * 2.1, vz[v] * 2.1, seed + 5) - 0.5) * 0.22;

  // ── Tapa (césped) ───────────────────────────────────────────────────────────────────────────
  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute("position", new THREE.BufferAttribute(top, 3));
  topGeo.setIndex(tris);
  topGeo.setAttribute("uv", new THREE.BufferAttribute(Float32Array.from({ length: nv * 2 }, (_, k) => (k % 2 === 0 ? vx[k >> 1] : vz[k >> 1]) * 0.42), 2));
  topGeo.computeVertexNormals();
  const tcol = new Float32Array(nv * 3);
  const nrm = topGeo.attributes.normal as THREE.BufferAttribute;
  const c1 = col(biome.top[1]);
  const c0 = col(biome.top[0]);
  const lip = col(mix(biome.top[0], "#ffffff", 0.28));
  const rockC = col(biome.rock[0]);
  const tmp = new THREE.Color();
  for (let v = 0; v < nv; v++) {
    const x = vx[v];
    const z = vz[v];
    const patch = vnoise(x * 1.2, z * 1.2, seed + 9) * 0.65 + vnoise(x * 3.3, z * 3.3, seed + 10) * 0.35;
    const h = top[v * 3 + 1];
    tmp.copy(c1).lerp(c0, Math.min(1, Math.max(0, patch * 0.95 + h * 0.8)));
    const edgeK = smooth(-0.22, 0, vsd[v]);
    tmp.lerp(lip, edgeK * 0.55);
    const slope = 1 - nrm.getY(v);
    tmp.lerp(rockC, smooth(0.12, 0.32, slope) * 0.8);
    tcol.set([tmp.r, tmp.g, tmp.b], v * 3);
  }
  topGeo.setAttribute("color", new THREE.BufferAttribute(tcol, 3));

  // ── Acantilado de tierra con estratos ───────────────────────────────────────────────────────
  const wp: number[] = [];
  const wc: number[] = [];
  const wuv: number[] = [];
  const earthA = col(biome.earth[0]);
  const earthB = col(biome.earth[1]);
  const grassC = col(biome.top[1]);
  const pushWallVertex = (x: number, y: number, z: number, y0: number) => {
    wp.push(x, y, z);
    const depth = y0 - y;
    const band = Math.floor(depth / 0.085);
    const alt = hash2(band, 3, seed) * 0.5;
    tmp.copy(earthA).lerp(earthB, Math.min(1, depth / D0 * 0.7 + alt * 0.5));
    if (depth < 0.07) tmp.lerp(grassC, 1 - depth / 0.07);
    tmp.multiplyScalar(0.92 + hash2(band, 9, seed + 1) * 0.12);
    wc.push(tmp.r, tmp.g, tmp.b);
    wuv.push(x * 0.42, y * 0.42);
  };
  for (const e of boundary) {
    const { a, b, c } = e;
    const ya = top[a * 3 + 1];
    const yb = top[b * 3 + 1];
    // el lado de adentro es hacia c; el acantilado mira hacia afuera
    const mx = (vx[a] + vx[b]) / 2;
    const mz = (vz[a] + vz[b]) / 2;
    const ex = vx[b] - vx[a];
    const ez = vz[b] - vz[a];
    let ox = ez;
    let oz = -ex;
    const inx = vx[c] - mx;
    const inz = vz[c] - mz;
    if (ox * inx + oz * inz > 0) {
      ox = -ox;
      oz = -oz;
    }
    const ba = baseY(a);
    const bb = baseY(b);
    // dos triángulos del cuadrilátero; se ordenan para que la cara mire hacia afuera
    const A = [vx[a], ya, vz[a]];
    const B = [vx[b], yb, vz[b]];
    const Ba = [vx[a], ba, vz[a]];
    const Bb = [vx[b], bb, vz[b]];
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const w = [Bb[0] - A[0], Bb[1] - A[1], Bb[2] - A[2]];
    const nxv = u[1] * w[2] - u[2] * w[1];
    const nzv = u[0] * w[1] - u[1] * w[0];
    const facesOut = nxv * ox + nzv * oz >= 0;
    const order = facesOut ? [A, B, Bb, A, Bb, Ba] : [A, Bb, B, A, Ba, Bb];
    for (const P of order) pushWallVertex(P[0], P[1], P[2], Math.max(ya, yb));
  }
  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute("position", new THREE.Float32BufferAttribute(wp, 3));
  wallGeo.setAttribute("color", new THREE.Float32BufferAttribute(wc, 3));
  wallGeo.setAttribute("uv", new THREE.Float32BufferAttribute(wuv, 2));
  wallGeo.computeVertexNormals();

  // ── Panza de roca facetada ────────────────────────────────────────────────────────────────────
  const bp: number[] = [];
  const bcol: number[] = [];
  const buv: number[] = [];
  const rockA = col(biome.rock[0]);
  const rockB = col(biome.rock[1]);
  const bottomY = (v: number) => {
    const din = -vsd[v];
    const taper = 2.5 * (1 - Math.exp(-din * 0.62)) * (0.72 + 0.55 * vnoise(vx[v] * 0.85, vz[v] * 0.85, seed + 6));
    const rough = (vnoise(vx[v] * 2.6, vz[v] * 2.6, seed + 7) - 0.5) * 0.38 * smooth(0, 0.6, din);
    return baseY(v) - taper + rough;
  };
  const bvY = new Float32Array(nv);
  for (let v = 0; v < nv; v++) bvY[v] = bottomY(v);
  const pushRock = (v: number) => {
    const x = vx[v];
    const y = bvY[v];
    const z = vz[v];
    bp.push(x, y, z);
    const depth = baseY(v) - y;
    const band = Math.floor((y + 8) / 0.16);
    const k = Math.min(1, depth / 2.4);
    tmp.copy(rockA).lerp(rockB, k * 0.9);
    tmp.multiplyScalar(0.9 + hash2(band, 5, seed + 3) * 0.2);
    if (vsd[v] > -0.05) tmp.lerp(earthB, 0.4);
    bcol.push(tmp.r, tmp.g, tmp.b);
    buv.push(x * 0.42, z * 0.42);
  };
  for (let t = 0; t < tris.length; t += 3) {
    // invertido: la cara mira hacia abajo
    pushRock(tris[t]);
    pushRock(tris[t + 2]);
    pushRock(tris[t + 1]);
  }
  const rockGeo = new THREE.BufferGeometry();
  rockGeo.setAttribute("position", new THREE.Float32BufferAttribute(bp, 3));
  rockGeo.setAttribute("color", new THREE.Float32BufferAttribute(bcol, 3));
  rockGeo.setAttribute("uv", new THREE.Float32BufferAttribute(buv, 2));
  rockGeo.computeVertexNormals();

  const grain = grainTexture();
  const topMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.95, metalness: 0 });
  const wallMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.92, metalness: 0, flatShading: true, side: THREE.DoubleSide });
  const group = new THREE.Group();
  for (const [g, m] of [
    [topGeo, topMat],
    [wallGeo, wallMat],
    [rockGeo, rockMat],
  ] as const) {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const edge = boundary.map((e) => {
    const mx = (vx[e.a] + vx[e.b]) / 2;
    const mz = (vz[e.a] + vz[e.b]) / 2;
    const ex = vx[e.b] - vx[e.a];
    const ez = vz[e.b] - vz[e.a];
    let ox = ez;
    let oz = -ex;
    if (ox * (vx[e.c] - mx) + oz * (vz[e.c] - mz) > 0) {
      ox = -ox;
      oz = -oz;
    }
    const l = Math.hypot(ox, oz) || 1;
    return { x: mx, z: mz, nx: ox / l, nz: oz / l, y: (top[e.a * 3 + 1] + top[e.b * 3 + 1]) / 2 };
  });

  return {
    group,
    heightAt,
    edge,
    dispose() {
      [topGeo, wallGeo, rockGeo, topMat, wallMat, rockMat, grain].forEach((o) => o.dispose());
    },
  };
}
