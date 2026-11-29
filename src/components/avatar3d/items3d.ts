import * as THREE from "three";
import { roundBox } from "@/components/scene3d/robot";
import { starGeometry } from "@/components/scene3d/world";
import type { Ctx } from "./kit";

/** Sombreros, gafas y accesorios nuevos (además de los de siempre). Cada uno se dibuja con su propia geometría y material. */
const ring = (c: Ctx, r: number, tube: number, color: string, y: number, sx = 1, sz = 0.82, extra = {}) => {
  const m = c.kit.mesh(new THREE.TorusGeometry(r, tube, 12, 44), c.kit.std(color, extra), 0, y, 0);
  m.rotation.x = Math.PI / 2;
  m.scale.set(sx, sz, 1);
  return m;
};
const dome = (c: Ctx, r: number, color: string, sy = 0.85, sz = 0.82, extra = {}) => {
  const m = c.kit.mesh(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), c.kit.std(color, extra), 0, 0, 0);
  m.scale.set(1, sy, sz);
  return m;
};

export function extraHat(id: string, c: Ctx): THREE.Group | null {
  const { kit } = c;
  const g = new THREE.Group();
  const add = (o: THREE.Object3D) => (g.add(o), o);
  switch (id) {
    case "hat-beanie":
      add(dome(c, 0.42, "#e0457b", 0.8));
      add(ring(c, 0.42, 0.05, "#ffffff", 0.02, 1, 0.84));
      add(kit.mesh(new THREE.SphereGeometry(0.08, 14, 10), kit.std("#ffffff", { roughness: 0.9, clearcoat: 0 }), 0, 0.37, 0));
      return g;
    case "hat-party": {
      const cone = add(kit.mesh(new THREE.ConeGeometry(0.2, 0.5, 20), kit.std("#ff6bd6"), 0, 0.25, 0));
      cone.rotation.z = -0.12;
      add(ring(c, 0.17, 0.02, "#ffd23f", 0.14, 1, 1)).rotation.z = -0.1;
      add(kit.mesh(new THREE.SphereGeometry(0.05, 12, 8), kit.std("#22d3ee"), -0.06, 0.5, 0));
      return g;
    }
    case "hat-bear":
      for (const sx of [-1, 1]) {
        add(kit.mesh(new THREE.SphereGeometry(0.13, 16, 12), kit.std("#8a5a33", { roughness: 0.8 }), sx * 0.27, 0.1, -0.02));
        add(kit.mesh(new THREE.SphereGeometry(0.07, 12, 8), kit.std("#e9c9a0"), sx * 0.27, 0.1, 0.07)).scale.z = 0.5;
      }
      return g;
    case "hat-cat":
      for (const sx of [-1, 1]) {
        const e = add(kit.mesh(new THREE.ConeGeometry(0.14, 0.28, 4), kit.std("#f4a261"), sx * 0.24, 0.12, 0));
        e.rotation.z = -sx * 0.22;
        e.rotation.y = Math.PI / 4;
        const i = add(kit.mesh(new THREE.ConeGeometry(0.08, 0.2, 4), kit.std("#ffb3c7"), sx * 0.24, 0.1, 0.05));
        i.rotation.z = -sx * 0.22;
        i.rotation.y = Math.PI / 4;
      }
      return g;
    case "hat-straw":
      add(kit.mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.03, 40), kit.std("#f2d27a", { roughness: 0.8, clearcoat: 0 }), 0, 0.02, 0)).scale.z = 0.8;
      add(dome(c, 0.3, "#f2d27a", 0.8, 0.8, { roughness: 0.8, clearcoat: 0 })).position.y = 0.03;
      add(ring(c, 0.3, 0.03, "#ef4444", 0.07, 1, 0.8));
      return g;
    case "hat-bunny":
      for (const sx of [-1, 1]) {
        const e = add(kit.mesh(new THREE.CapsuleGeometry(0.07, 0.34, 6, 12), kit.std("#ffffff", { roughness: 0.7 }), sx * 0.15, 0.36, 0));
        e.rotation.z = -sx * 0.13;
        const i = add(kit.mesh(new THREE.CapsuleGeometry(0.035, 0.26, 6, 10), kit.std("#ffb3c7"), sx * 0.15, 0.36, 0.05));
        i.rotation.z = -sx * 0.13;
      }
      return g;
    case "hat-santa": {
      const cone = add(kit.mesh(new THREE.ConeGeometry(0.3, 0.52, 22), kit.std("#e11d2e"), -0.04, 0.26, 0));
      cone.rotation.z = 0.28;
      add(ring(c, 0.34, 0.06, "#ffffff", 0.03, 1, 0.84, { roughness: 0.95, clearcoat: 0 }));
      add(kit.mesh(new THREE.SphereGeometry(0.075, 12, 10), kit.std("#ffffff", { roughness: 0.95, clearcoat: 0 }), 0.12, 0.5, 0));
      return g;
    }
    case "hat-propeller": {
      add(dome(c, 0.32, "#3b82f6", 0.7));
      add(kit.mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8), kit.std("#cbd5e1"), 0, 0.3, 0));
      const blades = new THREE.Group();
      blades.position.y = 0.37;
      for (const col of ["#ef4444", "#facc15"]) {
        const b = kit.mesh(new THREE.BoxGeometry(0.5, 0.012, 0.07), kit.std(col), 0, 0, 0);
        b.rotation.y = col === "#ef4444" ? 0 : Math.PI / 2;
        blades.add(b);
      }
      g.add(blades);
      c.anim.spin.push({ o: blades, speed: 14 });
      return g;
    }
    case "hat-viking": {
      add(dome(c, 0.42, "#b9c1cf", 0.82, 0.86, { metalness: 0.8, roughness: 0.28 }));
      add(ring(c, 0.42, 0.035, "#7a6a4f", 0.03, 1, 0.86, { metalness: 0.5 }));
      for (const sx of [-1, 1]) {
        const h = add(kit.mesh(new THREE.ConeGeometry(0.085, 0.36, 14), kit.std("#f5ecd0", { roughness: 0.5 }), sx * 0.46, 0.13, 0));
        h.rotation.z = -sx * 0.85;
      }
      return g;
    }
    case "hat-knight": {
      add(dome(c, 0.42, "#aeb7c6", 0.95, 0.9, { metalness: 0.85, roughness: 0.25 }));
      add(kit.mesh(roundBox(0.5, 0.05, 0.04, 0.02, 0.01), kit.std("#1b2230", { metalness: 0.5 }), 0, 0.0, 0.36));
      add(kit.mesh(new THREE.BoxGeometry(0.035, 0.22, 0.03), kit.std("#8f98a8", { metalness: 0.8 }), 0, 0.12, 0.36));
      const plume = add(kit.mesh(new THREE.CapsuleGeometry(0.05, 0.32, 6, 10), kit.std("#e11d2e", { roughness: 0.6 }), 0, 0.42, -0.1));
      plume.rotation.x = -0.9;
      return g;
    }
    case "hat-halo": {
      const h = add(kit.mesh(new THREE.TorusGeometry(0.22, 0.03, 12, 40), kit.glow("#ffe27a"), 0, 0.34, 0, false));
      h.rotation.x = Math.PI / 2 - 0.12;
      c.anim.pulse.push({ o: h, ph: 0, amp: 0.05, base: 1 });
      return g;
    }
  }
  return null;
}

