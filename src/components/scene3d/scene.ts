import * as THREE from "three";
import type { Level, Snapshot, Dir } from "@/engine/types";
import type { FuzzyVariant, Outfit } from "@/components/game/fuzzy";
import type { Biome } from "./biomes";
import { createRobot, type Mood, type Robot } from "./robot";
import { buildWorld, type Quality } from "./world";

export type SceneInput = {
  snapshots: Snapshot[];
  index: number;
  celebrate: boolean;
};

export type SceneApi = {
  setRobot: (variant: FuzzyVariant, outfit?: Outfit) => void;
  dispose: () => void;
};

/** Hacia dónde mira el robot (la cara está en +Z; la cámara mira desde el sur). */
const YAW: Record<Dir, number> = { 0: Math.PI - 0.35, 1: Math.PI / 2 - 0.62, 2: 0, 3: -Math.PI / 2 + 0.62 };

const ELEV = (52 * Math.PI) / 180;
const FOV = 34;
/** El robot es el protagonista: un poco más grande que una casilla de camino. */
const ROBOT_SCALE = 1.12;

function skyTexture(b: Biome) {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 256;
  const c = cv.getContext("2d")!;
  const g = c.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, b.sky[0]);
  g.addColorStop(0.5, b.sky[1]);
  g.addColorStop(1, b.sky[2]);
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  if (b.night) {
    for (let i = 0; i < 70; i++) {
      c.fillStyle = `rgba(255,255,255,${0.35 + Math.random() * 0.6})`;
      const s = Math.random() < 0.15 ? 2 : 1;
      c.fillRect(Math.random() * 256, Math.random() * 150, s, s);
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Escena 3D del reto. Solo LEE lo que el motor ya calculó (`snapshots`, `index`): la posición y la dirección del robot salen
 * de cada Snapshot, así que la animación respeta exactamente la lógica del juego.
 */
export function createScene(
  host: HTMLElement,
  level: Level,
  biome: Biome,
  getInput: () => SceneInput,
  initial: { variant: FuzzyVariant; outfit?: Outfit },
  opts: { calm: boolean; onFail: () => void },
): SceneApi {
  const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 720;
  const weak = coarse || (navigator.hardwareConcurrency ?? 8) <= 4;
  const quality: Quality = { shadows: true, shadowSize: weak ? 1024 : 2048, particles: weak ? 24 : 56, lowPower: weak };

  const renderer = new THREE.WebGLRenderer({ antialias: !weak || window.devicePixelRatio < 2, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = biome.night ? 1.0 : 1.05;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Para medir el rendimiento desde las pruebas: llamadas de dibujo, triángulos, texturas…
  (window as unknown as { __cd3d?: unknown }).__cd3d = { info: renderer.info };
  const canvas = renderer.domElement;
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none";
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const bg = skyTexture(biome);
  scene.background = bg;
  scene.fog = new THREE.Fog(biome.sky[2], 38, 110);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 300);
  const world = buildWorld(level, biome, quality);
  scene.add(world.group);

  // Luz: cielo/suelo, sol cálido con sombras suaves y un contraluz frío que da volumen
  scene.add(new THREE.HemisphereLight(biome.hemiSky, biome.hemiGround, biome.night ? 0.8 : 0.78));
  const sun = new THREE.DirectionalLight(biome.sun, biome.sunPower);
  const cx = (world.bounds.minX + world.bounds.maxX) / 2;
  const cz = (world.bounds.minZ + world.bounds.maxZ) / 2;
  const sx = world.bounds.maxX - world.bounds.minX;
  const sz = world.bounds.maxZ - world.bounds.minZ;
  sun.position.set(cx + 6, 11, cz + 5);
  sun.target.position.set(cx, 0, cz);
  sun.castShadow = quality.shadows;
  sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  const half = Math.max(sx, sz) / 2 + 3;
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 40 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(biome.night ? "#ff9af0" : "#9fd6ff", 0.55);
  rim.position.set(cx - 6, 6, cz - 7);
  scene.add(rim);

  // Robot
  let robot: Robot = createRobot(initial.variant, initial.outfit);
  robot.root.traverse((o) => ((o as THREE.Mesh).isMesh && ((o as THREE.Mesh).receiveShadow = false)));
  robot.root.scale.setScalar(ROBOT_SCALE);
  scene.add(robot.root);
  const sync0 = getInput();
  const s0 = sync0.snapshots[Math.min(sync0.index, sync0.snapshots.length - 1)];
  const start = world.cell(s0.x, s0.y);
  const pos = start.clone();
  let yaw = YAW[s0.dir];

  function fit() {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Distancia para que toda la isla (con su roca, árboles y hito) entre en pantalla, sea vertical u horizontal
    const th = Math.tan((FOV * Math.PI) / 360);
    const needV = (sz * Math.sin(ELEV) + 3.2 * Math.cos(ELEV)) / (2 * th);
    const needH = (sx * 1.1) / (2 * th * camera.aspect);
    const d = Math.max(needV, needH) * 1.1;
    camera.userData.d = d;
    camera.updateProjectionMatrix();
  }
  fit();

  const ro = new ResizeObserver(fit);
  ro.observe(host);

  let running = true;
  let raf = 0;
  let last = performance.now();
  let t = 0;
  let lastIdx = -2;
  let lastSnaps: Snapshot[] | null = null;
  let kind: "none" | "move" | "turn" | "bump" = "none";
  let tChange = 0;
  let mood: Mood = "idle";
  robot.setMood("idle");
  const target = new THREE.Vector3();

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (!running) {
      last = now;
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;

    const inp = getInput();
    const snaps = inp.snapshots;
    const i = Math.min(inp.index, snaps.length - 1);
    const cur = snaps[i];
    const prev = i > 0 ? snaps[i - 1] : undefined;
    if (i !== lastIdx || snaps !== lastSnaps) {
      const moved = !!prev && (prev.x !== cur.x || prev.y !== cur.y);
      kind = cur.bump ? "bump" : moved ? "move" : prev && prev.dir !== cur.dir ? "turn" : "none";
      tChange = t;
      lastIdx = i;
      lastSnaps = snaps;
      const taken = new Set<string>();
      for (let k = 0; k <= i; k++) taken.add(`${snaps[k].x},${snaps[k].y}`);
      world.setTaken(taken);
    }

    // movimiento suave hacia la casilla del Snapshot actual
    target.copy(world.cell(cur.x, cur.y));
    const kPos = 1 - Math.exp(-dt * 15);
    pos.x += (target.x - pos.x) * kPos;
    pos.z += (target.z - pos.z) * kPos;
    pos.y = target.y;
    let dy = YAW[cur.dir] - yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    yaw += dy * (1 - Math.exp(-dt * 13));

    const phase = t - tChange;
    let hop = 0;
    let squash = 0;
    let roll = 0;
    let pitch = 0;
    let shake = 0;
    if (kind === "move" && phase < 0.34) {
      const u = phase / 0.34;
      hop = Math.sin(Math.PI * u) * 0.3;
      squash = Math.cos(Math.PI * 2 * u) * -0.07;
    } else if (kind === "turn" && phase < 0.32) {
      const u = phase / 0.32;
      hop = Math.sin(Math.PI * u) * 0.1;
      roll = Math.sin(Math.PI * u) * 0.14 * Math.sign(dy || 1);
    } else if (kind === "bump") {
      shake = Math.sin(phase * 70) * 0.05 * Math.exp(-phase * 6);
      pitch = -0.22 * Math.exp(-phase * 4);
    }
    let arms = 0;
    if (inp.celebrate) {
      hop = Math.abs(Math.sin(t * 6)) * 0.24;
      arms = 1;
    }
    const idle = !opts.calm ? Math.sin(t * 2.2) * 0.012 : 0;
    robot.root.position.set(pos.x, pos.y + hop + idle, pos.z);
    robot.root.rotation.y = yaw;
    robot.inner.position.x = shake;
    robot.inner.rotation.set(pitch, 0, roll);
    robot.inner.scale.set(1 - squash * 0.6, 1 + squash, 1 - squash * 0.6);
    const wantMood: Mood = cur.bump ? "bump" : inp.celebrate ? "happy" : "idle";
    if (wantMood !== mood) {
      mood = wantMood;
      robot.setMood(mood);
    }
    robot.pose(arms, t % 3.4 < 0.12);

    world.update(t, dt, opts.calm);

    // cámara en perspectiva, con un balanceo mínimo que da sensación de mundo vivo
    const d = camera.userData.d as number;
    const az = opts.calm ? 0 : Math.sin(t * 0.25) * 0.025;
    camera.position.set(cx + Math.sin(az) * d * Math.cos(ELEV), 0.3 + d * Math.sin(ELEV), cz + 0.3 + Math.cos(az) * d * Math.cos(ELEV));
    camera.lookAt(cx, 0.35, cz + 0.15);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  // Pausa cuando no se ve (otra pestaña o fuera de pantalla): no gasta batería
  const io = new IntersectionObserver((e) => {
    running = e[0]?.isIntersecting ?? true;
  });
  io.observe(host);
  const onVis = () => {
    running = !document.hidden;
  };
  document.addEventListener("visibilitychange", onVis);
  const onLost = (e: Event) => {
    e.preventDefault();
    opts.onFail();
  };
  canvas.addEventListener("webglcontextlost", onLost);

  return {
    setRobot(variant, outfit) {
      scene.remove(robot.root);
      robot.dispose();
      robot = createRobot(variant, outfit);
      robot.root.scale.setScalar(ROBOT_SCALE);
      scene.add(robot.root);
      mood = "idle";
      robot.setMood("idle");
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost);
      world.dispose();
      robot.dispose();
      bg.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
