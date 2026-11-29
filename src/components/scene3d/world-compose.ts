import * as THREE from "three";
import type { Biome } from "./biomes";
import { Instancer, loadModels, type Tint } from "./assets3d";
import { buildMesa } from "./mesa";
import { fallGeometry, fallMaterial, lakeMaterial } from "./water";
import type { World } from "./world";
import { SPECS, type Ctx, type Spec } from "./world-specs";

/**
 * Motor de composición de los mundos: sobre el terreno orgánico de cada isla coloca, con modelos reales, una meseta con
 * capas geológicas, cascadas, lagos, arroyos, edificios y vegetación escogidos por mundo (ver world-specs.ts), más sombras
 * de contacto y vida ambiental discreta. El mismo motor sirve a los diez mundos; cada uno aporta su composición.
 */
export type Composed = {
  group: THREE.Group;
  ready: Promise<void>;
  update: (t: number, dt: number) => void;
  dispose: () => void;
};

export const modelsOfWorld = (index: number) => SPECS[index]?.models ?? [];

export function decorateWorld(index: number, world: World, biome: Biome, quality: { lowPower: boolean }, detail: "full" | "map" | "lite" = "map"): Composed {
  void biome;
  const spec: Spec = SPECS[index];
  const full = detail === "full";
  const lite = detail === "lite";
  const group = new THREE.Group();
  const H = world.heightAt;
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(o: T) => (disposables.push(o), o);
  const fx: ((t: number, dt: number) => void)[] = [];
  const lowP = quality.lowPower;
  const W = spec.water;

  const radial = (stops: [number, string][]) => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d")!;
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    stops.forEach(([o, col]) => g.addColorStop(o, col));
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return track(new THREE.CanvasTexture(c));
  };
  const shadowTex = radial([[0.06, "rgba(0,0,0,0.55)"], [0.55, "rgba(0,0,0,0.28)"], [1, "rgba(0,0,0,0)"]]);
  const mistTex = radial([[0, "rgba(255,255,255,0.9)"], [0.5, "rgba(255,255,255,0.35)"], [1, "rgba(255,255,255,0)"]]);
  const dotTex = radial([[0, "rgba(255,255,255,1)"], [0.4, "rgba(255,255,255,0.6)"], [1, "rgba(255,255,255,0)"]]);
  const shadowGeo = track(new THREE.PlaneGeometry(1, 1));
  const shadowMat = track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2 }));
  const SHADOWED = /tree|pine|birch|palm|barn|windmill|tent|rock_large|rock_tall|coop|well|cart|bench|tower|wall|castle|hangar|rocket|ship|dock|crystals|cactus|snowman|bunker|cupcake|cake/;

  // ── Meseta orgánica con capas de roca ───────────────────────────────────────────────────────────
  const M = spec.mesa;
  let mesaY = 0;
  let MT = 0;
  let mesa: ReturnType<typeof buildMesa> | null = null;
  if (M) {
    mesa = buildMesa({ cx: M.cx, cz: M.cz, rx: M.rx, rz: M.rz, height: M.h, seed: M.seed, earth: M.earth, rock: M.rock, grass: M.grass });
    mesaY = H(M.cx, M.cz + (M.shiftZ ?? 0.3)) - 0.05;
    mesa.mesh.position.y = mesaY;
    group.add(mesa.mesh);
    disposables.push(mesa);
    MT = mesaY + M.h + 0.05;
    // arroyo en la cima
    if (spec.falls.length && M.brook !== false) {
      const brook = new THREE.Mesh(track(new THREE.CircleGeometry(0.5, 32)), track(lakeMaterial(world.uniforms, W.deep, W.shallow, W.foam)));
      brook.rotation.x = -Math.PI / 2;
      brook.scale.set(3.2, 1, 0.36);
      brook.position.set(spec.falls[0].x - 1.4, MT + 0.03, M.cz + 0.45);
      brook.renderOrder = 2;
      group.add(brook);
    }
  }
  const WF = spec.falls[0]?.x ?? 0;
  const FZ = mesa && spec.falls.length ? mesa.frontZ(WF) : -2.3;

  // ── Agua: cascadas, laguna, arroyo hasta el borde ─────────────────────────────────────────────────
  const fallMat = track(fallMaterial(world.uniforms, W.fall, W.fallFoam ?? "#ffffff", W.speed ?? 1));
  const splashes: { s: THREE.Sprite; ph: number; x: number; z: number; y: number }[] = [];
  const addSplash = (x: number, z: number, y: number, n: number, scale: number) => {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: mistTex, color: W.mist ?? "#ffffff", transparent: true, opacity: 0.8, depthWrite: false })));
      s.scale.setScalar(scale * (0.7 + (i % 3) * 0.2));
      group.add(s);
      splashes.push({ s, ph: i * 1.3, x: x + (i - n / 2) * 0.13, z, y });
    }
  };
  if (mesa && M) {
    spec.falls.forEach((f, i) => {
      const fz = mesa!.frontZ(f.x);
      const sheet = new THREE.Mesh(track(fallGeometry(f.w, M.h + 0.1)), fallMat);
      sheet.position.set(f.x, mesaY + M.h / 2 + 0.02, fz + 0.02);
      sheet.renderOrder = 3;
      group.add(sheet);
      if (!lite) addSplash(f.x, fz + 0.12, H(f.x, fz) + 0.06, full ? (i === 0 ? 6 : 4) : i === 0 ? 3 : 0, i === 0 ? 0.5 : 0.3);
    });
  }
  const lk = spec.lake;
  if (lk) {
    const lake = new THREE.Mesh(track(new THREE.CircleGeometry(0.62, 40)), track(lakeMaterial(world.uniforms, W.deep, W.shallow, W.foam)));
    lake.rotation.x = -Math.PI / 2;
    const lz = lk.z ?? FZ + 0.42;
    lake.position.set(lk.x ?? WF, H(lk.x ?? WF, lz) + 0.015, lz);
    lake.scale.set(lk.sx, 1, lk.sz);
    lake.renderOrder = 2;
    group.add(lake);
  }
  const streamZ = FZ + 0.5;
  if (spec.stream) {
    const dir = spec.stream.dir;
    const len = 6.4;
    const stream = new THREE.Mesh(track(new THREE.CircleGeometry(0.5, 40)), track(lakeMaterial(world.uniforms, W.deep, W.shallow, W.foam)));
    stream.rotation.x = -Math.PI / 2;
    stream.scale.set(len, 1, 0.42);
    stream.position.set(WF + dir * (len / 2 + 0.25), H(WF + dir * 3, streamZ) + 0.02, streamZ);
    stream.renderOrder = 2;
    group.add(stream);
    const ex = WF + dir * (len + 0.25);
    const edgeFall = new THREE.Mesh(track(fallGeometry(0.55, 3.4)), fallMat);
    edgeFall.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    edgeFall.position.set(Math.max(-5.28, Math.min(5.28, ex - dir * 0.2)), H(ex - dir, streamZ) - 1.55, streamZ);
    edgeFall.renderOrder = 3;
    group.add(edgeFall);
    const mist2 = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: mistTex, color: W.mist ?? "#ffffff", transparent: true, opacity: 0.4, depthWrite: false })));
    mist2.scale.set(1.6, 1.0, 1);
    mist2.position.set(edgeFall.position.x + dir * 0.2, H(ex - dir, streamZ) - 3.0, streamZ);
    group.add(mist2);
    fx.push((t) => (mist2.material.opacity = 0.34 + Math.sin(t * 1.1 + 1) * 0.07));
  }
  const mist = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: mistTex, color: W.mist ?? "#ffffff", transparent: true, opacity: 0.5, depthWrite: false })));
  mist.scale.set(1.8, 1.0, 1);
  mist.position.set(WF, H(WF, FZ) + 0.3, FZ + 0.35);
  mist.visible = !!spec.falls.length;
  group.add(mist);
  fx.push((t) => {
    mist.material.opacity = 0.42 + Math.sin(t * 1.3) * 0.08;
    mist.scale.x = 1.8 + Math.sin(t * 0.9) * 0.12;
    splashes.forEach((q) => {
      q.s.position.set(q.x, q.y + 0.04 + Math.abs(Math.sin(t * 3.1 + q.ph)) * 0.1, q.z);
      q.s.material.opacity = 0.55 + Math.sin(t * 2.4 + q.ph) * 0.25;
    });
  });

  // ── Vida ambiental ───────────────────────────────────────────────────────────────────────────────
  const A = spec.ambient;
  if (A.kind === "butterflies" && !lite) {
    const wingGeo = track(new THREE.PlaneGeometry(0.1, 0.07));
    const bf = A.colors.slice(0, full ? 4 : 2).map((c, i) => {
      const g = new THREE.Group();
      const m = track(new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
      const l = new THREE.Mesh(wingGeo, m);
      const r2 = new THREE.Mesh(wingGeo, m);
      l.position.x = -0.05;
      r2.position.x = 0.05;
      g.add(l, r2);
      group.add(g);
      return { g, l, r2, cx: -3 + i * 2.2, cz: i % 2 ? 2.4 : 0.2, r: 0.8 + (i % 3) * 0.3, y: 0.5 + (i % 3) * 0.12, s: 0.6 + (i % 4) * 0.15 };
    });
    fx.push((t) =>
      bf.forEach((b, i) => {
        const a = t * b.s + i * 1.7;
        b.g.position.set(b.cx + Math.cos(a) * b.r, b.y + Math.sin(a * 2.3) * 0.12, b.cz + Math.sin(a * 1.3) * b.r * 0.7);
        b.g.rotation.y = -a + Math.PI / 2;
        const f = Math.sin(t * 22 + i) * 0.9;
        b.l.rotation.z = f;
        b.r2.rotation.z = -f;
      }),
    );
  }
  if (A.kind === "gulls" && !lite) {
    const birdGeo = track(new THREE.PlaneGeometry(0.22, 0.07));
    const birdMat = track(new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide }));
    const birds = [0, 1, 2].map((i) => {
      const g = new THREE.Group();
      const a = new THREE.Mesh(birdGeo, birdMat);
      const b = new THREE.Mesh(birdGeo, birdMat);
      a.position.x = -0.1;
      b.position.x = 0.1;
      g.add(a, b);
      group.add(g);
      return { g, a, b, ph: i * 2.1 };
    });
    fx.push((t) =>
      birds.forEach((b) => {
        const a = t * 0.35 + b.ph;
        b.g.position.set(Math.cos(a) * 7, 4.2 + Math.sin(a * 1.7) * 0.3, Math.sin(a) * 4.5 - 1);
        b.g.rotation.y = -a;
        const f = Math.sin(t * 7 + b.ph) * 0.6;
        b.a.rotation.z = f;
        b.b.rotation.z = -f;
      }),
    );
  }
  if (A.kind === "points") {
    // partículas (luciérnagas, brasas, nieve, pétalos, destellos, estrellas): una sola llamada de dibujo
    const n = lowP ? Math.round(A.count * 0.55) : A.count;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n * 3);
    const box = A.box ?? { x: 5, y0: 0.1, y1: 3.2, z: 3.4 };
    for (let i = 0; i < n; i++) {
      seed.set([Math.random(), Math.random(), Math.random()], i * 3);
      pos.set([(seed[i * 3] - 0.5) * box.x * 2, box.y0 + seed[i * 3 + 1] * (box.y1 - box.y0), (seed[i * 3 + 2] - 0.5) * box.z * 2], i * 3);
    }
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const pm = track(new THREE.PointsMaterial({ color: A.color, size: A.size, map: dotTex, transparent: true, opacity: A.opacity ?? 0.85, depthWrite: false, blending: A.additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    const pts = new THREE.Points(geo, pm);
    pts.frustumCulled = false;
    group.add(pts);
    fx.push((t, dt) => {
      for (let i = 0; i < n; i++) {
        const a = seed[i * 3];
        const b = seed[i * 3 + 1];
        const c = seed[i * 3 + 2];
        let x = pos[i * 3];
        let y = pos[i * 3 + 1];
        let z = pos[i * 3 + 2];
        if (A.motion === "fall") {
          y -= dt * (0.25 + a * 0.35);
          x += Math.sin(t * 0.8 + b * 6) * dt * 0.25;
          if (y < box.y0) y = box.y1;
        } else if (A.motion === "rise") {
          y += dt * (0.3 + a * 0.6);
          x += Math.sin(t * 1.3 + b * 6) * dt * 0.3;
          if (y > box.y1) y = box.y0;
        } else {
          y += Math.sin(t * (0.6 + a) + b * 9) * dt * 0.25;
          x += Math.cos(t * (0.4 + c) + a * 9) * dt * 0.2;
          z += Math.sin(t * (0.5 + b) + c * 9) * dt * 0.2;
        }
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
      }
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      if (A.twinkle) pm.opacity = (A.opacity ?? 0.85) * (0.75 + Math.sin(t * 3) * 0.25);
    });
  }

  // ── Composición con modelos reales ───────────────────────────────────────────────────────────────
  const ready = loadModels(spec.models).then((tpl) => {
    const inst = new Instancer(tpl, world.uniforms);
    // sombras de contacto: todas las manchas de la isla se dibujan en UNA sola llamada
    const decals: THREE.Matrix4[] = [];
    const shade = (x: number, yy: number, z: number, rr: number) => {
      decals.push(new THREE.Matrix4().compose(new THREE.Vector3(x + 0.05, yy + 0.012, z + 0.05), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), new THREE.Vector3(rr * 2, rr * 2, 1)));
    };
    let liteCount = 0;
    const put: Ctx["put"] = (id, x, z, h, ry = 0, tint = spec.tints.nat, y, sq = 1) => {
      const yy = y ?? H(x, z);
      if (lite && (h < 1.5 || ++liteCount > 12)) return;
      if (SHADOWED.test(id)) shade(x, yy, z, /barn|windmill|tower|castle|hangar|ship|rocket|dock/.test(id) ? h * 0.5 : /tent/.test(id) ? h * 0.8 : h * 0.3);
      const wide = /^q_tree_(common|twisted)/.test(id) ? 1.4 : /^q_pine/.test(id) ? 1.22 : /^w_birch/.test(id) ? 1.25 : 1;
      inst.add(id, tint, x, yy, z, h, ry, sq * wide);
    };
    const putU: Ctx["putU"] = (id, x, z, scale, ry = 0, tint = spec.tints.neutral, y) => {
      if (lite && ++liteCount > 12) return;
      inst.addUniform(id, tint, x, y ?? H(x, z), z, scale, ry);
    };
    const ctx: Ctx = {
      put,
      putU,
      shade,
      H,
      MT,
      mesaY,
      WF,
      FZ,
      streamZ,
      full,
      T: spec.tints,
      r: (a, b, k) => a + (Math.sin(k * 91.7) * 0.5 + 0.5) * (b - a),
      group,
      track,
      fx,
      uniforms: world.uniforms,
    };
    spec.place(ctx);
    inst.build(group, track as never, !lowP);
    if (decals.length) {
      const dm = new THREE.InstancedMesh(shadowGeo, shadowMat, decals.length);
      decals.forEach((m, i) => dm.setMatrixAt(i, m));
      dm.renderOrder = 1;
      dm.frustumCulled = false;
      group.add(dm);
      track({ dispose: () => dm.dispose() });
    }
  });

  return {
    group,
    ready,
    update(t, dt) {
      fx.forEach((f) => f(t, dt));
    },
    dispose() {
      group.traverse((o) => (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose());
      disposables.forEach((d) => d.dispose());
    },
  };
}

export type { Tint };
