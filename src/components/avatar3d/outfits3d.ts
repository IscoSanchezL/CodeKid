import * as THREE from "three";
import type { GearId, PackId, SuitId } from "@/avatar/look";
import { roundBox } from "@/components/scene3d/robot";
import { starGeometry } from "@/components/scene3d/world";
import type { Ctx } from "./kit";

/** Trajes completos (héroe, mago, inventor), mochilas, alas y objetos de mano: cada uno cambia la silueta del personaje. */
export const SUIT_COLORS: Record<SuitId, { light: string; base: string; dark: string; accent: string; glow: string; boot: string; hand: string }> = {
  astro: { light: "#ffffff", base: "#e9eefc", dark: "#aab6d6", accent: "#ff7a2f", glow: "#7be8ff", boot: "#f2f5ff", hand: "#ff7a2f" },
  ninja: { light: "#4a5068", base: "#2a2e42", dark: "#12141f", accent: "#e11d48", glow: "#ff5c7a", boot: "#0d0f18", hand: "#1a1c2a" },
  hero: { light: "#7aa6ff", base: "#2f6bff", dark: "#1a3fb0", accent: "#e11d2e", glow: "#9be8ff", boot: "#d62839", hand: "#d62839" },
  wizard: { light: "#b79cff", base: "#6d4bd6", dark: "#3c2a8a", accent: "#ffd23f", glow: "#ffe27a", boot: "#2a1f66", hand: "#ffd23f" },
  inventor: { light: "#ffffff", base: "#f2f5fb", dark: "#b9c4dc", accent: "#d98a2b", glow: "#7be8ff", boot: "#6b4a2a", hand: "#8a5a2a" },
};

const star = (c: Ctx, r: number, color: string, glow = true) => c.kit.mesh(starGeometry(r, r * 0.45, r * 0.3), glow ? c.kit.glow(color) : c.kit.std(color, { metalness: 0.6 }), 0, 0, 0, false);
const beltRing = (c: Ctx, color: string, y: number) => {
  const m = c.kit.mesh(new THREE.TorusGeometry(0.4, 0.05, 12, 44), c.kit.std(color, { roughness: 0.55 }), 0, y, 0);
  m.rotation.x = Math.PI / 2;
  m.scale.set(1, 0.82, 1);
  return m;
};

