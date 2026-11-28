import * as THREE from "three";
import { PALETTE, type FuzzyVariant, type Outfit } from "@/components/game/fuzzy";
import { crease, flat, mix, paint } from "./geo";

export type Mood = "idle" | "happy" | "bump";

export type Robot = {
  /** Se coloca y se gira (posición del tablero, hacia dónde mira). */
  root: THREE.Group;
  /** Para saltar, aplastarse e inclinarse sin tocar la posición del tablero. */
  inner: THREE.Group;
  setMood: (m: Mood) => void;
  /** Brazos arriba (0 = abajo, 1 = arriba) y parpadeo. */
  pose: (arms: number, blink: boolean) => void;
  /** Cada brazo por separado (para saludar con uno solo). */
  armsPose: (left: number, right: number) => void;
  dispose: () => void;
};

/** Caja con esquinas redondeadas mirando a +Z, centrada en el origen. */
export function roundBox(w: number, h: number, d: number, r: number, bevel: number) {
  const hw = w / 2 - bevel;
  const hh = h / 2 - bevel;
  const rr = Math.min(r, hw, hh);
  const s = new THREE.Shape();
  s.moveTo(-hw + rr, -hh);
  s.lineTo(hw - rr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  s.lineTo(hw, hh - rr);
  s.quadraticCurveTo(hw, hh, hw - rr, hh);
  s.lineTo(-hw + rr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  s.lineTo(-hw, -hh + rr);
  s.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - bevel * 2), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(d - bevel * 2) / 2);
  return crease(g);
}

const std = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05, ...extra });
const glowMat = (color: string) => new THREE.MeshBasicMaterial({ color });

export function hatOf(id: string, mats: THREE.Material[], geos: THREE.BufferGeometry[]): THREE.Group | null {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, rz = 0) => {
    geos.push(geo);
    mats.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const sph = (r: number, c: string, x: number, y: number, z: number) => add(new THREE.IcosahedronGeometry(r, 1), std(c, { roughness: 0.6 }), x, y, z);
  switch (id) {
    case "hat-cap":
      add(new THREE.SphereGeometry(0.31, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), std("#ef4444"), 0, 0.0, 0.0).scale.set(1, 0.85, 0.95);
      add(new THREE.BoxGeometry(0.34, 0.03, 0.22), std("#b91c1c"), 0, 0.01, 0.32);
      sph(0.035, "#fecaca", 0, 0.27, 0);
      break;
    case "hat-chef":
      add(new THREE.CylinderGeometry(0.25, 0.27, 0.14, 14), std("#ffffff"), 0, 0.07, 0);
      sph(0.17, "#ffffff", -0.14, 0.26, 0);
      sph(0.19, "#ffffff", 0.0, 0.31, 0);
      sph(0.17, "#ffffff", 0.14, 0.26, 0);
      break;
    case "hat-cowboy":
      add(new THREE.CylinderGeometry(0.46, 0.46, 0.03, 18), std("#a16207"), 0, 0.01, 0);
      add(new THREE.CylinderGeometry(0.2, 0.25, 0.2, 14), std("#ca8a04"), 0, 0.12, 0);
      add(new THREE.CylinderGeometry(0.255, 0.255, 0.05, 14), std("#7c2d12"), 0, 0.06, 0);
      break;
    case "hat-top":
      add(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 16), std("#0f172a"), 0, 0.01, 0);
      add(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 14), std("#111827"), 0, 0.22, 0);
      add(new THREE.CylinderGeometry(0.225, 0.225, 0.07, 14), std("#ef4444"), 0, 0.1, 0);
      break;
    case "hat-wizard":
      add(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 18), std("#5b21b6"), 0, 0.01, 0);
      add(new THREE.ConeGeometry(0.26, 0.7, 12), std("#7c3aed"), 0, 0.37, 0);
      add(new THREE.IcosahedronGeometry(0.06, 0), glowMat("#fde047"), 0.12, 0.3, 0.2);
      break;
    case "hat-crown": {
      add(new THREE.CylinderGeometry(0.26, 0.28, 0.12, 12), std("#fbbf24", { metalness: 0.5, roughness: 0.3 }), 0, 0.06, 0);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add(new THREE.ConeGeometry(0.06, 0.18, 5), std("#fbbf24", { metalness: 0.5, roughness: 0.3 }), Math.cos(a) * 0.23, 0.2, Math.sin(a) * 0.23);
      }
      sph(0.035, "#ef4444", 0, 0.08, 0.28);
      break;
    }
    case "hat-astro":
      add(new THREE.SphereGeometry(0.48, 18, 12), new THREE.MeshStandardMaterial({ color: "#bfe6ff", transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.2 }), 0, -0.12, 0);
      add(new THREE.TorusGeometry(0.44, 0.04, 8, 20), std("#e5e7eb"), 0, -0.3, 0, Math.PI / 2);
      break;
    case "hat-antenna":
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 5), std("#94a3b8"), -0.12, 0.15, 0, 0, 0.35);
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 5), std("#94a3b8"), 0.12, 0.15, 0, 0, -0.35);
      add(new THREE.IcosahedronGeometry(0.045, 1), glowMat("#ef4444"), -0.19, 0.3, 0);
      add(new THREE.IcosahedronGeometry(0.045, 1), glowMat("#22d3ee"), 0.19, 0.3, 0);
      break;
    case "hat-flower":
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        sph(0.07, "#f472b6", Math.cos(a) * 0.1, 0.1, Math.sin(a) * 0.1);
      }
      sph(0.06, "#fde047", 0, 0.1, 0);
      break;
    case "hat-pirate":
      add(new THREE.ConeGeometry(0.4, 0.22, 3), std("#111827"), 0, 0.1, 0, 0, 0).rotation.y = Math.PI / 2;
      sph(0.04, "#f8fafc", 0, 0.1, 0.26);
      break;
    default:
      return null;
  }
  return g;
}

