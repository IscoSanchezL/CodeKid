import * as THREE from "three";
import type { FxId, PetId } from "@/avatar/look";
import { starGeometry } from "@/components/scene3d/world";
import type { Kit } from "./kit";

/** Mascotas procedurales (dron, estrella, nube) y efectos de partículas discretos alrededor del personaje. */
export type PetRig = { group: THREE.Group; tick: (t: number) => void };

export function makeProceduralPet(id: PetId, kit: Kit): PetRig | null {
  const g = new THREE.Group();
  if (id === "drone") {
    const y = 0.34;
    const body = kit.mesh(new THREE.SphereGeometry(0.13, 22, 16), kit.std("#f4f7ff", { roughness: 0.25, clearcoat: 1 }), 0, y, 0);
    body.scale.set(1, 0.82, 1);
    g.add(body);
    g.add(kit.mesh(new THREE.TorusGeometry(0.13, 0.025, 8, 24), kit.std("#2b2f45", { metalness: 0.5 }), 0, y, 0).rotateX(Math.PI / 2));
    const eye = kit.mesh(new THREE.SphereGeometry(0.045, 12, 10), kit.glow("#46e0ff"), 0, y + 0.01, 0.12, false);
    g.add(eye);
    g.add(kit.mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), kit.std("#cbd5e1"), 0, y + 0.14, 0));
    g.add(kit.mesh(new THREE.SphereGeometry(0.02, 8, 6), kit.glow("#ff7a2f"), 0, y + 0.2, 0, false));
    const props: THREE.Object3D[] = [];
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      g.add(kit.mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.17, 5), kit.std("#2b2f45"), x * 0.11, y, z * 0.11).rotateZ(Math.PI / 2).rotateY(Math.atan2(z, x)));
      const p = kit.mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.006, 16), kit.glow("#9fd6ff", { transparent: true, opacity: 0.55 }), x * 0.2, y + 0.04, z * 0.2, false);
      g.add(p);
      props.push(p);
    }
    return { group: g, tick: (t) => props.forEach((p, i) => (p.rotation.y = t * 30 + i)) };
  }
  if (id === "star") {
    const y = 0.34;
    const s = kit.mesh(starGeometry(0.2, 0.09, 0.09), kit.std("#ffc524", { metalness: 0.3, roughness: 0.25, emissive: "#ff9a00", emissiveIntensity: 0.4 }), 0, y, 0);
    g.add(s);
    for (const sx of [-1, 1]) g.add(kit.mesh(new THREE.SphereGeometry(0.018, 8, 6), kit.std("#2b1a00"), sx * 0.055, y + 0.02, 0.07, false));
    const smile = kit.mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 12, Math.PI), kit.std("#2b1a00"), 0, y - 0.015, 0.07, false);
    smile.rotation.z = Math.PI;
    g.add(smile);
    for (const sx of [-1, 1]) g.add(kit.mesh(new THREE.SphereGeometry(0.016, 8, 6), kit.glow("#ff9bb8"), sx * 0.09, y - 0.01, 0.065, false));
    return { group: g, tick: (t) => ((s.rotation.y = Math.sin(t * 1.2) * 0.5), (s.rotation.z = Math.sin(t * 2) * 0.12)) };
  }
  if (id === "cloud") {
    const y = 0.3;
    const mat = kit.std("#ffffff", { roughness: 0.9, clearcoat: 0, emissive: "#cfe9ff", emissiveIntensity: 0.12 });
    for (const [x, yy, r] of [[0, 0, 0.12], [-0.1, -0.02, 0.09], [0.1, -0.02, 0.1], [0.04, 0.08, 0.085], [-0.05, 0.07, 0.07]] as const) g.add(kit.mesh(new THREE.SphereGeometry(r, 16, 12), mat, x, y + yy, 0));
    for (const sx of [-1, 1]) g.add(kit.mesh(new THREE.SphereGeometry(0.014, 8, 6), kit.std("#2b3550"), sx * 0.04, y + 0.01, 0.115, false));
    for (const sx of [-1, 1]) g.add(kit.mesh(new THREE.SphereGeometry(0.016, 8, 6), kit.glow("#ffb3c7"), sx * 0.075, y - 0.02, 0.105, false));
    return { group: g, tick: (t) => (g.rotation.z = Math.sin(t * 1.6) * 0.06) };
  }
  return null;
}

