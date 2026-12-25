import * as THREE from "three";
import type { FuzzyVariant, Outfit } from "@/components/game/fuzzy";
import type { Biome } from "./biomes";
import { missionLayout, missionLevel, type MissionStatus } from "./mission-map";
import { col, mix, paint, prep } from "./geo";
import { createRobot, type Mood, type Robot } from "./robot";
import { buildWorld, starGeometry, type Quality } from "./world";

export type PadState = { status: MissionStatus; stars: number };

export type LevelSceneApi = {
  /** Estados de los 5 pedestales y cuáles celebrar (estrellas nuevas desde la última visita). */
  setStates: (states: PadState[], next: number, celebrate: number[]) => void;
  /** Elementos HTML (las tarjetas) que siguen a cada pedestal en pantalla; null = sin tarjetas ancladas. */
  setCards: (els: (HTMLElement | null)[] | null) => void;
  setHover: (i: number | null) => void;
  /** El robot salta hasta el pedestal i; se resuelve al aterrizar. */
  select: (i: number) => Promise<void>;
  /** Fiesta de mundo: "unlock" (mundo recién abierto) o "passed" (planeta superado). */
  fanfare: (kind: "unlock" | "passed") => void;
  dispose: () => void;
};

const ELEV = (40 * Math.PI) / 180;
const FOV = 32;
const PAD_Y = 0.17;

const COLORS: Record<MissionStatus, { top: string; ring: string; glow: number }> = {
  locked: { top: "#9aa3b2", ring: "#6b7280", glow: 0 },
  new: { top: "#dff7e6", ring: "#34d399", glow: 0.85 },
  next: { top: "#e6fbe9", ring: "#22e08a", glow: 1.15 },
  done: { top: "#fff3c4", ring: "#ffc524", glow: 0.7 },
  perfect: { top: "#ffe58a", ring: "#ffb000", glow: 1.1 },
};