export function glassesOf(id: string, mats: THREE.Material[], geos: THREE.BufferGeometry[]): THREE.Group | null {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0, rz = 0) => {
    geos.push(geo);
    mats.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    g.add(m);
    return m;
  };
  const star = () => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.075 : 0.034;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
  };
  const heart = () => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.07);
    s.bezierCurveTo(-0.12, 0.0, -0.08, 0.09, 0, 0.04);
    s.bezierCurveTo(0.08, 0.09, 0.12, 0.0, 0, -0.07);
    return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
  };
  switch (id) {
    case "gl-round":
      add(new THREE.TorusGeometry(0.08, 0.012, 6, 16), std("#1f2937"), -0.13, 0.0);
      add(new THREE.TorusGeometry(0.08, 0.012, 6, 16), std("#1f2937"), 0.13, 0.0);
      break;
    case "gl-sun":
      add(roundBox(0.17, 0.11, 0.02, 0.04, 0.005), std("#0f172a", { roughness: 0.2 }), -0.13, 0.0);
      add(roundBox(0.17, 0.11, 0.02, 0.04, 0.005), std("#0f172a", { roughness: 0.2 }), 0.13, 0.0);
      add(new THREE.BoxGeometry(0.06, 0.015, 0.02), std("#0f172a"), 0, 0.03);
      break;
    case "gl-heart":
      add(heart(), std("#ec4899"), -0.13, 0.0);
      add(heart(), std("#ec4899"), 0.13, 0.0);
      break;
    case "gl-nerd":
      add(roundBox(0.46, 0.15, 0.02, 0.05, 0.005), std("#0b1440", { transparent: true, opacity: 0.8 }), 0, 0.0);
      break;
    case "gl-monocle":
      add(new THREE.TorusGeometry(0.09, 0.013, 6, 18), std("#d97706", { metalness: 0.6 }), 0.13, 0.0);
      break;
    case "gl-star":
      add(star(), std("#fbbf24", { emissive: "#f59e0b", emissiveIntensity: 0.3 }), -0.13, 0.0);
      add(star(), std("#fbbf24", { emissive: "#f59e0b", emissiveIntensity: 0.3 }), 0.13, 0.0);
      break;
    default:
      return null;
  }
  return g;
}

