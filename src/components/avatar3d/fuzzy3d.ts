import * as THREE from "three";
import type { Look } from "@/avatar/look";
import { PALETTE } from "@/components/game/fuzzy";
import { loadModel } from "@/components/scene3d/assets3d";
import { crease, mix, paint } from "@/components/scene3d/geo";
import { glassesOf, hatOf, neckOf, roundBox } from "@/components/scene3d/robot";
import { extraGlasses, extraHat, extraNeck } from "./items3d";
import { Kit, newAnimated, type Ctx } from "./kit";
import { addExtraSuit, addGear, addPack, SUIT_COLORS } from "./outfits3d";
import { makeFx, makeProceduralPet, type PetRig } from "./pets3d";
import { starGeometry } from "@/components/scene3d/world";

/**
 * Fuzzy 3D (v2): el personaje de CodeKid con volumen, materiales de plástico brillante y cara de pantalla con expresiones.
 * Un «look» describe qué lleva puesto; los trajes completos cambian la silueta, no solo el color.
 */
export type Expression = "idle" | "happy" | "wink" | "wow" | "love" | "bump" | "sleepy";
export type { Look, SuitId, PackId, GearId, PetId } from "@/avatar/look";

export type Fuzzy3D = {
  root: THREE.Group;
  /** Compañero (si lleva) para colocarlo junto al personaje. */
  pet: THREE.Group | null;
  /** Para que las escenas lo muevan como al robot de siempre (salto, aplastamiento). */
  inner: THREE.Group;
  setMood: (m: "idle" | "happy" | "bump") => void;
  /** Brazos arriba (0–1) y parpadeo forzado desde fuera. */
  pose: (armsUp: number, blink: boolean) => void;
  armsPose: (left: number, right: number) => void;
  setExpression: (e: Expression) => void;
  /** Aura de conjunto completo. */
  setAura: (on: boolean) => void;
  update: (t: number, dt: number, calm: boolean) => void;
  dispose: () => void;
};

const SUITS = SUIT_COLORS;

/** Dibuja la cara de pantalla: ojos y boca luminosos según la expresión. */
function drawFace(c: CanvasRenderingContext2D, glow: string, e: Expression, blink: number, mask: boolean) {
  c.clearRect(0, 0, 256, 200);
  c.fillStyle = glow;
  c.strokeStyle = glow;
  c.shadowColor = glow;
  c.shadowBlur = 16;
  c.lineCap = "round";
  c.lineJoin = "round";
  const eye = (x: number, y: number, w: number, h: number) => {
    c.beginPath();
    c.roundRect(x - w / 2, y - h / 2, w, h, 14);
    c.fill();
    c.shadowBlur = 0;
    c.fillStyle = "rgba(255,255,255,0.85)";
    c.beginPath();
    c.roundRect(x - w / 2 + 8, y - h / 2 + 8, 14, 14, 5);
    c.fill();
    c.shadowBlur = 16;
    c.fillStyle = glow;
  };
  const hh = (v: number) => Math.max(5, v * (1 - blink * 0.88));
  const ey = 76;
  if (e === "bump") {
    c.lineWidth = 14;
    for (const x of [78, 178]) {
      c.beginPath();
      c.moveTo(x - 24, ey - 24);
      c.lineTo(x + 24, ey + 24);
      c.moveTo(x + 24, ey - 24);
      c.lineTo(x - 24, ey + 24);
      c.stroke();
    }
  } else if (e === "happy") {
    c.lineWidth = 14;
    for (const x of [78, 178]) {
      c.beginPath();
      c.arc(x, ey + 12, 26, Math.PI * 1.1, Math.PI * 1.9);
      c.stroke();
    }
  } else if (e === "love") {
    for (const x of [78, 178]) {
      c.save();
      c.translate(x, ey);
      c.beginPath();
      c.moveTo(0, 26);
      c.bezierCurveTo(-44, -4, -22, -40, 0, -14);
      c.bezierCurveTo(22, -40, 44, -4, 0, 26);
      c.fill();
      c.restore();
    }
  } else if (e === "sleepy") {
    c.lineWidth = 12;
    for (const x of [78, 178]) {
      c.beginPath();
      c.moveTo(x - 24, ey);
      c.lineTo(x + 24, ey);
      c.stroke();
    }
  } else if (e === "wink") {
    eye(78, ey, 34, hh(54));
    c.lineWidth = 14;
    c.beginPath();
    c.arc(178, ey + 12, 24, Math.PI * 1.1, Math.PI * 1.9);
    c.stroke();
  } else if (e === "wow") {
    c.beginPath();
    c.arc(78, ey, 24, 0, 7);
    c.arc(178, ey, 24, 0, 7);
    c.fill();
  } else {
    eye(78, ey, 34, hh(54));
    eye(178, ey, 34, hh(54));
  }
  if (!mask) {
    c.lineWidth = 11;
    if (e === "bump") {
      c.fillRect(104, 138, 48, 14);
    } else if (e === "wow") {
      c.beginPath();
      c.ellipse(128, 146, 16, 20, 0, 0, 7);
      c.fill();
    } else if (e === "sleepy") {
      c.beginPath();
      c.moveTo(108, 146);
      c.lineTo(148, 146);
      c.stroke();
    } else if (e === "happy" || e === "love" || e === "wink") {
      c.beginPath();
      c.moveTo(84, 132);
      c.quadraticCurveTo(128, 182, 172, 132);
      c.stroke();
    } else {
      c.beginPath();
      c.moveTo(100, 140);
      c.quadraticCurveTo(128, 160, 156, 140);
      c.stroke();
    }
  }
}