export function addExtraSuit(id: SuitId, c: Ctx) {
  const { kit, inner, faceZ } = c;
  const S = SUIT_COLORS[id];
  if (id === "hero") {
    // capa con pliegues que ondea
    const sh = new THREE.Shape();
    sh.moveTo(-0.32, 0);
    sh.lineTo(0.32, 0);
    sh.bezierCurveTo(0.5, -0.25, 0.52, -0.5, 0.46, -0.66);
    sh.quadraticCurveTo(0.2, -0.58, 0, -0.68);
    sh.quadraticCurveTo(-0.2, -0.58, -0.46, -0.66);
    sh.bezierCurveTo(-0.52, -0.5, -0.5, -0.25, -0.32, 0);
    const cape = new THREE.Group();
    cape.position.set(0, 0.8, -0.33);
    cape.add(kit.mesh(new THREE.ShapeGeometry(sh, 10), kit.std(S.accent, { roughness: 0.6, side: THREE.DoubleSide }), 0, 0, 0));
    inner.add(cape);
    c.anim.flutter.push({ g: cape, ph: 0.4, amp: 0.1 });
    for (const sx of [-1, 1]) inner.add(kit.mesh(new THREE.SphereGeometry(0.05, 12, 8), kit.std("#ffd23f", { metalness: 0.9, roughness: 0.2 }), sx * 0.28, 0.82, 0.22));
    // emblema de estrella en la barriga y cinturón dorado
    const e = star(c, 0.085, "#ffd23f");
    e.position.set(0, 0.27, faceZ + 0.005);
    inner.add(e);
    inner.add(beltRing(c, "#ffd23f", 0.3));
    // antifaz sobre la pantalla
    inner.add(kit.mesh(roundBox(0.56, 0.1, 0.04, 0.04, 0.01), kit.std(S.accent, { roughness: 0.5 }), 0, 0.6, faceZ + 0.045, false));
  }
  if (id === "wizard") {
    // túnica acampanada, puños anchos, barba y sombrero
    const robe = kit.mesh(new THREE.CylinderGeometry(0.42, 0.56, 0.32, 36, 1, true), kit.std(S.base, { roughness: 0.7, side: THREE.DoubleSide }), 0, 0.2, 0);
    robe.scale.z = 0.84;
    inner.add(robe);
    const trim = kit.mesh(new THREE.TorusGeometry(0.56, 0.025, 8, 40), kit.std(S.accent, { metalness: 0.7, roughness: 0.3 }), 0, 0.04, 0);
    trim.rotation.x = Math.PI / 2;
    trim.scale.set(1, 0.84, 1);
    inner.add(trim);
    for (const [x, z] of [[-0.3, 0.38], [0.2, 0.41], [0.02, -0.42], [-0.38, -0.1]] as const) {
      const s = star(c, 0.04, "#ffe27a");
      s.position.set(x, 0.18, z);
      s.rotation.y = Math.atan2(x, z);
      inner.add(s);
    }
    const beard = kit.mesh(new THREE.ConeGeometry(0.2, 0.36, 18), kit.std("#f4f1ec", { roughness: 0.95, clearcoat: 0 }), 0, 0.27, faceZ + 0.03);
    beard.rotation.x = Math.PI;
    beard.scale.z = 0.45;
    inner.add(beard);
    const hat = new THREE.Group();
    hat.position.set(0, 0.84, 0);
    hat.add(kit.mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.035, 36), kit.std(S.base, { roughness: 0.7 }), 0, 0.02, 0));
    const cone = kit.mesh(new THREE.ConeGeometry(0.3, 0.8, 24), kit.std(S.base, { roughness: 0.7 }), 0.04, 0.44, 0);
    cone.rotation.z = -0.18;
    hat.add(cone);
    const band = kit.mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 30), kit.std(S.accent, { metalness: 0.7 }), 0, 0.09, 0);
    band.rotation.x = Math.PI / 2;
    hat.add(band);
    const hs = star(c, 0.07, "#ffe27a");
    hs.position.set(0.0, 0.4, 0.27);
    hat.add(hs);
    inner.add(hat);
    for (const arm of c.arms) {
      const cuff = kit.mesh(new THREE.ConeGeometry(0.1, 0.16, 14, 1, true), kit.std(S.dark, { side: THREE.DoubleSide }), 0, -0.2, 0);
      cuff.rotation.x = Math.PI;
      arm.add(cuff);
    }
    c.anim.flutter.push({ g: hat, ph: 1, amp: 0.02 });
  }
  if (id === "inventor") {
    // bata de laboratorio abierta, gafas en la frente, cinturón de herramientas y engranaje a la espalda
    for (const sx of [-1, 1]) {
      const f = kit.mesh(roundBox(0.26, 0.34, 0.05, 0.05, 0.015), kit.std("#f7f9ff", { roughness: 0.8, clearcoat: 0.05 }), sx * 0.24, 0.26, 0.31);
      f.rotation.z = sx * 0.06;
      inner.add(f);
    }
    inner.add(kit.mesh(roundBox(0.2, 0.2, 0.04, 0.04, 0.01), kit.std("#e6ecf9"), 0.2, 0.27, 0.345, false));
    for (const [x, col] of [[0.15, "#ef4444"], [0.2, "#3b82f6"], [0.25, "#22c55e"]] as const) inner.add(kit.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 6), kit.glow(col), x, 0.37, 0.355, false));
    for (const sx of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(sx * 0.14, 0.77, faceZ - 0.02);
      g.add(kit.mesh(new THREE.TorusGeometry(0.075, 0.024, 10, 22), kit.std("#b5832a", { metalness: 0.85, roughness: 0.3 }), 0, 0, 0));
      g.add(kit.mesh(new THREE.CircleGeometry(0.068, 20), kit.glass("#9ad8ff", 0.5), 0, 0, 0.004, false));
      inner.add(g);
    }
    inner.add(kit.mesh(new THREE.TorusGeometry(0.4, 0.02, 6, 40, Math.PI), kit.std("#6b4a2a"), 0, 0.77, -0.02).rotateX(Math.PI / 2));
    inner.add(beltRing(c, "#7a5230", 0.3));
    const wrench = new THREE.Group();
    wrench.position.set(-0.3, 0.27, faceZ - 0.02);
    wrench.rotation.z = 0.5;
    wrench.add(kit.mesh(new THREE.BoxGeometry(0.035, 0.22, 0.03), kit.std("#cbd5e1", { metalness: 0.9, roughness: 0.25 }), 0, 0, 0));
    wrench.add(kit.mesh(new THREE.TorusGeometry(0.045, 0.016, 8, 16), kit.std("#cbd5e1", { metalness: 0.9, roughness: 0.25 }), 0, 0.12, 0));
    inner.add(wrench);
    const bow = new THREE.Group();
    bow.position.set(0, 0.235, faceZ + 0.02);
    for (const sx of [-1, 1]) {
      const w = kit.mesh(new THREE.ConeGeometry(0.06, 0.11, 8), kit.std("#e11d2e"), sx * 0.06, 0, 0);
      w.rotation.z = sx * -Math.PI / 2;
      bow.add(w);
    }
    bow.add(kit.mesh(new THREE.SphereGeometry(0.025, 8, 6), kit.std("#b91c1c"), 0, 0, 0));
    inner.add(bow);
    const cog = new THREE.Group();
    cog.position.set(0, 0.52, -0.38);
    const gm = kit.std("#c58a3a", { metalness: 0.85, roughness: 0.3 });
    cog.add(kit.mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 28), gm, 0, 0, 0).rotateX(Math.PI / 2));
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const tooth = kit.mesh(new THREE.BoxGeometry(0.075, 0.07, 0.075), gm, Math.cos(a) * 0.225, Math.sin(a) * 0.225, 0);
      tooth.rotation.z = a;
      cog.add(tooth);
    }
    cog.add(kit.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 14), kit.std("#6b4a2a"), 0, 0, 0).rotateX(Math.PI / 2));
    inner.add(cog);
    c.anim.spin.push({ o: cog, speed: 0.6 });
    cog.userData.axis = "z";
  }
}