export function neckOf(id: string, mats: THREE.Material[], geos: THREE.BufferGeometry[]): { front: THREE.Group; back: THREE.Group } {
  const front = new THREE.Group();
  const back = new THREE.Group();
  const add = (to: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    geos.push(geo);
    mats.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    to.add(m);
    return m;
  };
  switch (id) {
    case "neck-bow":
      add(front, new THREE.ConeGeometry(0.08, 0.14, 4), std("#ef4444"), -0.1, 0.0, 0.28, 0, 0, Math.PI / 2);
      add(front, new THREE.ConeGeometry(0.08, 0.14, 4), std("#ef4444"), 0.1, 0.0, 0.28, 0, 0, -Math.PI / 2);
      add(front, new THREE.IcosahedronGeometry(0.045, 1), std("#b91c1c"), 0, 0.0, 0.29);
      break;
    case "neck-scarf":
      add(front, new THREE.TorusGeometry(0.31, 0.05, 8, 20), std("#ef4444", { roughness: 0.8 }), 0, 0.0, 0, Math.PI / 2);
      add(front, roundBox(0.1, 0.22, 0.05, 0.03, 0.01), std("#dc2626", { roughness: 0.8 }), 0.14, -0.1, 0.27);
      break;
    case "neck-medal":
      add(front, new THREE.CylinderGeometry(0.07, 0.07, 0.025, 14), std("#fbbf24", { metalness: 0.6, roughness: 0.3 }), 0, -0.05, 0.28, Math.PI / 2);
      add(front, new THREE.BoxGeometry(0.05, 0.16, 0.012), std("#3b82f6"), 0, 0.07, 0.275);
      break;
    case "neck-cape":
      add(back, roundBox(0.62, 0.62, 0.03, 0.12, 0.01), std("#dc2626", { roughness: 0.8 }), 0, 0.05, -0.29);
      break;
    case "neck-wings":
      add(back, new THREE.ConeGeometry(0.16, 0.5, 4), std("#ffffff", { roughness: 0.6 }), -0.28, 0.2, -0.24, 0, 0, 0.9);
      add(back, new THREE.ConeGeometry(0.16, 0.5, 4), std("#ffffff", { roughness: 0.6 }), 0.28, 0.2, -0.24, 0, 0, -0.9);
      break;
    default:
  }
  return { front, back };
}