const glyph = (draw: (c: CanvasRenderingContext2D) => void) => {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const c = cv.getContext("2d")!;
  draw(c);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

const TEX: Record<FxId, () => THREE.Texture> = {
  sparkle: () =>
    glyph((c) => {
      c.translate(32, 32);
      c.fillStyle = "#fff";
      c.beginPath();
      for (let k = 0; k < 8; k++) {
        const r = k % 2 ? 6 : 28;
        const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.fill();
    }),
  hearts: () =>
    glyph((c) => {
      c.fillStyle = "#fff";
      c.beginPath();
      c.moveTo(32, 54);
      c.bezierCurveTo(-4, 26, 14, 6, 32, 22);
      c.bezierCurveTo(50, 6, 68, 26, 32, 54);
      c.fill();
    }),
  bubbles: () =>
    glyph((c) => {
      c.strokeStyle = "#fff";
      c.lineWidth = 4;
      c.beginPath();
      c.arc(32, 32, 24, 0, 7);
      c.stroke();
      c.fillStyle = "rgba(255,255,255,0.85)";
      c.beginPath();
      c.arc(24, 22, 5, 0, 7);
      c.fill();
    }),
  snow: () =>
    glyph((c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 30);
      g.addColorStop(0, "#fff");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }),
  notes: () =>
    glyph((c) => {
      c.fillStyle = "#fff";
      c.font = "bold 52px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("♪", 32, 34);
    }),
  flame: () =>
    glyph((c) => {
      const g = c.createRadialGradient(32, 40, 2, 32, 36, 28);
      g.addColorStop(0, "#fff");
      g.addColorStop(0.45, "rgba(255,255,255,0.6)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }),
  rainbow: () =>
    glyph((c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 30);
      g.addColorStop(0, "#fff");
      g.addColorStop(0.5, "rgba(255,255,255,0.5)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }),
};

const COLOR: Record<FxId, string> = { sparkle: "#ffe27a", hearts: "#ff6fa8", bubbles: "#bfefff", snow: "#ffffff", notes: "#ffd23f", flame: "#ff8a2a", rainbow: "#ffffff" };
const SIZE: Record<FxId, number> = { sparkle: 0.13, hearts: 0.16, bubbles: 0.14, snow: 0.1, notes: 0.18, flame: 0.2, rainbow: 0.11 };

/** Partículas ligeras (una sola llamada de dibujo) que rodean al personaje sin tapar la cara. */
export function makeFx(id: FxId, kit: Kit, count = 26) {
  const tex = kit.tex(TEX[id]());
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const seed = Array.from({ length: count }, (_, i) => ({ a: (i / count) * Math.PI * 2, r: 0.5 + ((i * 37) % 10) / 40, s: 0.5 + ((i * 13) % 10) / 14, ph: (i * 7) % 11 }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  kit.geos.push(geo);
  const mat = new THREE.PointsMaterial({ size: SIZE[id], map: tex, color: id === "rainbow" ? "#ffffff" : COLOR[id], vertexColors: id === "rainbow", transparent: true, depthWrite: false, blending: id === "snow" || id === "bubbles" ? THREE.NormalBlending : THREE.AdditiveBlending, opacity: 0.9 });
  kit.mats.push(mat);
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  const c = new THREE.Color();
  const update = (t: number) => {
    for (let i = 0; i < count; i++) {
      const p = seed[i];
      let x: number, y: number, z: number;
      const u = (t * 0.25 * p.s + p.ph * 0.37) % 1;
      if (id === "sparkle") {
        x = Math.cos(p.a + t * 0.5) * p.r;
        z = Math.sin(p.a + t * 0.5) * p.r * 0.8 - 0.05;
        y = 0.15 + ((i * 29) % 70) / 100 + Math.sin(t * 2 + p.ph) * 0.06;
      } else if (id === "hearts" || id === "notes" || id === "bubbles") {
        x = Math.cos(p.a) * p.r * 0.9 + Math.sin(t * 1.4 + p.ph) * 0.06;
        z = Math.sin(p.a) * p.r * 0.7 - 0.12;
        y = 0.1 + u * 1.15;
      } else if (id === "snow") {
        x = Math.cos(p.a) * (p.r + 0.2) + Math.sin(t + p.ph) * 0.05;
        z = Math.sin(p.a) * (p.r + 0.1) - 0.1;
        y = 1.35 - u * 1.3;
      } else if (id === "flame") {
        x = Math.cos(p.a) * p.r * 0.55;
        z = Math.sin(p.a) * p.r * 0.45 - 0.1;
        y = 0.05 + u * 0.6;
      } else {
        const a = p.a + t * 0.9;
        x = Math.cos(a) * 0.68;
        z = Math.sin(a) * 0.55 - 0.05;
        y = 0.52 + Math.sin(a * 2 + t) * 0.18;
        c.setHSL(((i / count + t * 0.15) % 1), 0.95, 0.6);
        col[i * 3] = c.r;
        col[i * 3 + 1] = c.g;
        col[i * 3 + 2] = c.b;
      }
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
    }
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    if (id === "rainbow") (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  };
  update(0);
  return { obj: pts, update };
}