function skyTexture(b: Biome) {
  const cv = document.createElement("canvas");
  cv.width = 8;
  cv.height = 256;
  const c = cv.getContext("2d")!;
  const g = c.createLinearGradient(0, 0, 0, 256);
  // tonos más suaves (menos saturados) y un velo cálido en el horizonte
  const soft = (c: string, k: number) => (b.night ? c : mix(c, "#e8eefb", k));
  g.addColorStop(0, soft(b.sky[0], 0.2));
  g.addColorStop(0.4, soft(b.sky[1], 0.26));
  g.addColorStop(0.8, soft(b.sky[2], 0.1));
  g.addColorStop(1, b.night ? b.sky[2] : "#fff3df");
  c.fillStyle = g;
  c.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const glowTexture = () => {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const c = cv.getContext("2d")!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.5)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

type Pad = {
  group: THREE.Group;
  top: THREE.Mesh;
  ring: THREE.Mesh;
  deco: THREE.Group;
  pos: THREE.Vector3;
  hover: number;
  status: MissionStatus;
  stars: THREE.Object3D[];
  arrow: THREE.Object3D | null;
  beam: THREE.Mesh | null;
};

/**
 * Isla de misiones 3D: el bioma del planeta con cinco pedestales (uno por reto) y el robot como guía.
 * No decide nada del juego: solo dibuja los estados que le pasa la pantalla.
 */
export function createLevelScene(
  host: HTMLElement,
  levelId: number,
  biome: Biome,
  init: { variant: FuzzyVariant; outfit?: Outfit },
  opts: { calm: boolean; onFail: () => void },
): LevelSceneApi {
  const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 720;
  const weak = coarse || (navigator.hardwareConcurrency ?? 8) <= 4;
  const quality: Quality = { shadows: true, shadowSize: weak ? 1024 : 2048, particles: weak ? 20 : 48, lowPower: weak };

  const renderer = new THREE.WebGLRenderer({ antialias: !weak || window.devicePixelRatio < 2, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = biome.night ? 1.0 : 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  (window as unknown as { __cd3d?: unknown }).__cd3d = { info: renderer.info };
  const canvas = renderer.domElement;
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const bg = skyTexture(biome);
  scene.background = bg;
  scene.fog = new THREE.Fog(biome.sky[2], 38, 110);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 300);

  const level = missionLevel(levelId);
  const world = buildWorld(level, biome, quality);
  scene.add(world.group);
  const layout = missionLayout(levelId);

  scene.add(new THREE.HemisphereLight(biome.hemiSky, biome.hemiGround, biome.night ? 0.8 : 0.78));
  const cx = (world.bounds.minX + world.bounds.maxX) / 2;
  const cz = (world.bounds.minZ + world.bounds.maxZ) / 2;
  const sx = world.bounds.maxX - world.bounds.minX;
  const sz = world.bounds.maxZ - world.bounds.minZ;
  const sun = new THREE.DirectionalLight(biome.sun, biome.sunPower);
  sun.position.set(cx + 6, 11, cz + 5);
  sun.target.position.set(cx, 0, cz);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  const half = Math.max(sx, sz) / 2 + 3;
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 40 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  const rim = new THREE.DirectionalLight(biome.night ? "#ff9af0" : "#9fd6ff", 0.55);
  rim.position.set(cx - 6, 6, cz - 7);
  scene.add(sun, sun.target, rim);

  // ── Pedestales ────────────────────────────────────────────────────────────────────────────────
  const baseG = prep(paint(new THREE.CylinderGeometry(0.38, 0.44, 0.12, 22), mix(biome.rock[1], "#000000", 0.2), biome.rock[0], { ao: 0.25, facet: 0 }));
  const topG = prep(paint(new THREE.CylinderGeometry(0.32, 0.34, 0.05, 22), "#ffffff", "#ffffff", { ao: 0 }));
  const ringG = new THREE.TorusGeometry(0.4, 0.035, 8, 36);
  const stoneMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const starG = starGeometry(0.1, 0.045, 0.04);
  const starMat = new THREE.MeshStandardMaterial({ color: "#ffc524", roughness: 0.28, metalness: 0.35, emissive: "#ff9a00", emissiveIntensity: 0.5 });
  const glowTex = glowTexture();
  const haloMat = new THREE.SpriteMaterial({ map: glowTex, color: "#ffd75a", transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
  const arrowG = new THREE.ConeGeometry(0.13, 0.28, 8);
  const beamG = new THREE.CylinderGeometry(0.2, 0.34, 2.4, 20, 1, true);
  const beamMat = {
    next: new THREE.MeshBasicMaterial({ color: "#5dffb0", transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    new: new THREE.MeshBasicMaterial({ color: "#9af0c8", transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  };
  const shockG = new THREE.RingGeometry(0.42, 0.54, 44);
  shockG.rotateX(-Math.PI / 2);
  const pillarG = new THREE.CylinderGeometry(0.2, 0.36, 3.4, 20, 1, true);
  const paperG = new THREE.PlaneGeometry(0.11, 0.17);
  const spark = (() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const c = cv.getContext("2d")!;
    c.translate(32, 32);
    c.fillStyle = "#fff";
    c.beginPath();
    for (let k = 0; k < 8; k++) {
      const r = k % 2 ? 7 : 30;
      const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
    const tx = new THREE.CanvasTexture(cv);
    tx.colorSpace = THREE.SRGBColorSpace;
    return tx;
  })();
  const lockBodyG = prep(paint(new THREE.BoxGeometry(0.28, 0.22, 0.14), "#4b5563", "#9ca3af", { ao: 0.2 }));
  const lockArcG = new THREE.TorusGeometry(0.085, 0.025, 8, 14, Math.PI);
  const lockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 });
  const lockArcMat = new THREE.MeshStandardMaterial({ color: "#9ca3af", roughness: 0.4, metalness: 0.6 });

  const pads: Pad[] = layout.pads.map(([x, y]) => {
    const pos = world.cell(x, y);
    const group = new THREE.Group();
    group.position.set(pos.x, PAD_Y, pos.z);
    const base = new THREE.Mesh(baseG, stoneMat);
    base.position.y = 0.06;
    base.castShadow = true;
    base.receiveShadow = true;
    const top = new THREE.Mesh(topG, new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, metalness: 0.05 }));
    top.position.y = 0.135;
    top.receiveShadow = true;
    const ring = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: "#34d399", transparent: true, opacity: 0.95 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.17;
    const deco = new THREE.Group();
    group.add(base, top, ring, deco);
    scene.add(group);
    return { group, top, ring, deco, pos: new THREE.Vector3(pos.x, PAD_Y, pos.z), hover: 0, status: "new", stars: [], arrow: null, beam: null };
  });

  // ── Robot guía ────────────────────────────────────────────────────────────────────────────────
  // Vive en un rincón libre del primer plano (nunca delante de una tarjeta), mira al reto recomendado y saluda.
  const robot: Robot = createRobot(init.variant, init.outfit);
  const ROBOT_S = 1.45;
  robot.root.scale.setScalar(ROBOT_S);
  scene.add(robot.root);
  const homeCell = world.cell(8, 2);
  const home = new THREE.Vector3(homeCell.x + 0.15, PAD_Y + 0.04, homeCell.z + 0.1);
  const robotPos = home.clone();
  let robotFrom = robotPos.clone();
  let robotTo = robotPos.clone();
  let hopT = 1;
  let hopDone: (() => void) | null = null;
  let yawCur = 0;
  let cheerUntil = 0;
  let cheerStart = -9;
  let kick = 0;
  let mood: Mood = "idle";
  robot.setMood("idle");
  const guideGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: "#8ff3c8", transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  guideGlow.scale.set(1.9, 1.9, 1);
  guideGlow.position.copy(home).add(new THREE.Vector3(0, 0.04, 0));
  scene.add(guideGlow);

  // ── Estado de pedestales ────────────────────────────────────────────────────────────────────────
  let hoverIdx: number | null = null;
  let nextIdx = 0;
  const bursts: { pts: THREE.Points; vel: Float32Array; born: number }[] = [];
  const fx: { update: (t: number, dt: number) => boolean; dispose: () => void }[] = [];
  const queue: { at: number; fn: () => void }[] = [];
  const celebrated = new Set<number>();
  const popAt = new Map<number, number>();
  let tNow = 0;

  function applyStates(states: PadState[], next: number, celebrate: number[]) {
    nextIdx = next;
    states.forEach((s, i) => {
      const pad = pads[i];
      if (!pad) return;
      pad.status = s.status;
      const c = COLORS[s.status];
      (pad.top.material as THREE.MeshStandardMaterial).color.set(c.top);
      (pad.ring.material as THREE.MeshBasicMaterial).color.set(c.ring);
      pad.ring.visible = s.status !== "locked";
      while (pad.deco.children.length) pad.deco.remove(pad.deco.children[0]);
      pad.stars = [];
      pad.arrow = null;
      pad.beam = null;
      if (s.status === "locked") {
        const body = new THREE.Mesh(lockBodyG, lockMat);
        body.position.y = 0.32;
        const arc = new THREE.Mesh(lockArcG, lockArcMat);
        arc.position.y = 0.43;
        body.castShadow = true;
        pad.deco.add(body, arc);
      }
      for (let k = 0; k < s.stars; k++) {
        const g = new THREE.Group();
        const m = new THREE.Mesh(starG, starMat);
        m.castShadow = true;
        const h = new THREE.Sprite(haloMat);
        h.scale.setScalar(0.4);
        g.add(m, h);
        g.userData.k = k;
        g.userData.n = s.stars;
        pad.deco.add(g);
        pad.stars.push(g);
      }
      if (s.status === "next" || s.status === "new") {
        const arrow = new THREE.Mesh(arrowG, new THREE.MeshBasicMaterial({ color: s.status === "next" ? "#22e08a" : "#7be8b5" }));
        arrow.rotation.x = Math.PI;
        arrow.visible = s.status === "next";
        pad.deco.add(arrow);
        pad.arrow = arrow;
        const beam = new THREE.Mesh(beamG, s.status === "next" ? beamMat.next : beamMat.new);
        beam.position.y = 1.35;
        pad.deco.add(beam);
        pad.beam = beam;
      }
    });
    // celebración: estrellas que aparecen con rebote, onda de luz, pilar, confeti y destellos (escalonado)
    const fresh = celebrate.filter((i) => !celebrated.has(i));
    fresh.forEach((i, k) => {
      celebrated.add(i);
      const at = tNow + 0.4 + k * 0.5;
      popAt.set(i, at);
      queue.push({ at, fn: () => cele(i) });
    });
    if (fresh.length) {
      cheerStart = tNow + 0.35;
      cheerUntil = tNow + 0.35 + 1.8 + fresh.length * 0.5;
    }
  }

  function cele(i: number) {
    const at = pads[i].pos;
    burst(at);
    shock(at, "#ffd75a");
    pillar(at, "#ffe58a");
    paper(at);
    kick = Math.max(kick, 1.6);
  }

  function shock(at: THREE.Vector3, color: string) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(shockG, mat);
    m.position.set(at.x, at.y + 0.12, at.z);
    scene.add(m);
    const born = tNow;
    fx.push({
      update(t) {
        const u = (t - born) / 0.95;
        m.scale.setScalar(1 + u * 3.8);
        mat.opacity = 0.7 * (1 - Math.min(1, u)) ** 2;
        return u >= 1;
      },
      dispose() {
        scene.remove(m);
        mat.dispose();
      },
    });
  }

  function pillar(at: THREE.Vector3, color: string) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(pillarG, mat);
    m.position.set(at.x, at.y + 1.7, at.z);
    scene.add(m);
    const born = tNow;
    fx.push({
      update(t) {
        const u = Math.min(1, (t - born) / 1.1);
        m.scale.set(1 + u * 0.6, 1, 1 + u * 0.6);
        mat.opacity = 0.6 * (1 - u) * Math.min(1, u * 8);
        return u >= 1;
      },
      dispose() {
        scene.remove(m);
        mat.dispose();
      },
    });
  }

  /** Confeti de papel: piezas planas que giran y se mecen al caer. */
  function paper(at: THREE.Vector3) {
    const n = quality.lowPower ? 18 : 30;
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(paperG, mat, n);
    mesh.frustumCulled = false;
    const pal = ["#ffc524", "#ff6bd6", "#22d3ee", "#7be8b5", "#ffffff", "#ff7a59"].map((c) => col(c));
    const P = new Float32Array(n * 3);
    const V = new Float32Array(n * 3);
    const R = new Float32Array(n * 3);
    const S = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      P.set([at.x, at.y + 0.5, at.z], i * 3);
      const a = Math.random() * Math.PI * 2;
      const sp = 0.6 + Math.random() * 1.5;
      V.set([Math.cos(a) * sp, 3 + Math.random() * 2.4, Math.sin(a) * sp], i * 3);
      R.set([Math.random() * 6, Math.random() * 6, Math.random() * 6], i * 3);
      S.set([(Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12], i * 3);
      mesh.setColorAt(i, pal[i % pal.length]);
    }
    scene.add(mesh);
    const born = tNow;
    const dummy = new THREE.Object3D();
    fx.push({
      update(t, dt) {
        const age = t - born;
        for (let i = 0; i < n; i++) {
          V[i * 3 + 1] -= 6 * dt;
          V[i * 3] *= 0.992;
          V[i * 3 + 2] *= 0.992;
          if (V[i * 3 + 1] < -1.2) V[i * 3 + 1] = -1.2;
          P[i * 3] += (V[i * 3] + Math.sin(t * 5 + i) * 0.35) * dt;
          P[i * 3 + 1] += V[i * 3 + 1] * dt;
          P[i * 3 + 2] += (V[i * 3 + 2] + Math.cos(t * 4 + i) * 0.35) * dt;
          dummy.position.set(P[i * 3], Math.max(P[i * 3 + 1], at.y + 0.05), P[i * 3 + 2]);
          dummy.rotation.set(R[i * 3] + S[i * 3] * age, R[i * 3 + 1] + S[i * 3 + 1] * age, R[i * 3 + 2] + S[i * 3 + 2] * age);
          dummy.scale.setScalar(Math.max(0.001, Math.min(1, (2.6 - age) / 0.6)));
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        return age > 2.6;
      },
      dispose() {
        scene.remove(mesh);
        mesh.dispose();
        mat.dispose();
      },
    });
  }

  function burst(at: THREE.Vector3) {
    const n = quality.lowPower ? 26 : 40;
    const pos = new Float32Array(n * 3);
    const colr = new Float32Array(n * 3);
    const vel = new Float32Array(n * 3);
    const palette = ["#ffc524", "#ff6bd6", "#22d3ee", "#7be8b5", "#ffffff"].map((c) => col(c));
    for (let i = 0; i < n; i++) {
      pos.set([at.x, at.y + 0.5, at.z], i * 3);
      const a = Math.random() * Math.PI * 2;
      const sp = 0.9 + Math.random() * 1.6;
      vel.set([Math.cos(a) * sp, 2.4 + Math.random() * 1.8, Math.sin(a) * sp], i * 3);
      const c = palette[i % palette.length];
      colr.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colr, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.2, vertexColors: true, map: spark, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.frustumCulled = false;
    scene.add(pts);
    bursts.push({ pts, vel, born: tNow });
  }

  // ── Cámara y tarjetas ─────────────────────────────────────────────────────────────────────────
  let cards: (HTMLElement | null)[] | null = null;
  function fit() {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const th = Math.tan((FOV * Math.PI) / 360);
    const needV = (sz * Math.sin(ELEV) + 3.0 * Math.cos(ELEV)) / (2 * th);
    const needH = (sx * 1.2) / (2 * th * camera.aspect);
    camera.userData.d = Math.max(needV, needH) * 1.0;
    camera.updateProjectionMatrix();
  }
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(host);

  const tmp = new THREE.Vector3();
  function placeCards() {
    if (!cards) return;
    const w = host.clientWidth;
    const h = host.clientHeight;
    pads.forEach((pad, i) => {
      const el = cards![i];
      if (!el) return;
      // fila de atrás: la tarjeta sobre su pedestal; fila de delante: debajo, para que no se monten unas sobre otras
      const front = i >= 3;
      tmp.set(pad.pos.x, pad.pos.y + (front ? 0.05 : 1.2), pad.pos.z).project(camera);
      const x = (tmp.x * 0.5 + 0.5) * w;
      const y = (-tmp.y * 0.5 + 0.5) * h;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, ${front ? "18%" : "-100%"})`;
    });
  }

  // ── Bucle ─────────────────────────────────────────────────────────────────────────────────────
  let running = true;
  let raf = 0;
  let last = performance.now();
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (!running) {
      last = now;
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tNow += dt;
    const t = tNow;
    world.update(t, dt, opts.calm);

    for (let q = queue.length - 1; q >= 0; q--) {
      if (tNow >= queue[q].at) {
        const f = queue[q].fn;
        queue.splice(q, 1);
        f();
      }
    }
    for (let f = fx.length - 1; f >= 0; f--) {
      if (fx[f].update(t, dt)) {
        fx[f].dispose();
        fx.splice(f, 1);
      }
    }
    beamMat.next.opacity = opts.calm ? 0.2 : 0.16 + Math.sin(t * 2.6) * 0.06;
    beamMat.new.opacity = opts.calm ? 0.1 : 0.08 + Math.sin(t * 2.2 + 1) * 0.03;

    pads.forEach((pad, i) => {
      const targetHover = hoverIdx === i ? 1 : 0;
      pad.hover += (targetHover - pad.hover) * Math.min(1, dt * 12);
      const c = COLORS[pad.status];
      const pulse = opts.calm ? 1 : 0.85 + Math.sin(t * 3 + i) * 0.15;
      const s = 1 + pad.hover * 0.1;
      pad.group.scale.set(s, 1 + pad.hover * 0.25, s);
      (pad.ring.material as THREE.MeshBasicMaterial).opacity = Math.min(1, c.glow * pulse * (0.8 + pad.hover * 0.4));
      pad.ring.scale.setScalar(1 + (pad.status === "next" ? Math.sin(t * 3) * 0.06 : 0) + pad.hover * 0.08);
      if (pad.arrow) pad.arrow.position.y = 0.62 + Math.abs(Math.sin(t * 3.4)) * 0.16;
      const pop = popAt.get(i);
      pad.stars.forEach((st, k) => {
        const n = st.userData.n as number;
        const a = t * 1.6 + (k / n) * Math.PI * 2;
        st.position.set(Math.cos(a) * 0.3, 0.52 + Math.sin(t * 2 + k) * 0.04, Math.sin(a) * 0.3);
        st.rotation.y = t * 2.2;
        let sc = 1;
        if (pop !== undefined) {
          const u = Math.min(1, (t - pop - k * 0.18) / 0.5);
          sc = u <= 0 ? 0.001 : 1 + Math.sin(u * Math.PI) * 0.7;
        }
        st.scale.setScalar(sc);
      });
    });

    // bursts de confeti
    for (let b = bursts.length - 1; b >= 0; b--) {
      const bu = bursts[b];
      const age = t - bu.born;
      const pos = bu.pts.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        bu.vel[i * 3 + 1] -= 7 * dt;
        pos.setXYZ(i, pos.getX(i) + bu.vel[i * 3] * dt, pos.getY(i) + bu.vel[i * 3 + 1] * dt, pos.getZ(i) + bu.vel[i * 3 + 2] * dt);
      }
      pos.needsUpdate = true;
      (bu.pts.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - age / 1.5);
      if (age > 1.5) {
        scene.remove(bu.pts);
        bu.pts.geometry.dispose();
        (bu.pts.material as THREE.Material).dispose();
        bursts.splice(b, 1);
      }
    }

    // robot guía: espera en su rincón, mira al reto recomendado, saluda de vez en cuando y salta al pedestal elegido
    if (hopT < 1) hopT = Math.min(1, hopT + dt / 0.8);
    const e = hopT * hopT * (3 - 2 * hopT);
    robotPos.lerpVectors(robotFrom, robotTo, e);
    const hop = hopT < 1 ? Math.sin(Math.PI * hopT) * 1.0 : 0;
    const cheering = t >= cheerStart && t < cheerUntil;
    const bob = opts.calm ? 0 : Math.sin(t * 2.2) * 0.014;
    const jump = cheering ? Math.abs(Math.sin((t - cheerStart) * 7)) * 0.3 : 0;
    robot.root.position.set(robotPos.x, robotPos.y + hop + bob + jump, robotPos.z);
    guideGlow.position.set(robotPos.x, PAD_Y + 0.06, robotPos.z);
    (guideGlow.material as THREE.SpriteMaterial).opacity = (hopT < 1 ? 0.25 : 0.5) + (opts.calm ? 0 : Math.sin(t * 2) * 0.08);
    const np = pads[nextIdx]?.pos ?? pads[0].pos;
    const tgt = hopT < 1 ? robotTo : np;
    const toX = tgt.x - robotPos.x;
    const toZ = tgt.z - robotPos.z;
    const face = Math.max(-1.15, Math.min(1.15, Math.atan2(toX, toZ) * 0.6)) + 0.12;
    yawCur += (face - yawCur) * Math.min(1, dt * 8);
    const spinU = cheering ? Math.min(1, (t - cheerStart) / 0.9) : 1;
    robot.root.rotation.y = yawCur + (1 - (1 - spinU) ** 3) * Math.PI * 2 * (cheering && spinU < 1 ? 1 : 0);
    const sq = hopT < 1 ? Math.sin(Math.PI * hopT) : 0;
    robot.inner.scale.set(1 - sq * 0.05, 1 + sq * 0.1, 1 - sq * 0.05);
    const wantMood: Mood = cheering ? "happy" : "idle";
    if (wantMood !== mood) {
      mood = wantMood;
      robot.setMood(mood);
    }
    // saludo con una mano cada ~7 s (solo si hay movimiento permitido)
    const wave = !opts.calm && !cheering && hopT >= 1 && t % 7 > 5.4 && t % 7 < 6.8 ? 0.62 + Math.sin(t * 13) * 0.2 : 0;
    if (cheering) robot.pose(1, t % 3.4 < 0.12);
    else {
      robot.pose(0, t % 3.4 < 0.12);
      if (wave) robot.armsPose(0, wave);
    }
    if (kick > 0.01) kick *= Math.exp(-dt * 6);
    else kick = 0;
    const fovNow = FOV + kick;
    if (Math.abs(camera.fov - fovNow) > 0.001) {
      camera.fov = fovNow;
      camera.updateProjectionMatrix();
    }
    if (hopT >= 1 && hopDone) {
      const f = hopDone;
      hopDone = null;
      f();
    }

    const d = camera.userData.d as number;
    const az = opts.calm ? 0 : Math.sin(t * 0.22) * 0.04;
    camera.position.set(cx + Math.sin(az) * d * Math.cos(ELEV), 0.1 + d * Math.sin(ELEV), cz + 0.4 + Math.cos(az) * d * Math.cos(ELEV));
    camera.lookAt(cx, 0.2, cz + 0.2);
    camera.updateMatrixWorld();
    placeCards();
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  const io = new IntersectionObserver((en) => {
    running = en[0]?.isIntersecting ?? true;
  });
  io.observe(host);
  const onVis = () => {
    running = !document.hidden;
  };
  document.addEventListener("visibilitychange", onVis);
  const onLost = (ev: Event) => {
    ev.preventDefault();
    opts.onFail();
  };
  canvas.addEventListener("webglcontextlost", onLost);

  return {
    setStates: applyStates,
    setCards(els) {
      cards = els;
    },
    setHover(i) {
      hoverIdx = i;
    },
    select(i) {
      return new Promise((resolve) => {
        robotFrom = robotPos.clone();
        robotTo = new THREE.Vector3(pads[i].pos.x, PAD_Y + 0.15, pads[i].pos.z);
        hopT = 0;
        hopDone = resolve;
        shock(pads[i].pos, "#7bffc4");
      });
    },
    fanfare(kind) {
      const order = kind === "passed" ? [0, 1, 2, 3, 4] : [0];
      order.forEach((i, k) => queue.push({ at: tNow + 0.3 + k * 0.32, fn: () => cele(i) }));
      if (kind === "unlock") {
        pads.forEach((p, k) => queue.push({ at: tNow + 0.5 + k * 0.18, fn: () => shock(p.pos, "#a8f0ff") }));
      }
      cheerStart = tNow + 0.3;
      cheerUntil = tNow + 0.3 + 2.4 + order.length * 0.3;
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost);
      bursts.forEach((b) => {
        b.pts.geometry.dispose();
        (b.pts.material as THREE.Material).dispose();
      });
      fx.forEach((f) => f.dispose());
      [beamG, shockG, pillarG, paperG, beamMat.next, beamMat.new, spark, guideGlow.material].forEach((o) => o.dispose());
      [baseG, topG, ringG, starG, arrowG, lockBodyG, lockArcG, stoneMat, starMat, haloMat, lockMat, lockArcMat, glowTex, bg].forEach((o) => o.dispose());
      pads.forEach((p) => {
        (p.top.material as THREE.Material).dispose();
        (p.ring.material as THREE.Material).dispose();
      });
      robot.dispose();
      world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      void nextIdx;
    },
  };
}