/** Bit en 3D: cuerpo biselado con brillo plástico, pantalla de cara con ojos luminosos y el símbolo </>. */
export function createRobot(variant: FuzzyVariant, outfit?: Outfit): Robot {
  const pal = PALETTE[variant];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.add(inner);

  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    geos.push(geo);
    if (!mats.includes(mat)) mats.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    return m;
  };

  // cuerpo
  const bodyGeo = roundBox(0.66, 0.62, 0.54, 0.2, 0.07);
  if (variant === "rainbow") {
    const p = bodyGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      c.setHSL(((p.getX(i) + p.getY(i) + 0.9) / 1.8) % 1, 0.85, 0.62);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    bodyGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  } else paint(bodyGeo, pal.dark, mix(pal.base, pal.light, 0.3), { ao: 0.2, facet: 0, topLight: 0.06 });
  const body = mesh(bodyGeo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.25 }), 0, 0.46, 0);
  body.receiveShadow = true;
  inner.add(body);

  // pantalla de cara
  const faceZ = 0.285;
  inner.add(mesh(roundBox(0.5, 0.4, 0.05, 0.12, 0.012), new THREE.MeshStandardMaterial({ color: "#08123a", roughness: 0.15, metalness: 0.3 }), 0, 0.44, faceZ));
  const glow = glowMat(pal.light);
  mats.push(glow);
  const eyes = new THREE.Group();
  const eyeG = new THREE.BoxGeometry(0.1, 0.16, 0.02);
  geos.push(eyeG);
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(eyeG, glow);
    e.position.set(sx * 0.12, 0.0, 0);
    eyes.add(e);
  }
  eyes.position.set(0, 0.5, faceZ + 0.03);
  inner.add(eyes);
  const eyesX = new THREE.Group();
  const barG = new THREE.BoxGeometry(0.12, 0.028, 0.02);
  geos.push(barG);
  for (const sx of [-1, 1])
    for (const r of [0.8, -0.8]) {
      const b = new THREE.Mesh(barG, glow);
      b.position.set(sx * 0.12, 0, 0);
      b.rotation.z = r;
      eyesX.add(b);
    }
  eyesX.position.copy(eyes.position);
  eyesX.visible = false;
  inner.add(eyesX);
  const mouth = new THREE.Group();
  const mouthG = new THREE.BoxGeometry(0.07, 0.04, 0.02);
  geos.push(mouthG);
  const mouthParts: [number, number][] = [[-0.11, 0.025], [0, 0.0], [0.11, 0.025]];
  for (const [x, y] of mouthParts) {
    const mm = new THREE.Mesh(mouthG, glow);
    mm.position.set(x, y, 0);
    mouth.add(mm);
  }
  mouth.position.set(0, 0.34, faceZ + 0.03);
  inner.add(mouth);

  // símbolo </> en la frente y en la espalda
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 48;
  const cx = cv.getContext("2d")!;
  cx.fillStyle = "#fff";
  cx.font = "800 34px monospace";
  cx.textAlign = "center";
  cx.textBaseline = "middle";
  cx.fillText("</>", 64, 26);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  textures.push(tex);
  const tagMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92 });
  mats.push(tagMat);
  const tagG = new THREE.PlaneGeometry(0.24, 0.09);
  geos.push(tagG);
  const tag = new THREE.Mesh(tagG, tagMat);
  tag.position.set(0, 0.655, faceZ - 0.005);
  tag.rotation.x = -0.15;
  inner.add(tag);
  const tagBack = new THREE.Mesh(tagG, tagMat);
  tagBack.position.set(0, 0.5, -0.285);
  tagBack.rotation.y = Math.PI;
  inner.add(tagBack);

  // piernas y brazos
  const legMat = new THREE.MeshStandardMaterial({ color: pal.dark, roughness: 0.55 });
  mats.push(legMat);
  const legG = roundBox(0.17, 0.15, 0.2, 0.05, 0.02);
  geos.push(legG);
  for (const sx of [-1, 1]) {
    const leg = mesh(legG, legMat, sx * 0.16, 0.075, 0.02);
    inner.add(leg);
  }
  const armG = new THREE.CapsuleGeometry(0.05, 0.12, 4, 8);
  geos.push(armG);
  const arms: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    const arm = mesh(armG, legMat, sx * 0.37, 0.4, 0.0);
    arm.rotation.z = sx * 0.2;
    arms.push(arm);
    inner.add(arm);
  }

  // trajes
  if (outfit?.hat) {
    const h = hatOf(outfit.hat, mats, geos);
    if (h) {
      h.position.set(0, 0.74, 0);
      inner.add(h);
    }
  }
  if (outfit?.glasses) {
    const gl = glassesOf(outfit.glasses, mats, geos);
    if (gl) {
      gl.position.set(0, 0.5, faceZ + 0.06);
      inner.add(gl);
    }
  }
  if (outfit?.neck) {
    const n = neckOf(outfit.neck, mats, geos);
    n.front.position.set(0, 0.22, 0);
    n.back.position.set(0, 0.4, 0);
    inner.add(n.front, n.back);
  }

  let moodNow: Mood = "idle";
  function setMood(m: Mood) {
    moodNow = m;
    eyes.visible = m !== "bump";
    eyesX.visible = m === "bump";
    eyes.scale.y = m === "happy" ? 0.7 : 1;
    mouth.scale.set(m === "happy" ? 1.35 : 1, 1, 1);
    mouth.position.y = m === "happy" ? 0.33 : 0.34;
  }
  function armsPose(left: number, right: number) {
    [left, right].forEach((up, i) => {
      const sx = i === 0 ? -1 : 1;
      arms[i].rotation.z = sx * (0.2 + up * 2.4);
      arms[i].position.y = 0.4 + up * 0.14;
    });
  }
  function pose(armsUp: number, blink: boolean) {
    armsPose(armsUp, armsUp);
    if (moodNow !== "bump") eyes.scale.y = blink ? 0.12 : moodNow === "happy" ? 0.7 : 1;
  }
  function dispose() {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  }
  void flat;
  return { root, inner, setMood, pose, armsPose, dispose };
}