export function extraGlasses(id: string, c: Ctx): THREE.Group | null {
  const { kit } = c;
  const g = new THREE.Group();
  const add = (o: THREE.Object3D) => (g.add(o), o);
  const frame = (color: string, extra = {}) => kit.std(color, { metalness: 0.4, roughness: 0.3, ...extra });
  switch (id) {
    case "gl-3d":
      [-1, 1].forEach((sx) => {
        add(kit.mesh(roundBox(0.19, 0.14, 0.02, 0.035, 0.008), frame("#1f2433"), sx * 0.1, 0.03, 0));
        add(kit.mesh(new THREE.PlaneGeometry(0.15, 0.1), kit.glass(sx < 0 ? "#ff3b3b" : "#3bd8ff", 0.6), sx * 0.1, 0.03, 0.014, false));
      });
      add(kit.mesh(new THREE.BoxGeometry(0.04, 0.02, 0.02), frame("#1f2433"), 0, 0.05, 0));
      return g;
    case "gl-hex":
      [-1, 1].forEach((sx) => {
        const r = add(kit.mesh(new THREE.TorusGeometry(0.085, 0.014, 8, 6), frame("#ffd23f", { metalness: 0.8 }), sx * 0.1, 0.03, 0));
        r.rotation.z = Math.PI / 6;
        add(kit.mesh(new THREE.CircleGeometry(0.08, 6), kit.glass("#7be8ff", 0.35), sx * 0.1, 0.03, 0.004, false)).rotation.z = Math.PI / 6;
      });
      add(kit.mesh(new THREE.BoxGeometry(0.04, 0.012, 0.012), frame("#ffd23f", { metalness: 0.8 }), 0, 0.04, 0));
      return g;
    case "gl-cat":
      [-1, 1].forEach((sx) => {
        add(kit.mesh(roundBox(0.19, 0.11, 0.02, 0.04, 0.008), frame("#ff6fb1"), sx * 0.1, 0.02, 0));
        add(kit.mesh(new THREE.PlaneGeometry(0.14, 0.075), kit.glass("#ffd9ec", 0.4), sx * 0.1, 0.02, 0.014, false));
        const w = add(kit.mesh(new THREE.ConeGeometry(0.045, 0.09, 3), frame("#ff6fb1"), sx * 0.2, 0.09, 0));
        w.rotation.z = -sx * 0.5;
      });
      add(kit.mesh(new THREE.BoxGeometry(0.04, 0.02, 0.02), frame("#ff6fb1"), 0, 0.04, 0));
      return g;
    case "gl-goggles":
      [-1, 1].forEach((sx) => {
        add(kit.mesh(new THREE.TorusGeometry(0.095, 0.026, 12, 28), frame("#b5832a", { metalness: 0.85 }), sx * 0.105, 0.03, 0));
        add(kit.mesh(new THREE.CircleGeometry(0.09, 24), kit.glass("#9ad8ff", 0.4), sx * 0.105, 0.03, 0.004, false));
        add(kit.mesh(new THREE.TorusGeometry(0.055, 0.008, 6, 18), frame("#7a5818", { metalness: 0.8 }), sx * 0.105, 0.03, 0.01));
      });
      add(kit.mesh(new THREE.BoxGeometry(0.05, 0.03, 0.03), frame("#b5832a", { metalness: 0.85 }), 0, 0.03, 0));
      return g;
    case "gl-pixel": {
      const black = kit.std("#0a0a10", { roughness: 0.2, clearcoat: 1 });
      add(kit.mesh(new THREE.BoxGeometry(0.46, 0.05, 0.03), black, 0, 0.07, 0));
      [-1, 1].forEach((sx) => {
        add(kit.mesh(new THREE.BoxGeometry(0.19, 0.11, 0.03), black, sx * 0.1, 0.02, 0));
        add(kit.mesh(new THREE.BoxGeometry(0.04, 0.025, 0.012), kit.glow("#ffffff"), sx * 0.1 - 0.05, 0.05, 0.02, false));
      });
      return g;
    }
    case "gl-visor": {
      add(kit.mesh(roundBox(0.54, 0.14, 0.05, 0.06, 0.012), kit.std("#101a3a", { metalness: 0.6 }), 0, 0.03, 0));
      const lens = add(kit.mesh(roundBox(0.5, 0.1, 0.02, 0.045, 0.006), kit.glow("#46f0ff", { transparent: true, opacity: 0.75 }), 0, 0.03, 0.03, false));
      c.anim.pulse.push({ o: lens, ph: 0, amp: 0.03, base: 1 });
      return g;
    }
  }
  return null;
}