/** Mochilas y alas (a la espalda). */
export function addPack(id: PackId, c: Ctx) {
  const { kit, inner } = c;
  const back = new THREE.Group();
  back.position.set(0, 0.5, -0.4);
  if (id === "school") {
    back.add(kit.mesh(roundBox(0.5, 0.54, 0.24, 0.12, 0.05), kit.std("#2f6fed", { roughness: 0.6 }), 0, 0, 0));
    back.add(kit.mesh(roundBox(0.38, 0.24, 0.08, 0.08, 0.03), kit.std("#5b9bff", { roughness: 0.6 }), 0, -0.1, -0.14));
    back.add(kit.mesh(new THREE.TorusGeometry(0.13, 0.012, 6, 20, Math.PI), kit.std("#e5e7eb", { metalness: 0.5 }), 0, 0.2, -0.125));
    const key = star(c, 0.04, "#ffd23f");
    key.position.set(0.17, -0.2, -0.17);
    back.add(key);
    for (const sx of [-1, 1]) inner.add(kit.mesh(new THREE.BoxGeometry(0.045, 0.3, 0.03), kit.std("#1f4fb8"), sx * 0.35, 0.5, 0.29));
  }
  if (id === "jet") {
    for (const sx of [-1, 1]) {
      back.add(kit.mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 18), kit.std("#cfd6e6", { metalness: 0.6, roughness: 0.25 }), sx * 0.13, 0, -0.04));
      back.add(kit.mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.07, 18), kit.std("#e11d2e"), sx * 0.13, 0.22, -0.04));
      back.add(kit.mesh(new THREE.ConeGeometry(0.075, 0.12, 16), kit.std("#3a4258", { metalness: 0.5 }), sx * 0.13, -0.3, -0.04).rotateX(Math.PI));
      const flame = kit.mesh(new THREE.ConeGeometry(0.07, 0.3, 14), kit.glow("#ffb347", { transparent: true, opacity: 0.85 }), sx * 0.13, -0.5, -0.04, false);
      flame.rotation.x = Math.PI;
      back.add(flame);
      c.anim.pulse.push({ o: flame, ph: sx, amp: 0.25, base: 1 });
    }
    back.add(kit.mesh(roundBox(0.36, 0.14, 0.08, 0.04, 0.02), kit.std("#4a5268"), 0, 0.02, 0.02));
  }
  if (id === "butterfly" || id === "dragon") {
    const dragon = id === "dragon";
    const wing = new THREE.Shape();
    if (dragon) {
      wing.moveTo(0, 0);
      wing.lineTo(0.3, 0.55);
      wing.lineTo(0.95, 0.7);
      wing.quadraticCurveTo(0.95, 0.35, 0.85, 0.25);
      wing.quadraticCurveTo(0.78, 0.38, 0.68, 0.3);
      wing.quadraticCurveTo(0.62, 0.1, 0.5, 0.15);
      wing.quadraticCurveTo(0.4, -0.02, 0.26, -0.02);
      wing.quadraticCurveTo(0.14, -0.12, 0, -0.08);
    } else {
      wing.moveTo(0, 0);
      wing.bezierCurveTo(0.2, 0.7, 0.95, 0.85, 0.9, 0.3);
      wing.bezierCurveTo(0.88, 0.1, 0.5, 0.0, 0, 0);
      wing.moveTo(0, -0.02);
      wing.bezierCurveTo(0.5, -0.05, 0.8, -0.1, 0.62, -0.5);
      wing.bezierCurveTo(0.4, -0.62, 0.1, -0.3, 0, -0.02);
    }
    const mat = kit.std(dragon ? "#7c2d92" : "#ff7ad9", { roughness: 0.5, side: THREE.DoubleSide, emissive: dragon ? "#3a0f4a" : "#ff3fb0", emissiveIntensity: dragon ? 0.15 : 0.25, transparent: !dragon, opacity: dragon ? 1 : 0.88 });
    const edge = kit.std(dragon ? "#4a1560" : "#7be8ff", { roughness: 0.5, side: THREE.DoubleSide, emissive: dragon ? "#240a30" : "#3fd0ff", emissiveIntensity: 0.25 });
    const geo = new THREE.ShapeGeometry(wing, 14);
    for (const sx of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(sx * 0.06, 0.12, 0);
      const m1 = kit.mesh(geo, mat, 0, 0, 0, true);
      const m2 = kit.mesh(geo, edge, 0, 0, -0.012, false);
      m2.scale.set(1.03, 1.03, 1);
      g.add(m2, m1);
      if (dragon) {
        for (const [bx, by, br] of [[0.5, 0.35, 0.95], [0.38, 0.12, 0.2]] as const) {
          const bone = kit.mesh(new THREE.CylinderGeometry(0.014, 0.01, 0.8, 6), edge, bx * 0.5, by * 0.5, 0.01);
          bone.rotation.z = br - Math.PI / 2;
          g.add(bone);
        }
      }
      g.scale.set(sx, 1, 1);
      g.rotation.y = sx * 0.5;
      back.add(g);
      c.anim.flap.push({ g, side: sx, speed: dragon ? 2.2 : 5.5, amp: dragon ? 0.28 : 0.5 });
    }
  }
  inner.add(back);
}