export async function createFuzzy3D(look: Look): Promise<Fuzzy3D> {
  const kit = new Kit();
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.add(inner);
  const suit = look.suit ? SUITS[look.suit] : null;
  const pal = PALETTE[look.variant];
  const body = suit ?? pal;
  const glowColor = suit ? suit.glow : pal.light;

  // ── Cuerpo ────────────────────────────────────────────────────────────────────────────────
  const bodyGeo = roundBox(0.76, 0.68, 0.62, 0.24, 0.1);
  if (!suit && look.variant === "rainbow") {
    const p = bodyGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      c.setHSL(((p.getX(i) + p.getY(i) + 0.9) / 1.8) % 1, 0.85, 0.62);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    bodyGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  } else if (!suit && look.variant === "galaxy") {
    const p = bodyGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const u = Math.min(1, Math.max(0, (p.getY(i) + 0.35) / 0.7));
      c.setHSL(0.72 + u * 0.14 + Math.sin(p.getX(i) * 9 + p.getY(i) * 7) * 0.02, 0.8, 0.28 + u * 0.3);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    bodyGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  } else paint(bodyGeo, body.dark, mix(body.base, body.light, 0.35), { ao: 0.22, facet: 0, topLight: 0.08 });
  const bodyMat = kit.std("#ffffff", { vertexColors: true, roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.18 });
  const torso = kit.mesh(bodyGeo, bodyMat, 0, 0.52, 0);
  torso.receiveShadow = true;
  inner.add(torso);

  // pantalla de cristal
  const faceZ = 0.315;
  const screenMat = kit.std("#070d2e", { roughness: 0.08, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05 });
  inner.add(kit.mesh(roundBox(0.56, 0.46, 0.05, 0.14, 0.014), screenMat, 0, 0.5, faceZ - 0.01, false));
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 200;
  const cx = cv.getContext("2d")!;
  const faceTex = new THREE.CanvasTexture(cv);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  kit.texs.push(faceTex);
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, toneMapped: false });
  kit.mats.push(faceMat);
  const face = kit.mesh(new THREE.PlaneGeometry(0.5, 0.39), faceMat, 0, 0.5, faceZ + 0.03, false);
  inner.add(face);
  const maskLower = look.suit === "ninja";
  let expr: Expression = "idle";
  let blinkV = 0;
  let faceDirty = true;
  const paintFace = () => {
    drawFace(cx, glowColor, expr, blinkV, maskLower);
    faceTex.needsUpdate = true;
  };

  // símbolo </> en la frente
  const tagCv = document.createElement("canvas");
  tagCv.width = 128;
  tagCv.height = 48;
  const tc = tagCv.getContext("2d")!;
  tc.fillStyle = suit ? suit.accent : "#fff";
  tc.font = "800 34px monospace";
  tc.textAlign = "center";
  tc.textBaseline = "middle";
  tc.fillText("</>", 64, 26);
  const tagTex = new THREE.CanvasTexture(tagCv);
  tagTex.colorSpace = SRGB();
  kit.texs.push(tagTex);
  const tagMat = new THREE.MeshBasicMaterial({ map: tagTex, transparent: true, opacity: 0.95 });
  kit.mats.push(tagMat);
  const tag = kit.mesh(new THREE.PlaneGeometry(0.26, 0.1), tagMat, 0, 0.77, faceZ - 0.04, false);
  tag.rotation.x = -0.2;
  if (look.suit !== "astro") inner.add(tag);

  // antena con bulbo luminoso
  const antenna = new THREE.Group();
  antenna.position.set(0.18, 0.84, 0);
  antenna.add(kit.mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.14, 8), kit.std(body.dark), 0, 0.07, 0));
  const bulbMat = kit.glow(suit ? suit.accent : pal.light);
  const bulb = kit.mesh(new THREE.SphereGeometry(0.036, 14, 10), bulbMat, 0, 0.16, 0, false);
  antenna.add(bulb);
  if (look.suit !== "astro" && look.suit !== "wizard") inner.add(antenna);

  // piernas con botas y brazos con manos
  const legMat = kit.std(body.dark);
  const bootMat = kit.std(look.suit ? SUITS[look.suit].boot : mix(body.dark, "#000000", 0.2));
  const legs: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.17, 0.17, 0.02);
    leg.add(kit.mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 12), legMat, 0, -0.04, 0));
    const boot = kit.mesh(roundBox(0.2, 0.11, 0.28, 0.05, 0.03), bootMat, 0, -0.1, 0.03);
    leg.add(boot);
    if (look.suit === "astro") leg.add(kit.mesh(roundBox(0.205, 0.035, 0.285, 0.015, 0.012), kit.std(SUITS.astro.accent), 0, -0.135, 0.03));
    inner.add(leg);
    legs.push(leg);
  }
  const arms: THREE.Group[] = [];
  const armSleeve = kit.std(suit ? body.base : body.dark);
  const handMat = kit.std(look.suit ? SUITS[look.suit].hand : body.light);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.42, 0.45, 0);
    arm.add(kit.mesh(new THREE.CapsuleGeometry(0.055, 0.15, 6, 12), armSleeve, 0, -0.1, 0));
    arm.add(kit.mesh(new THREE.SphereGeometry(0.075, 14, 10), handMat, 0, -0.22, 0));
    if (look.suit === "ninja") arm.add(kit.mesh(new THREE.TorusGeometry(0.062, 0.02, 8, 14), kit.std(SUITS.ninja.accent), 0, -0.07, 0).rotateX(Math.PI / 2));
    arm.rotation.z = sx * 0.22;
    inner.add(arm);
    arms.push(arm);
  }

  // ── Trajes completos ─────────────────────────────────────────────────────────────────────
  let helmet: THREE.Mesh | null = null;
  const anim = newAnimated();
  const flutter = anim.flutter;
  const ctx: Ctx = { kit, inner, faceZ, glow: glowColor, arms, anim };
  if (look.suit && look.suit !== "astro" && look.suit !== "ninja") addExtraSuit(look.suit, ctx);
  if (look.suit === "astro") {
    const A = SUITS.astro;
    // anillo de cuello y panel de mandos
    const collar = kit.mesh(new THREE.TorusGeometry(0.4, 0.045, 12, 40), kit.std(A.base, { metalness: 0.2 }), 0, 0.2, 0);
    collar.rotation.x = Math.PI / 2;
    collar.scale.set(1, 1, 0.82);
    inner.add(collar);
    const stripe = kit.mesh(new THREE.TorusGeometry(0.4, 0.014, 8, 40), kit.std(A.accent), 0, 0.235, 0);
    stripe.rotation.x = Math.PI / 2;
    stripe.scale.set(1, 1, 0.82);
    inner.add(stripe);
    const panel = new THREE.Group();
    panel.add(kit.mesh(roundBox(0.34, 0.17, 0.06, 0.04, 0.015), kit.std("#cfd7ee"), 0, 0, 0));
    panel.add(kit.mesh(new THREE.PlaneGeometry(0.14, 0.07), kit.glow("#4ff0ff"), -0.07, 0.025, 0.035, false));
    [A.accent, "#5cdb7a", "#ffd23f"].forEach((c, i) => panel.add(kit.mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10), kit.glow(c), 0.06 + (i - 1) * 0.045, 0.03 - (i === 1 ? 0.0 : 0), 0.035, false).rotateX(Math.PI / 2)));
    panel.add(kit.mesh(roundBox(0.24, 0.025, 0.02, 0.01, 0.006), kit.std("#6b7794"), 0, -0.05, 0.035, false));
    panel.position.set(0, 0.3, faceZ - 0.005);
    inner.add(panel);
    // parches de hombro
    for (const sx of [-1, 1]) {
      const patch = kit.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 20), kit.std(sx < 0 ? A.accent : "#3b82f6"), sx * 0.4, 0.66, 0.05);
      patch.rotation.z = Math.PI / 2;
      patch.rotation.y = 0;
      inner.add(patch);
    }
    // casco de cristal con luces laterales
    const hg = new THREE.SphereGeometry(0.64, 40, 28);
    helmet = kit.mesh(
      hg,
      new THREE.MeshPhysicalMaterial({ color: "#bfe9ff", transparent: true, opacity: 0.2, roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, side: THREE.DoubleSide, depthWrite: false }),
      0,
      0.54,
      0,
      false,
    );
    helmet.scale.set(0.9, 0.86, 0.9);
    kit.mats.push(helmet.material as THREE.Material);
    inner.add(helmet);
    for (const sx of [-1, 1]) {
      const lamp = kit.mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.06, 12), kit.glow("#fff3b0"), sx * 0.52, 0.62, 0.1, false);
      lamp.rotation.z = Math.PI / 2;
      inner.add(lamp);
      const mount = kit.mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), kit.std("#cfd7ee"), sx * 0.48, 0.62, 0.1);
      inner.add(mount);
    }
    const ant = new THREE.Group();
    ant.position.set(0.22, 0.97, 0);
    ant.add(kit.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), kit.std("#cfd7ee"), 0, 0.08, 0));
    ant.add(kit.mesh(new THREE.SphereGeometry(0.03, 12, 8), kit.glow(A.accent), 0, 0.17, 0, false));
    inner.add(ant);
    // mochila de oxígeno
    const pack = new THREE.Group();
    pack.add(kit.mesh(roundBox(0.46, 0.5, 0.22, 0.08, 0.04), kit.std("#dfe5f6"), 0, 0, 0));
    for (const sx of [-1, 1]) {
      pack.add(kit.mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.46, 18), kit.std("#8fd0ff", { metalness: 0.3 }), sx * 0.12, 0.02, -0.17));
      pack.add(kit.mesh(new THREE.CylinderGeometry(0.073, 0.073, 0.05, 18), kit.std(A.accent), sx * 0.12, 0.16, -0.17));
    }
    pack.add(kit.mesh(new THREE.TorusGeometry(0.15, 0.015, 8, 20, Math.PI), kit.std("#3a4258"), 0, 0.26, -0.1));
    pack.position.set(0, 0.5, -0.4);
    inner.add(pack);
  }

  if (look.suit === "ninja") {
    const N = SUITS.ninja;
    // banda de la frente (anillo que abraza la cabeza) con nudo y colas al viento
    const band = kit.mesh(new THREE.TorusGeometry(0.4, 0.05, 12, 44), kit.std(N.accent, { roughness: 0.5 }), 0, 0.76, 0);
    band.rotation.x = Math.PI / 2;
    band.scale.set(1.0, 0.82, 1);
    inner.add(band);
    const plate = kit.mesh(roundBox(0.2, 0.1, 0.03, 0.03, 0.01), kit.std("#cfd6e6", { metalness: 0.85, roughness: 0.25 }), 0, 0.76, faceZ + 0.01);
    inner.add(plate);
    inner.add(kit.mesh(new THREE.PlaneGeometry(0.07, 0.05), kit.glow(N.accent), 0, 0.76, faceZ + 0.03, false));
    for (const k of [0, 1]) {
      const tail = new THREE.Group();
      tail.position.set((k ? 1 : -1) * 0.05, 0.76, -0.33);
      tail.add(kit.mesh(new THREE.BoxGeometry(0.07, 0.34, 0.012), kit.std(N.accent, { roughness: 0.6 }), 0, -0.17, 0, true));
      inner.add(tail);
      flutter.push({ g: tail, ph: k * 1.4, amp: 0.35 });
    }
    // máscara que cubre la parte baja de la pantalla
    const mask = kit.mesh(roundBox(0.54, 0.17, 0.05, 0.05, 0.015), kit.std("#161826", { roughness: 0.75, clearcoat: 0.05 }), 0, 0.355, faceZ + 0.045, false);
    inner.add(mask);
    // cinturón con nudo
    const belt = kit.mesh(new THREE.TorusGeometry(0.4, 0.05, 12, 44), kit.std(N.accent, { roughness: 0.55 }), 0, 0.3, 0);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.0, 0.82, 1);
    inner.add(belt);
    const knot = kit.mesh(new THREE.SphereGeometry(0.06, 12, 8), kit.std(N.accent), 0.18, 0.3, faceZ);
    inner.add(knot);
    for (const k of [0, 1]) {
      const t = new THREE.Group();
      t.position.set(0.18 + k * 0.05, 0.28, faceZ + 0.02);
      t.add(kit.mesh(new THREE.BoxGeometry(0.05, 0.22, 0.012), kit.std(N.accent), 0, -0.1, 0));
      inner.add(t);
      flutter.push({ g: t, ph: 2 + k, amp: 0.15 });
    }
    // katana a la espalda y shuriken
    const sword = new THREE.Group();
    sword.add(kit.mesh(new THREE.BoxGeometry(0.035, 0.62, 0.02), kit.std("#dfe5f0", { metalness: 0.85, roughness: 0.2 }), 0, 0.04, 0));
    sword.add(kit.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.018, 16), kit.std("#d9a21a", { metalness: 0.8, roughness: 0.3 }), 0, -0.28, 0).rotateX(Math.PI / 2));
    sword.add(kit.mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 10), kit.std(N.accent), 0, -0.38, 0));
    sword.position.set(0.05, 0.5, -0.36);
    sword.rotation.z = -0.65;
    inner.add(sword);
    const sg = starGeometry(0.1, 0.035, 0.014);
    const shuriken = kit.mesh(sg, kit.std("#cfd6e6", { metalness: 0.9, roughness: 0.25 }), -0.3, 0.3, faceZ - 0.02);
    shuriken.rotation.z = 0.3;
    inner.add(shuriken);
  }

  if (look.pack && look.pack !== "explorer") addPack(look.pack, ctx);
  if (look.gear && look.gear !== "headphones") addGear(look.gear, ctx);

  // ── Mochila de explorador ────────────────────────────────────────────────────────────────
  if (look.pack === "explorer") {
    const leather = "#9a6232";
    const g = new THREE.Group();
    g.add(kit.mesh(roundBox(0.46, 0.5, 0.24, 0.1, 0.05), kit.std(leather, { roughness: 0.65, clearcoat: 0.15 }), 0, 0, 0));
    g.add(kit.mesh(roundBox(0.48, 0.2, 0.26, 0.08, 0.04), kit.std("#7a4a22", { roughness: 0.7, clearcoat: 0.1 }), 0, 0.17, 0));
    g.add(kit.mesh(roundBox(0.1, 0.08, 0.03, 0.02, 0.01), kit.std("#e0b13a", { metalness: 0.9, roughness: 0.25 }), 0, 0.1, 0.14));
    const roll = kit.mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.5, 16), kit.std("#3f8f5a", { roughness: 0.8, clearcoat: 0.05 }), 0, 0.33, 0);
    roll.rotation.z = Math.PI / 2;
    g.add(roll);
    const can = kit.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 14), kit.std("#6aa8ff", { metalness: 0.5, roughness: 0.3 }), 0.27, -0.1, 0);
    g.add(can);
    g.add(kit.mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 10), kit.std("#b7c1d6"), 0.27, -0.01, 0));
    for (const sx of [-1, 1]) g.add(kit.mesh(roundBox(0.1, 0.16, 0.05, 0.03, 0.012), kit.std("#85521f", { roughness: 0.7 }), sx * 0.12, -0.15, 0.13));
    g.position.set(0, 0.5, -0.4);
    inner.add(g);
    // correas por delante
    for (const sx of [-1, 1]) inner.add(kit.mesh(new THREE.BoxGeometry(0.045, 0.3, 0.03), kit.std("#6e4119", { roughness: 0.7 }), sx * 0.35, 0.5, 0.29));
  }

  // ── Auriculares ──────────────────────────────────────────────────────────────────────────
  if (look.gear === "headphones") {
    const band = kit.mesh(new THREE.TorusGeometry(0.43, 0.035, 10, 36, Math.PI), kit.std("#2b2f45", { metalness: 0.4 }), 0, 0.5, 0);
    band.scale.set(1, 1.03, 0.9);
    inner.add(band);
    for (const sx of [-1, 1]) {
      const cup = kit.mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.1, 22), kit.std("#2b2f45", { metalness: 0.3 }), sx * 0.44, 0.5, 0);
      cup.rotation.z = Math.PI / 2;
      inner.add(cup);
      const ring = kit.mesh(new THREE.TorusGeometry(0.085, 0.014, 8, 24), kit.glow(glowColor), sx * 0.495, 0.5, 0, false);
      ring.rotation.y = Math.PI / 2;
      inner.add(ring);
      const pad = kit.mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.025, 22), kit.std(look.suit === "astro" ? SUITS.astro.accent : "#ff5c8a"), sx * 0.395, 0.5, 0);
      pad.rotation.z = Math.PI / 2;
      inner.add(pad);
    }
  }

  // ── Artículos de la tienda actual (sombrero, gafas, accesorio): mismo aspecto que el Fuzzy de siempre, a la escala del nuevo ─
  const legacyHatOk = look.suit !== "astro" && look.suit !== "wizard";
  if (look.hat && legacyHatOk) {
    const h = hatOf(look.hat, kit.mats, kit.geos) ?? extraHat(look.hat, ctx);
    if (h) {
      h.position.set(0, 0.84, 0);
      h.scale.setScalar(1.12);
      inner.add(h);
    }
  }
  if (look.glasses && look.suit !== "ninja") {
    const old = glassesOf(look.glasses, kit.mats, kit.geos);
    const gl = old ?? extraGlasses(look.glasses, ctx);
    if (gl) {
      gl.position.set(0, old ? 0.52 : 0.52, faceZ + (old ? 0.075 : 0.06));
      gl.scale.setScalar(old ? 1.12 : 1);
      inner.add(gl);
    }
  }
  if (look.neck) {
    const oldN = neckOf(look.neck, kit.mats, kit.geos);
    const isOld = oldN.front.children.length + oldN.back.children.length > 0;
    const n = isOld ? oldN : (extraNeck(look.neck, ctx) ?? oldN);
    if (isOld) {
      n.front.position.set(0, 0.25, 0);
      n.back.position.set(0, 0.44, -0.04);
      n.front.scale.setScalar(1.1);
      n.back.scale.setScalar(1.1);
    }
    inner.add(n.front, n.back);
  }

  // ── Aura de conjunto ─────────────────────────────────────────────────────────────────────
  const auraG = new THREE.Group();
  const auraTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d")!;
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(0.45, "rgba(255,255,255,0.3)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    kit.texs.push(t);
    return t;
  })();
  const auraColor = look.suit === "ninja" ? "#ff4d6d" : look.suit === "astro" ? "#7be8ff" : glowColor;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: auraTex, color: auraColor, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  kit.mats.push(halo.material);
  halo.scale.set(2.4, 2.4, 1);
  halo.position.set(0, 0.52, -0.1);
  auraG.add(halo);
  const orbit: THREE.Mesh[] = [];
  const orbG = new THREE.SphereGeometry(0.03, 8, 6);
  kit.geos.push(orbG);
  const orbM = new THREE.MeshBasicMaterial({ color: auraColor });
  kit.mats.push(orbM);
  for (let i = 0; i < 8; i++) {
    const o = new THREE.Mesh(orbG, orbM);
    orbit.push(o);
    auraG.add(o);
  }
  auraG.visible = false;
  inner.add(auraG);

  // ── Efecto cosmético (partículas discretas)
  let fxUpdate: ((t: number) => void) | null = null;
  if (look.fx) {
    const f = makeFx(look.fx, kit);
    inner.add(f.obj);
    fxUpdate = f.update;
  }

  // ── Mascota (modelo GLB local) ───────────────────────────────────────────────────────────
  let pet: THREE.Group | null = null;
  const petMats: THREE.Material[] = [];
  let petRig: PetRig | null = null;
  if (look.pet && (look.pet === "drone" || look.pet === "star" || look.pet === "cloud")) {
    petRig = makeProceduralPet(look.pet, kit);
    if (petRig) pet = petRig.group;
  } else if (look.pet) {
    const tpl = await loadModel(look.pet);
    if (tpl) {
      pet = new THREE.Group();
      const holder = new THREE.Group();
      const s = 0.46 / Math.max(tpl.size.y, 1e-4);
      holder.scale.setScalar(s);
      holder.position.set(-tpl.center.x * s, -tpl.baseY * s, -tpl.center.z * s);
      for (const part of tpl.parts) {
        const m = part.material.clone();
        m.side = THREE.FrontSide;
        m.roughness = 0.55;
        petMats.push(m);
        const mesh = new THREE.Mesh(part.geometry, m);
        mesh.applyMatrix4(part.matrix);
        mesh.castShadow = true;
        holder.add(mesh);
      }
      pet.add(holder);
    }
  }

  const armUp = [0, 0];
  let forceBlink = false;
  let moodBump = false;
  let blinkT = 2.2;
  let aura = false;
  paintFace();
  return {
    root,
    pet,
    inner,
    setMood(m) {
      moodBump = m === "bump";
      if (m === "bump") expr = "bump";
      else if (m === "happy") expr = "happy";
      else expr = "idle";
      faceDirty = true;
    },
    armsPose(l, r) {
      armUp[0] = l;
      armUp[1] = r;
    },
    pose(up, blink) {
      armUp[0] = armUp[1] = up;
      if (forceBlink !== blink) {
        forceBlink = blink;
        faceDirty = true;
      }
    },
    setExpression(e) {
      if (e !== expr) {
        expr = e;
        faceDirty = true;
      }
    },
    setAura(on) {
      aura = on;
      auraG.visible = on;
    },
    update(t, dt, calm) {
      const k = calm ? 0 : 1;
      // respiración, balanceo de cabeza y brazos
      inner.scale.set(1 - Math.sin(t * 2) * 0.006 * k, 1 + Math.sin(t * 2) * 0.012 * k, 1 - Math.sin(t * 2) * 0.006 * k);
      inner.rotation.z = Math.sin(t * 0.9) * 0.025 * k;
      inner.rotation.y = Math.sin(t * 0.6) * 0.06 * k;
      arms.forEach((a, i) => {
        a.rotation.z = (i ? 1 : -1) * (0.22 + armUp[i] * 2.3 + Math.sin(t * 2 + i) * 0.04 * k * (1 - armUp[i]));
        a.position.y = 0.45 + armUp[i] * 0.12;
      });
      bulb.scale.setScalar(1 + Math.sin(t * 4) * 0.2 * k);
      legs.forEach((l, i) => (l.position.y = 0.17 + (expr === "happy" ? Math.max(0, Math.sin(t * 8 + i * Math.PI)) * 0.02 : 0)));
      flutter.forEach((f) => (f.g.rotation.x = Math.sin(t * 5 + f.ph) * f.amp * k + 0.25));
      anim.spin.forEach((s) => {
        if (s.o.userData.axis === "z") s.o.rotation.z = t * s.speed * k;
        else s.o.rotation.y = t * s.speed * (k || 0.2);
      });
      anim.pulse.forEach((p) => p.o.scale.setScalar(p.base + Math.sin(t * 4 + p.ph) * p.amp * (k || 0.3)));
      anim.flap.forEach((f) => (f.g.rotation.y = f.side * (0.5 + Math.sin(t * f.speed) * f.amp * k)));
      fxUpdate?.(calm ? 0 : t);
      petRig?.tick(calm ? 0 : t);
      if (helmet) (helmet.material as THREE.MeshPhysicalMaterial).opacity = 0.2 + Math.sin(t * 1.5) * 0.02 * k;
      // parpadeo
      blinkT -= dt;
      let nb = forceBlink ? 1 : 0;
      if (!forceBlink && blinkT < 0) {
        const ph = -blinkT / 0.18;
        nb = ph >= 1 ? 0 : 1 - Math.abs(ph * 2 - 1);
        if (ph >= 1) blinkT = 2 + ((t * 7919) % 2.4);
      }
      if (Math.abs(nb - blinkV) > 0.05) {
        blinkV = nb;
        faceDirty = true;
      }
      if (faceDirty) {
        paintFace();
        faceDirty = false;
      }
      if (aura) {
        (halo.material as THREE.SpriteMaterial).opacity = 0.45 + Math.sin(t * 2) * 0.1 * k;
        orbit.forEach((o, i) => {
          const a = t * 1.3 + (i / orbit.length) * Math.PI * 2;
          o.position.set(Math.cos(a) * 0.62, 0.52 + Math.sin(t * 2 + i) * 0.35 + (i % 2) * 0.15, Math.sin(a) * 0.62);
        });
      }
      if (pet) {
        pet.position.y = Math.abs(Math.sin(t * 3.2)) * 0.05 * k;
        pet.rotation.z = Math.sin(t * 5) * 0.04 * k;
      }
    },
    dispose() {
      kit.dispose();
      petMats.forEach((m) => m.dispose());
      void crease;
      void moodBump;
    },
  };
}

function SRGB() {
  return THREE.SRGBColorSpace;
}