/** Accesorios de cuello nuevos: devuelve piezas por delante y por detrás del cuerpo. */
export function extraNeck(id: string, c: Ctx): { front: THREE.Group; back: THREE.Group } | null {
  const { kit } = c;
  const front = new THREE.Group();
  const back = new THREE.Group();
  const add = (o: THREE.Object3D) => (front.add(o), o);
  const ellipse = (n: number, rx: number, rz: number, y: number, mk: (i: number) => THREE.Object3D) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const o = mk(i);
      o.position.set(Math.sin(a) * rx, y, Math.cos(a) * rz);
      front.add(o);
    }
  };
  switch (id) {
    case "neck-tie":
      add(kit.mesh(new THREE.BoxGeometry(0.1, 0.07, 0.04), kit.std("#e11d2e"), 0, 0.3, 0.33));
      add(kit.mesh(new THREE.ConeGeometry(0.08, 0.3, 4), kit.std("#e11d2e"), 0, 0.12, 0.33)).rotation.set(Math.PI, Math.PI / 4, 0);
      add(kit.mesh(new THREE.BoxGeometry(0.1, 0.02, 0.045), kit.std("#ffffff"), 0, 0.15, 0.335));
      return { front, back };
    case "neck-bandana": {
      add(ring(c, 0.4, 0.04, "#e11d2e", 0.27));
      const tri = add(kit.mesh(new THREE.ConeGeometry(0.2, 0.22, 3), kit.std("#e11d2e", { roughness: 0.8, clearcoat: 0.1 }), 0, 0.17, 0.3));
      tri.rotation.set(0, Math.PI, Math.PI);
      tri.scale.z = 0.25;
      for (const [x, y] of [[-0.06, 0.2], [0.05, 0.16], [0, 0.11]]) add(kit.mesh(new THREE.SphereGeometry(0.015, 8, 6), kit.std("#ffffff"), x, y, 0.345));
      return { front, back };
    }
    case "neck-bell":
      add(ring(c, 0.4, 0.04, "#e11d2e", 0.26));
      add(kit.mesh(new THREE.SphereGeometry(0.07, 16, 12), kit.std("#ffc524", { metalness: 0.9, roughness: 0.2 }), 0, 0.18, 0.34));
      add(kit.mesh(new THREE.BoxGeometry(0.04, 0.008, 0.01), kit.std("#7a5818"), 0, 0.17, 0.405));
      return { front, back };
    case "neck-lei": {
      add(ring(c, 0.41, 0.025, "#2fb36b", 0.27));
      const cols = ["#ff6fb1", "#ffd23f", "#ffffff", "#ff8a3d", "#a78bfa"];
      ellipse(14, 0.41, 0.34, 0.27, (i) => kit.mesh(new THREE.SphereGeometry(0.05, 10, 8), kit.std(cols[i % cols.length], { roughness: 0.6 }), 0, 0, 0));
      return { front, back };
    }
    case "neck-pearls":
      ellipse(16, 0.4, 0.33, 0.27, (i) => kit.mesh(new THREE.SphereGeometry(i === 0 ? 0.06 : 0.042, 12, 10), kit.std("#fff7f0", { roughness: 0.15, clearcoat: 1, metalness: 0.1 }), 0, 0, 0));
      return { front, back };
    case "neck-chain": {
      add(ring(c, 0.4, 0.014, "#ffc524", 0.27, 1, 0.82, { metalness: 0.95, roughness: 0.2 }));
      add(kit.mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 24), kit.std("#ffc524", { metalness: 0.95, roughness: 0.15 }), 0, 0.17, 0.33)).rotation.x = Math.PI / 2;
      add(kit.mesh(new THREE.BoxGeometry(0.035, 0.07, 0.01), kit.std("#b8860b", { metalness: 0.9 }), 0, 0.17, 0.345));
      return { front, back };
    }
    case "neck-starscarf": {
      add(ring(c, 0.41, 0.06, "#2f4bd6", 0.26, 1, 0.84, { roughness: 0.7 }));
      const tail = new THREE.Group();
      tail.position.set(0.22, 0.24, 0.32);
      tail.add(kit.mesh(new THREE.BoxGeometry(0.11, 0.3, 0.022), kit.std("#2f4bd6", { roughness: 0.7 }), 0, -0.14, 0));
      const s = kit.mesh(starGeometry(0.035, 0.016, 0.01), kit.glow("#ffd23f"), 0, -0.1, 0.02, false);
      tail.add(s);
      front.add(tail);
      c.anim.flutter.push({ g: tail, ph: 1, amp: 0.2 });
      return { front, back };
    }
  }
  return null;
}