/** Objetos que sostiene en la mano derecha. La diadema/auriculares se dibujan en la cabeza (fuzzy3d). */
export function addGear(id: GearId, c: Ctx) {
  const { kit } = c;
  const hand = c.arms[1];
  const g = new THREE.Group();
  g.position.set(0, -0.22, 0.04);
  g.rotation.z = -0.22;
  hand.add(g);
  if (id === "flag") {
    g.add(kit.mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.8, 8), kit.std("#e5e7eb", { metalness: 0.6 }), 0, 0.3, 0));
    const cloth = new THREE.Group();
    cloth.position.set(0.015, 0.58, 0);
    cloth.add(kit.mesh(new THREE.PlaneGeometry(0.32, 0.2), kit.std("#e11d2e", { side: THREE.DoubleSide, roughness: 0.7 }), 0.16, 0, 0));
    const s = star(c, 0.045, "#ffffff");
    s.position.set(0.12, 0, 0.004);
    cloth.add(s);
    g.add(cloth);
    c.anim.flutter.push({ g: cloth, ph: 0.5, amp: 0.3 });
  }
  if (id === "balloon") {
    g.add(kit.mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.55, 5), kit.glow("#d1d5db"), 0, 0.28, 0, false));
    const b = kit.mesh(new THREE.SphereGeometry(0.17, 20, 16), kit.std("#ff4d6d", { roughness: 0.15, clearcoat: 1 }), 0, 0.72, 0);
    b.scale.y = 1.15;
    g.add(b);
    g.add(kit.mesh(new THREE.ConeGeometry(0.03, 0.04, 8), kit.std("#e11d48"), 0, 0.53, 0).rotateX(Math.PI));
    c.anim.flutter.push({ g, ph: 2, amp: 0.05 });
  }
  if (id === "lantern") {
    g.rotation.z = 0;
    g.add(kit.mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 16, Math.PI), kit.std("#7a5818", { metalness: 0.8 }), 0, 0.02, 0));
    g.add(kit.mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.025, 12), kit.std("#7a5818", { metalness: 0.8 }), 0, -0.02, 0));
    const body = kit.mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 12), kit.glow("#ffd27a", { transparent: true, opacity: 0.95 }), 0, -0.12, 0, false);
    g.add(body);
    g.add(kit.mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 12), kit.std("#7a5818", { metalness: 0.8 }), 0, -0.21, 0));
    c.anim.pulse.push({ o: body, ph: 0, amp: 0.06, base: 1 });
  }
  if (id === "wand") {
    g.add(kit.mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.5, 8), kit.std("#6b4a2a"), 0, 0.2, 0));
    const s = star(c, 0.1, "#ffe27a");
    s.position.set(0, 0.52, 0);
    g.add(s);
    c.anim.spin.push({ o: s, speed: 1.6 });
    c.anim.pulse.push({ o: s, ph: 1, amp: 0.15, base: 1 });
  }
  if (id === "sword") {
    g.add(kit.mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), kit.std("#2b2f45"), 0, 0.02, 0));
    g.add(kit.mesh(new THREE.BoxGeometry(0.16, 0.03, 0.04), kit.std("#cbd5e1", { metalness: 0.9 }), 0, 0.1, 0));
    const blade = kit.mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.6, 10), kit.glow("#c8faff"), 0, 0.42, 0, false);
    g.add(blade);
    const halo = kit.mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.62, 12), kit.glow("#46e0ff", { transparent: true, opacity: 0.4 }), 0, 0.42, 0, false);
    g.add(halo);
    c.anim.pulse.push({ o: halo, ph: 0, amp: 0.2, base: 1 });
  }
}
