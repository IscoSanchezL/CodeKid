import { cloudTexture as cloudTex } from "./cloud-tex";
import * as THREE from "three";
import type { Look } from "@/avatar/look";
import { createFuzzy3D, type Fuzzy3D } from "@/components/avatar3d/fuzzy3d";
import { biomeFor, type Biome } from "./biomes";
import {
  ISLAND_COUNT,
  ISLAND_SCALE as S,
  segmentStates,
  shapeLevel,
  stonePoints,
  tallLayout,
  wideLayout,
  type IslandStatus,
  type SegState,
} from "./archipelago-layout";
import { col, mix, paint, prep, put, merge, still, slab } from "./geo";
type Mood = "idle" | "happy" | "bump";
import { buildWorld, starGeometry, type Quality, type World } from "./world";
import { decorateWorld, type Composed } from "./world-compose";

export type ArchApi = {
  /** Estado de cada isla y mundo actual (número de nivel, 1–10) según el progreso real. */
  setStates: (states: IslandStatus[], current: number | null) => void;
  /** Cambia el aspecto del personaje (lo que el estudiante tiene equipado) sin rehacer el mapa. */
  setLook: (look: Look) => void;
  /** Modo oscuro de la plataforma: el archipiélago pasa a la noche. */
  setNight: (on: boolean) => void;
  /** Etiquetas HTML (una por isla) que siguen a su isla en pantalla. */
  setLabels: (els: (HTMLElement | null)[] | null) => void;
  setBubble: (el: HTMLElement | null) => void;
  setHover: (i: number | null) => void;
  /** El robot viaja por la ruta de un mundo a otro (de 0 a 9) y se celebra al llegar. */
  travel: (from: number, to: number) => void;
  /** Fiesta en una isla (sin viaje). */
  cheer: (i: number) => void;
  /** El robot salta hasta la isla i; se resuelve al aterrizar. */
  select: (i: number) => Promise<void>;
  dispose: () => void;
};

type Opts = {
  calm: boolean;
  tall: boolean;
  onFail: () => void;
  onPick: (i: number) => void;
  onHover: (i: number | null) => void;
  onArrive: (i: number) => void;
  night: boolean;
};

const SKY: [string, string, string] = ["#2f86ec", "#7cc8ff", "#dff3ff"];

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = false) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const glowTex = () =>
  canvasTex(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.4, "rgba(255,255,255,0.5)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
const sparkTex = () =>
  canvasTex(64, 64, (c) => {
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
  });
const fallTex = () =>
  canvasTex(
    64,
    256,
    (c) => {
      let s = 5;
      const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 26; i++) {
        c.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.55})`;
        c.fillRect(r() * 60, r() * 256, 2 + r() * 4, 30 + r() * 90);
      }
    },
    true,
  );

type Isl = {
  i: number;
  biome: Biome;
  pivot: THREE.Group;
  inner: THREE.Group;
  world: World | null;
  base: THREE.Vector3;
  appear: number;
  status: IslandStatus;
  hover: number;
  rx: number;
  rz: number;
  spot: THREE.Vector3;
  ph: number;
  deco: { beam: THREE.Mesh; arrow: THREE.Mesh; star: THREE.Group; lock: THREE.Group; fog: THREE.Group; ring: THREE.Mesh; hov: THREE.Mesh };
  falls: THREE.Mesh | null;
  hero?: Composed;
  detail?: "map" | "lite";
};

/**
 * Archipiélago de diez mundos flotantes. Cada isla es la del bioma de su mundo (la misma tubería 3D de los retos) y se une
 * a la siguiente con piedras flotantes. No decide nada: dibuja los estados que le pasa la pantalla (progreso real).
 */
export function createArchipelago(host: HTMLElement, init: { look: Look }, opts: Opts): ArchApi {
  const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 720;
  const weak = coarse || (navigator.hardwareConcurrency ?? 8) <= 4;
  const quality: Quality = { shadows: true, shadowSize: weak ? 1024 : 2048, particles: 0, lowPower: weak, lite: true };
  const layout = opts.tall ? tallLayout() : wideLayout();
  const ELEV = (layout.elev * Math.PI) / 180;

  const renderer = new THREE.WebGLRenderer({ antialias: !weak || window.devicePixelRatio < 2, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  // Calidad baja (móviles y tabletas táctiles): sin sombras proyectadas; el resto mantiene la escena completa.
  renderer.shadowMap.enabled = !coarse;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // En equipos modestos las sombras se refrescan 4 veces por segundo (las islas casi no se mueven): ahorra más de un tercio del coste de dibujo.
  renderer.shadowMap.autoUpdate = !weak;
  let shadowClock = 1;
  (window as unknown as { __cd3d?: unknown }).__cd3d = { info: renderer.info };
  const canvas = renderer.domElement;
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const bgCv = document.createElement("canvas");
  bgCv.width = 8;
  bgCv.height = 256;
  const bgTex = new THREE.CanvasTexture(bgCv);
  bgTex.colorSpace = THREE.SRGBColorSpace;
  let horizon = "#fff1d6";
  const drawSky = (c: [string, string, string]) => {
    const x = bgCv.getContext("2d")!;
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, c[0]);
    g.addColorStop(0.38, c[1]);
    g.addColorStop(0.78, c[2]);
    g.addColorStop(1, horizon);
    x.fillStyle = g;
    x.fillRect(0, 0, 8, 256);
    bgTex.needsUpdate = true;
  };
  drawSky(SKY);
  scene.background = bgTex;
  scene.fog = new THREE.Fog(SKY[2], 46, 150);
  const camera = new THREE.PerspectiveCamera(layout.fov, 1, 0.1, 400);

  // Extensión de la composición
  const P = layout.pos;
  const minX = Math.min(...P.map((p) => p[0])) - 3.6;
  const maxX = Math.max(...P.map((p) => p[0])) + 3.6;
  const minZ = Math.min(...P.map((p) => p[2])) - 2.6;
  const maxZ = Math.max(...P.map((p) => p[2])) + 4.2;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const cy = P.reduce((n, p) => n + p[1], 0) / P.length;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  const hemi = new THREE.HemisphereLight("#cfeeff", "#a9d27f", 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight("#fff1d2", 2.5);
  sun.position.set(cx + 10, 22, cz + 9);
  sun.target.position.set(cx, 0, cz);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  const hx = spanX / 2 + 3;
  const hz = spanZ / 2 + 5;
  Object.assign(sun.shadow.camera, { left: -Math.max(hx, hz), right: Math.max(hx, hz), top: Math.max(hx, hz), bottom: -Math.max(hx, hz), near: 1, far: 70 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  const rim = new THREE.DirectionalLight("#9fd6ff", 0.5);
  rim.position.set(cx - 12, 9, cz - 14);
  scene.add(sun, sun.target, rim);

  const glow = glowTex();
  const spark = sparkTex();
  const disposables: { dispose: () => void }[] = [bgTex, glow, spark];
  const track = <T extends { dispose: () => void }>(o: T) => (disposables.push(o), o);

  // ── Cielo vivo: sol, mar de nubes, nubes que pasan, montañas lejanas, globos y motas de luz ───────
  const sunSprite = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: glow, color: "#fff2c0", transparent: true, opacity: 0.9, depthWrite: false, fog: false })));
  sunSprite.scale.setScalar(38);
  sunSprite.position.set(cx + 34, 30, cz - 90);
  scene.add(sunSprite);
  const starPos = new Float32Array(260 * 3);
  for (let k = 0; k < 260; k++) {
    const a = Math.random() * Math.PI * 2;
    const el = 0.12 + Math.random() * 0.9;
    const r = 130;
    starPos.set([cx + Math.cos(a) * Math.cos(el) * r, 10 + Math.sin(el) * r * 0.8, cz - 40 - Math.abs(Math.sin(a)) * Math.cos(el) * r], k * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: "#ffffff", size: 1.3, map: spark, transparent: true, opacity: 0.9, depthWrite: false, fog: false, sizeAttenuation: false }));
  (stars.material as THREE.PointsMaterial).size = 7;
  stars.frustumCulled = false;
  stars.visible = false;
  scene.add(stars);
  disposables.push(starGeo, stars.material as THREE.Material);
  function setNightNow(on: boolean) {
    horizon = on ? "#8fa0f0" : "#fff1d6";
    drawSky(on ? ["#0d1a5c", "#2342a8", "#5a7be0"] : SKY);
    (scene.fog as THREE.Fog).color.set(on ? "#5a7be0" : SKY[2]);
    hemi.color.set(on ? "#b4c4ff" : "#cfeeff");
    hemi.groundColor.set(on ? "#3a4f9a" : "#a9d27f");
    hemi.intensity = on ? 1.0 : 0.85;
    sun.color.set(on ? "#cfd9ff" : "#fff1d2");
    sun.intensity = on ? 1.7 : 2.5;
    rim.color.set(on ? "#7f6bff" : "#9fd6ff");
    rim.intensity = on ? 0.7 : 0.5;
    renderer.toneMappingExposure = on ? 1.12 : 1.05;
    cloudMats.forEach(({ m, base }) => m.color.set(on ? (base === cirrusMat ? "#a9b8f0" : "#b3c0f4") : "#ffffff"));
    fogMat.color.set(on ? "#a3b2ea" : "#ffffff");
    (sunSprite.material as THREE.SpriteMaterial).color.set(on ? "#dbe6ff" : "#fff2c0");
    sunSprite.scale.setScalar(on ? 22 : 38);
    stars.visible = on;
    (motes.material as THREE.PointsMaterial).color.set(on ? "#ffe9a8" : "#fff6c4");
  }

  const puffGeo = track(new THREE.IcosahedronGeometry(1, 2));
  {
    const nrm = puffGeo.attributes.normal as THREE.BufferAttribute;
    const arr = new Float32Array(nrm.count * 3);
    const hi = col("#ffffff");
    const lo = col("#b4cdee");
    const cc = new THREE.Color();
    for (let k = 0; k < nrm.count; k++) {
      const u = Math.min(1, Math.max(0, nrm.getY(k) * 0.55 + 0.5));
      cc.copy(lo).lerp(hi, u * u * (3 - 2 * u));
      arr.set([cc.r, cc.g, cc.b], k * 3);
    }
    puffGeo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  }
  // nubes esponjosas: sprites con textura pintada (3 formas distintas) en capas de profundidad
  const cloudTexs = [cloudTex(7), cloudTex(23), cloudTex(41)];
  cloudTexs.forEach((t) => disposables.push(t));
  const cloudMat = track(new THREE.SpriteMaterial({ map: cloudTexs[0], transparent: true, opacity: 1, depthWrite: false, fog: false, toneMapped: false }));
  const cirrusMat = track(new THREE.SpriteMaterial({ map: cloudTexs[1], transparent: true, opacity: 0.34, depthWrite: false, fog: false, toneMapped: false }));
  const mkCloud = (k: number, w: number, opacity: number, base: THREE.SpriteMaterial) => {
    const m = base.clone();
    m.map = cloudTexs[k % 3];
    m.opacity = opacity;
    disposables.push(m);
    cloudMats.push({ m, base });
    const sp = new THREE.Sprite(m);
    sp.scale.set(w, w * 0.5, 1);
    return sp;
  };
  const cloudMats: { m: THREE.SpriteMaterial; base: THREE.SpriteMaterial }[] = [];
  let seed = 11;
  const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // mar de nubes bajo las islas
  const nSea = weak ? 14 : 26;
  for (let k = 0; k < nSea; k++) {
    const sp = mkCloud(k, 8 + R() * 10, 0.55 + R() * 0.25, cloudMat);
    sp.position.set(cx + (R() - 0.5) * (spanX + 70), -13 + R() * 3.5, cz + (R() - 0.5) * (spanZ + 80));
    scene.add(sp);
  }
  // velos altos, casi transparentes, al fondo
  for (let k = 0; k < (weak ? 3 : 6); k++) {
    const sp = mkCloud(k + 1, 34 + R() * 26, 0.2 + R() * 0.14, cirrusMat);
    sp.scale.y *= 0.4;
    sp.position.set(cx + (R() - 0.5) * (spanX + 120), 20 + R() * 16, cz - spanZ / 2 - 50 - R() * 30);
    scene.add(sp);
  }

  // nubes que pasan, a distintos ritmos y alturas
  const clouds: { g: THREE.Object3D; v: number; x0: number }[] = [];
  const nClouds = weak ? 8 : 16;
  for (let k = 0; k < nClouds; k++) {
    const far = k % 3 === 0;
    const up = k % 2 === 0;
    const sp = mkCloud(k, far ? 11 + R() * 7 : 5 + R() * 5, far ? 0.85 : 0.97, cloudMat);
    const x0 = cx + (R() - 0.5) * (spanX + 40);
    sp.position.set(x0, up ? 4 + R() * 9 : -9 + R() * 3, far ? cz - spanZ / 2 - 30 - R() * 14 : up ? cz - spanZ / 2 - 12 - R() * 10 : cz + (R() - 0.5) * (spanZ + 20));
    scene.add(sp);
    clouds.push({ g: sp, v: (far ? 0.12 : 0.3) + R() * 0.35, x0 });
  }

  // montañas lejanas azuladas (profundidad)
  {
    const peaks: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 0; k++) {
      const x = cx + (k / 15 - 0.5) * (spanX + 90) + (R() - 0.5) * 8;
      const z = cz - spanZ / 2 - 40 - R() * 30;
      const h = 9 + R() * 11;
      const r = 5 + R() * 6;
      const g = prep(new THREE.ConeGeometry(r, h, 7, 3));
      paint(g, mix("#9bb4ee", SKY[2], 0.55), "#b3c8f4", { ao: 0, facet: 0.08, seed: k });
      still(g);
      put(g, { x, y: -17 + h / 2, z, ry: R() * 3 });
      peaks.push(g);
      if (h > 99) {
        const cap = prep(new THREE.ConeGeometry(r * 0.38, h * 0.34, 7, 2));
        paint(cap, "#ffffff", "#ffffff", { ao: 0 });
        still(cap);
        put(cap, { x, y: -13 + h * 0.84, z, ry: R() * 3 });
        peaks.push(cap);
      }
    }
    const mg = merge(peaks);
    if (mg) scene.add(new THREE.Mesh(track(mg), track(new THREE.MeshBasicMaterial({ vertexColors: true }))));
  }

  // globos aerostáticos
  const balloons: { g: THREE.Group; x0: number; sp: number; y: number; z0: number; flame: THREE.Sprite; ph: number }[] = [];
  {
    const prof: THREE.Vector2[] = [];
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12) * Math.PI;
      prof.push(new THREE.Vector2(Math.sin(a) * 0.62 * (k > 9 ? 0.78 : 1), -Math.cos(a) * 0.72 + 0.1));
    }
    const env = new THREE.LatheGeometry(prof, 16);
    const pal = ["#ff5d5d", "#ffd23f", "#4fb8ff", "#fff3d6"].map((c) => col(c));
    {
      const pos = env.attributes.position as THREE.BufferAttribute;
      const arr = new Float32Array(pos.count * 3);
      for (let k = 0; k < pos.count; k++) {
        const ang = Math.atan2(pos.getZ(k), pos.getX(k));
        const sector = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 8) % pal.length;
        const c = pal[sector];
        const shade = 0.72 + 0.28 * Math.min(1, Math.max(0, pos.getY(k) * 0.9 + 0.6));
        arr.set([c.r * shade, c.g * shade, c.b * shade], k * 3);
      }
      env.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    }
    env.computeVertexNormals();
    track(env);
    const envMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
    const basketG = track(prep(paint(new THREE.BoxGeometry(0.26, 0.2, 0.26), "#6b4426", "#a8774a", { ao: 0.2 })));
    const basketMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    const ropeMat = track(new THREE.MeshBasicMaterial({ color: "#6b4426" }));
    const ropeG = track(new THREE.CylinderGeometry(0.008, 0.008, 0.62, 4));
    const flameMat = track(new THREE.SpriteMaterial({ map: glow, color: "#ffb347", transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    for (let k = 0; k < 3; k++) {
      const g = new THREE.Group();
      const e = new THREE.Mesh(env, envMat);
      e.position.y = 1.0;
      e.castShadow = true;
      const b = new THREE.Mesh(basketG, basketMat);
      b.position.y = -0.1;
      g.add(e, b);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const rope = new THREE.Mesh(ropeG, ropeMat);
        rope.position.set(sx * 0.07, 0.22, sz * 0.07);
        rope.rotation.set(sz * 0.12, 0, -sx * 0.12);
        g.add(rope);
      }
      const flame = new THREE.Sprite(flameMat);
      flame.position.y = 0.2;
      flame.scale.setScalar(0.34);
      g.add(flame);
      g.scale.setScalar((opts.tall ? 1.1 : 1.35) * (1 - k * 0.14));
      scene.add(g);
      balloons.push({ g, flame, ph: k * 1.7, x0: k * ((spanX + 20) / 3) + R() * 6, sp: 0.8 + k * 0.45, y: 2.4 + k * 1.7 + (opts.tall ? 3 : 0), z0: cz - 9 - k * 3.5 });
    }
  }

  // bandadas de pájaros (de día) y estrellas fugaces (de noche)
  const flocks: { g: THREE.Group; wings: [THREE.Mesh, THREE.Mesh][]; x0: number; sp: number; y: number; z: number }[] = [];
  const shooters: { s: THREE.Sprite; t0: number; every: number; y: number; z: number }[] = [];
  {
    const wg = track(new THREE.BufferGeometry());
    wg.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.18, 0, 0.95, -0.34, 0, 0.12]), 3));
    wg.computeVertexNormals();
    const bm = track(new THREE.MeshBasicMaterial({ color: "#1d2b5e", side: THREE.DoubleSide, fog: false }));
    for (let f = 0; f < (weak ? 2 : 3); f++) {
      const g = new THREE.Group();
      const wings: [THREE.Mesh, THREE.Mesh][] = [];
      const n = 5 + (f % 3) * 2;
      for (let q = 0; q < n; q++) {
        const b = new THREE.Group();
        const r = new THREE.Mesh(wg, bm);
        const l = new THREE.Mesh(wg, bm);
        l.scale.z = -1;
        b.add(r, l);
        const row = Math.ceil(q / 2);
        b.position.set(-row * 1.1, (q % 2 ? 1 : -1) * row * 0.12, (q % 2 ? 1 : -1) * row * 0.9);
        b.scale.setScalar(0.55);
        g.add(b);
        wings.push([r, l]);
      }
      scene.add(g);
      flocks.push({ g, wings, x0: R() * 90, sp: 2.2 + f * 0.7, y: 3 + f * 1.5, z: cz - spanZ / 2 - 2 - f * 4 });
    }
    const streak = track(new THREE.SpriteMaterial({ map: glow, color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, rotation: -0.5 }));
    for (let k = 0; k < 2; k++) {
      const m = streak.clone();
      disposables.push(m);
      const sp = new THREE.Sprite(m);
      sp.scale.set(9, 0.45, 1);
      sp.visible = false;
      scene.add(sp);
      shooters.push({ s: sp, t0: k * 4.5, every: 8 + k * 3, y: 22 + k * 6, z: cz - spanZ / 2 - 40 });
    }
  }

  // destellos que centellean sobre el mar de nubes
  const nGl = weak ? 50 : 110;
  const glPos = new Float32Array(nGl * 3);
  const glCol = new Float32Array(nGl * 3);
  const glSeed = new Float32Array(nGl * 2);
  for (let k = 0; k < nGl; k++) {
    glPos.set([cx + (R() - 0.5) * (spanX + 50), -10.2 + R() * 1.4, cz + (R() - 0.5) * (spanZ + 50)], k * 3);
    glSeed.set([R() * 6.28, 1.2 + R() * 2.4], k * 2);
  }
  const glGeo = track(new THREE.BufferGeometry());
  glGeo.setAttribute("position", new THREE.BufferAttribute(glPos, 3));
  glGeo.setAttribute("color", new THREE.BufferAttribute(glCol, 3));
  const glints = new THREE.Points(glGeo, track(new THREE.PointsMaterial({ size: 0.9, map: spark, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
  glints.frustumCulled = false;
  scene.add(glints);
  const glintTint = new THREE.Color("#fff3c8");

  const nMotes = weak ? 50 : 100;
  const mPos = new Float32Array(nMotes * 3);
  const mSeed = new Float32Array(nMotes * 3);
  for (let k = 0; k < nMotes; k++) {
    mPos.set([cx + (R() - 0.5) * (spanX + 10), -2 + R() * 12, cz + (R() - 0.5) * (spanZ + 8)], k * 3);
    mSeed.set([R(), R(), R()], k * 3);
  }
  const mGeo = track(new THREE.BufferGeometry());
  mGeo.setAttribute("position", new THREE.BufferAttribute(mPos, 3));
  const motes = new THREE.Points(mGeo, track(new THREE.PointsMaterial({ color: "#fff6c4", size: 0.16, map: glow, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })));
  motes.frustumCulled = false;
  scene.add(motes);

  // ── Islas ──────────────────────────────────────────────────────────────────────────────────────
  const islands: Isl[] = [];
  const hitMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const hitG = track(new THREE.CylinderGeometry(1, 1, 3.4, 12));
  const arrowG = track(new THREE.ConeGeometry(0.34, 0.7, 10));
  const arrowMat = track(new THREE.MeshBasicMaterial({ color: "#22e08a" }));
  const beamG = track(new THREE.CylinderGeometry(0.45, 0.8, 4.6, 24, 1, true));
  const beamMat = track(new THREE.MeshBasicMaterial({ color: "#5dffb0", transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const ringG = track(new THREE.RingGeometry(0.9, 1, 48));
  ringG.rotateX(-Math.PI / 2);
  const ringMat = track(new THREE.MeshBasicMaterial({ color: "#5dffb0", transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const hovMat = track(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const starG = track(starGeometry(0.34, 0.16, 0.12));
  const starMat = track(new THREE.MeshStandardMaterial({ color: "#ffc524", roughness: 0.28, metalness: 0.35, emissive: "#ff9a00", emissiveIntensity: 0.55 }));
  const haloMat = track(new THREE.SpriteMaterial({ map: glow, color: "#ffd75a", transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  const lockBodyG = track(prep(paint(new THREE.BoxGeometry(0.62, 0.5, 0.3), "#4b5563", "#b6bfce", { ao: 0.2 })));
  const lockArcG = track(new THREE.TorusGeometry(0.19, 0.055, 8, 16, Math.PI));
  const lockMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 }));
  const lockArcMat = track(new THREE.MeshStandardMaterial({ color: "#c3cad8", roughness: 0.4, metalness: 0.6 }));
  const fogMat = track(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, toneMapped: false, depthWrite: false }));
  const waterTex = track(fallTex());

  const gray = new THREE.Color("#7f8aa4");

  function makeIsland(i: number): Isl {
    const biome = biomeFor(i + 1);
    const pivot = new THREE.Group();
    const inner = new THREE.Group();
    pivot.add(inner);
    const base = new THREE.Vector3(P[i][0], P[i][1], P[i][2]);
    pivot.position.copy(base);
    pivot.scale.setScalar(0.001);
    scene.add(pivot);
    const deco = new THREE.Group();
    pivot.add(deco);
    const beam = new THREE.Mesh(beamG, beamMat);
    beam.position.y = 3.6;
    const arrow = new THREE.Mesh(arrowG, arrowMat);
    arrow.rotation.x = Math.PI;
    const star = new THREE.Group();
    const sm = new THREE.Mesh(starG, starMat);
    sm.castShadow = true;
    const sh = new THREE.Sprite(haloMat);
    sh.scale.setScalar(1.5);
    star.add(sm, sh);
    const lock = new THREE.Group();
    const lb = new THREE.Mesh(lockBodyG, lockMat);
    const la = new THREE.Mesh(lockArcG, lockArcMat);
    la.position.y = 0.25;
    lock.add(lb, la);
    const fog = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Mesh(puffGeo, fogMat);
      const rr = 0.55 + (k % 2) * 0.25;
      p.position.set((k - 1.5) * 1.0, 0.1 + (k % 2) * 0.2, (k % 3) * 0.4 - 0.3);
      p.scale.set(rr * 1.3, rr * 0.7, rr);
      fog.add(p);
    }
    const ring = new THREE.Mesh(ringG, ringMat);
    const hov = new THREE.Mesh(ringG, hovMat);
    const hit = new THREE.Mesh(hitG, hitMat);
    hit.userData.island = i;
    hit.position.y = 1.2;
    deco.add(beam, arrow, star, lock, fog, ring, hov, hit);
    beam.visible = arrow.visible = star.visible = lock.visible = fog.visible = ring.visible = false;
    return { i, biome, pivot, inner, world: null, base, appear: 0, status: "locked", hover: 0, rx: 2, rz: 1.6, spot: new THREE.Vector3(), ph: R() * 6, deco: { beam, arrow, star, lock, fog, ring, hov }, falls: null };
  }

  function tintIsland(isl: Isl) {
    if (!isl.world) return;
    const locked = isl.status === "locked";
    isl.world.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const sm = m as THREE.MeshStandardMaterial;
        if (!sm.color || (m as THREE.MeshBasicMaterial).isMeshBasicMaterial) continue;
        if (!sm.userData.c0) {
          sm.userData.c0 = sm.color.clone();
          sm.userData.e0 = sm.emissiveIntensity ?? 0;
        }
        sm.color.copy(sm.userData.c0 as THREE.Color);
        if (locked) sm.color.lerp(gray, 0.52).multiplyScalar(0.92);
        if (sm.emissive) sm.emissiveIntensity = locked ? (sm.userData.e0 as number) * 0.25 : (sm.userData.e0 as number);
      }
    });
  }

  // Nivel de detalle de la decoración: los mundos bloqueados (velados) llevan lo esencial; en equipos modestos solo el
  // mundo actual lleva la decoración completa. Al desbloquear o avanzar se reconstruye con más detalle.
  function desiredDetail(isl: Isl): "map" | "lite" {
    if (isl.status === "locked") return "lite";
    if (weak) return isl.status === "current" ? "map" : "lite";
    return "map";
  }
  function setDecor(isl: Isl, detail: "map" | "lite") {
    if (!isl.world || isl.detail === detail) return;
    if (isl.hero) {
      isl.world.group.remove(isl.hero.group);
      isl.hero.dispose();
    }
    isl.detail = detail;
    isl.hero = decorateWorld(isl.i, isl.world, isl.biome, quality, detail);
    isl.world.group.add(isl.hero.group);
    const me = isl.hero;
    me.ready.then(() => isl.hero === me && tintIsland(isl));
  }

  let built = 0;
  function buildNext() {
    const i = built++;
    const isl = makeIsland(i);
    islands.push(isl);
    const biome = isl.biome;
    const lvl = shapeLevel(i);
    // Composición definitiva de cada mundo con modelos reales (meseta, agua, arquitectura y vegetación propias)
    const world = buildWorld(lvl, biome, { ...quality, density: weak ? 0.35 : 0.5 });
    isl.world = world;
    setDecor(isl, desiredDetail(isl));
    const b = world.bounds;
    const wcx = (b.minX + b.maxX) / 2;
    const wcz = (b.minZ + b.maxZ) / 2;
    // el mundo 1 es más ancho y rico: se reduce un poco para que ocupe el mismo hueco del archipiélago
    const SC = S * 0.82; // islas anchas y ricas: se reducen un poco para ocupar su hueco
    world.group.scale.setScalar(SC);
    world.group.position.set(-wcx * SC, 0, -wcz * SC);
    isl.inner.add(world.group);
    isl.rx = ((b.maxX - b.minX) / 2) * SC * 0.9;
    isl.rz = ((b.maxZ - b.minZ) / 2) * SC * 0.9;
    // salida (casilla S): donde espera el robot
    const row = lvl.rows.findIndex((r) => r.includes("S"));
    const sc = world.cell(lvl.rows[row].indexOf("S"), row);
    isl.spot.set((sc.x - wcx) * SC, sc.y * SC + 0.02, (sc.z - wcz) * SC);
    // marcadores a la medida de la isla
    const d = isl.deco;
    (d.ring as THREE.Mesh).scale.set(isl.rx * 1.12, 1, isl.rz * 1.12);
    (d.ring as THREE.Mesh).position.y = 0.05;
    d.hov.scale.set(isl.rx * 1.25, 1, isl.rz * 1.25);
    d.hov.position.y = 0.04;
    d.beam.position.set(0, 2.3, 0);
    d.fog.position.set(0, 0.35, 0.5);
    d.lock.position.set(0, 1.9, 0);
    const hit = d.beam.parent!.children.find((c) => c.userData.island === i) as THREE.Mesh;
    hit.scale.set(Math.max(isl.rx, isl.rz) * 1.0, 1, Math.max(isl.rx, isl.rz) * 1.0);
    // cascada por el borde de delante (a un lado para no tapar la etiqueta)
    const wantX = (i % 2 === 0 ? -1 : 1) * 0.55 * ((b.maxX - b.minX) / 2) + wcx;
    const edge = world.edge
      .filter((e) => e.nz > 0.45)
      .sort((p, q) => Math.abs(p.x - wantX) - Math.abs(q.x - wantX))[0];
    if (edge) {
      const lava = biome.id === "volcan";
      const water = lava ? "#ff7a2a" : biome.id === "galaxia" ? "#c9a8ff" : biome.id === "hielo" ? "#e6fbff" : biome.pond ? mix(biome.pond, "#ffffff", 0.55) : "#e9fbff";
      const mat = new THREE.MeshBasicMaterial({ map: waterTex, color: water, transparent: true, opacity: lava ? 0.95 : 0.9, side: THREE.DoubleSide, depthWrite: false });
      track(mat);
      const g = new THREE.PlaneGeometry(0.5, 9);
      track(g);
      const fall = new THREE.Mesh(g, mat);
      fall.position.set(edge.x + edge.nx * 0.02, edge.y - 4.3, edge.z + edge.nz * 0.02);
      fall.rotation.y = Math.atan2(edge.nx, edge.nz);
      world.group.add(fall);
      const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: lava ? "#ffb070" : "#ffffff", transparent: true, opacity: 0.75, depthWrite: false }));
      track(mist.material);
      mist.scale.setScalar(3.4);
      mist.position.set(edge.x + edge.nx * 0.3, edge.y - 8.8, edge.z + edge.nz * 0.3);
      world.group.add(mist);
      isl.falls = fall;
    }
    isl.appear = 0.0001;
    world.ready.then(() => tintIsland(isl));
    tintIsland(isl);
    if (built === ISLAND_COUNT) buildRoute();
    applyAll();
  }

  // ── Ruta: piedras flotantes entre las islas ────────────────────────────────────────────────────
  type Seg = { from: number; to: number; first: number; n: number };
  const segs: Seg[] = [];
  let stones: THREE.InstancedMesh | null = null;
  let stonePos: THREE.Vector3[] = [];
  let glowPts: THREE.Points | null = null;
  let glowCol: Float32Array | null = null;
  let segState: SegState[] = [];
  const stoneG = track(prep(paint(slab(0.46, 0.46, 0.1, 0.12, 0.03), "#ffffff", "#ffffff", { ao: 0.18, facet: 0 })));
  const stoneMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05 }));
  const stoneCols: Record<SegState, THREE.Color> = { done: col("#ffe08a"), next: col("#8affc4"), locked: col("#8a93a8") };

  function buildRoute() {
    const list: THREE.Vector3[] = [];
    for (let i = 0; i < ISLAND_COUNT - 1; i++) {
      const a = islands[i];
      const b = islands[i + 1];
      const pts = stonePoints(
        { x: a.base.x, y: a.base.y + 0.17 * S, z: a.base.z, rx: a.rx, rz: a.rz },
        { x: b.base.x, y: b.base.y + 0.17 * S, z: b.base.z, rx: b.rx, rz: b.rz },
      );
      segs.push({ from: i, to: i + 1, first: list.length, n: pts.length });
      pts.forEach((p) => list.push(new THREE.Vector3(p.x, p.y, p.z)));
    }
    stonePos = list;
    stones = new THREE.InstancedMesh(stoneG, stoneMat, list.length);
    stones.castShadow = true;
    stones.receiveShadow = true;
    stones.frustumCulled = false;
    scene.add(stones);
    const g = track(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(list.length * 3), 3));
    glowCol = new Float32Array(list.length * 3);
    g.setAttribute("color", new THREE.BufferAttribute(glowCol, 3));
    glowPts = new THREE.Points(g, track(new THREE.PointsMaterial({ size: 1.5, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    glowPts.frustumCulled = false;
    scene.add(glowPts);
    colorStones();
  }

  function colorStones() {
    if (!stones) return;
    segs.forEach((sg, k) => {
      const st = segState[k] ?? "locked";
      for (let q = 0; q < sg.n + 1 && sg.first + q < stonePos.length; q++) stones!.setColorAt(sg.first + q, stoneCols[st]);
    });
    if (stones.instanceColor) stones.instanceColor.needsUpdate = true;
  }

  // ── Efectos de celebración ────────────────────────────────────────────────────────────────────
  let tNow = 0;
  const fx: { update: (t: number, dt: number) => boolean; dispose: () => void }[] = [];
  const shockG = track(new THREE.RingGeometry(0.42, 0.54, 44));
  shockG.rotateX(-Math.PI / 2);
  const pillarG = track(new THREE.CylinderGeometry(0.28, 0.5, 6, 20, 1, true));
  const paperG = track(new THREE.PlaneGeometry(0.2, 0.3));
  let kick = 0;

  function shock(at: THREE.Vector3, color: string, size = 1) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(shockG, mat);
    m.position.copy(at);
    scene.add(m);
    const born = tNow;
    fx.push({
      update(t) {
        const u = (t - born) / 1.1;
        m.scale.setScalar((1 + u * 6) * size);
        mat.opacity = 0.8 * (1 - Math.min(1, u)) ** 2;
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
    m.position.set(at.x, at.y + 3, at.z);
    scene.add(m);
    const born = tNow;
    fx.push({
      update(t) {
        const u = Math.min(1, (t - born) / 1.3);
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
  function paper(at: THREE.Vector3) {
    const n = weak ? 22 : 40;
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(paperG, mat, n);
    mesh.frustumCulled = false;
    const pal = ["#ffc524", "#ff6bd6", "#22d3ee", "#7be8b5", "#ffffff", "#ff7a59"].map((c) => col(c));
    const Pp = new Float32Array(n * 3);
    const V = new Float32Array(n * 3);
    const Rr = new Float32Array(n * 3);
    const Ss = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      Pp.set([at.x, at.y + 0.6, at.z], k * 3);
      const a = R() * Math.PI * 2;
      const sp = 0.8 + R() * 2.2;
      V.set([Math.cos(a) * sp, 4 + R() * 3, Math.sin(a) * sp], k * 3);
      Rr.set([R() * 6, R() * 6, R() * 6], k * 3);
      Ss.set([(R() - 0.5) * 12, (R() - 0.5) * 12, (R() - 0.5) * 12], k * 3);
      mesh.setColorAt(k, pal[k % pal.length]);
    }
    scene.add(mesh);
    const born = tNow;
    const dummy = new THREE.Object3D();
    fx.push({
      update(t, dt) {
        const age = t - born;
        for (let k = 0; k < n; k++) {
          V[k * 3 + 1] -= 7 * dt;
          V[k * 3] *= 0.99;
          V[k * 3 + 2] *= 0.99;
          if (V[k * 3 + 1] < -1.4) V[k * 3 + 1] = -1.4;
          Pp[k * 3] += (V[k * 3] + Math.sin(t * 5 + k) * 0.4) * dt;
          Pp[k * 3 + 1] += V[k * 3 + 1] * dt;
          Pp[k * 3 + 2] += (V[k * 3 + 2] + Math.cos(t * 4 + k) * 0.4) * dt;
          dummy.position.set(Pp[k * 3], Pp[k * 3 + 1], Pp[k * 3 + 2]);
          dummy.rotation.set(Rr[k * 3] + Ss[k * 3] * age, Rr[k * 3 + 1] + Ss[k * 3 + 1] * age, Rr[k * 3 + 2] + Ss[k * 3 + 2] * age);
          dummy.scale.setScalar(Math.max(0.001, Math.min(1, (2.8 - age) / 0.6)));
          dummy.updateMatrix();
          mesh.setMatrixAt(k, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        return age > 2.8;
      },
      dispose() {
        scene.remove(mesh);
        mesh.dispose();
        mat.dispose();
      },
    });
  }
  function burst(at: THREE.Vector3) {
    const n = weak ? 30 : 48;
    const pos = new Float32Array(n * 3);
    const colr = new Float32Array(n * 3);
    const vel = new Float32Array(n * 3);
    const pal = ["#ffc524", "#ff6bd6", "#22d3ee", "#7be8b5", "#ffffff"].map((c) => col(c));
    for (let k = 0; k < n; k++) {
      pos.set([at.x, at.y + 0.6, at.z], k * 3);
      const a = R() * Math.PI * 2;
      const sp = 1.2 + R() * 2.2;
      vel.set([Math.cos(a) * sp, 3 + R() * 2.4, Math.sin(a) * sp], k * 3);
      const c = pal[k % pal.length];
      colr.set([c.r, c.g, c.b], k * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colr, 3));
    const mat = new THREE.PointsMaterial({ size: 0.42, vertexColors: true, map: spark, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    const born = tNow;
    fx.push({
      update(t, dt) {
        const age = t - born;
        for (let k = 0; k < n; k++) {
          vel[k * 3 + 1] -= 8 * dt;
          pos[k * 3] += vel[k * 3] * dt;
          pos[k * 3 + 1] += vel[k * 3 + 1] * dt;
          pos[k * 3 + 2] += vel[k * 3 + 2] * dt;
        }
        (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        mat.opacity = Math.max(0, 1 - age / 1.6);
        return age > 1.6;
      },
      dispose() {
        scene.remove(pts);
        g.dispose();
        mat.dispose();
      },
    });
  }
  function cele(i: number) {
    const isl = islands[i];
    if (!isl) return;
    const at = isl.base.clone().add(new THREE.Vector3(0, 0.3, 0));
    burst(at);
    shock(at.clone().setY(at.y + 0.1), "#ffd75a", Math.max(isl.rx, isl.rz) * 0.9);
    pillar(at, "#ffe58a");
    paper(at);
    kick = Math.max(kick, 1.8);
  }
  const queue: { at: number; fn: () => void }[] = [];

  // ── Robot guía ────────────────────────────────────────────────────────────────────────────────
  // El personaje sale de la fuente única (Look): el mismo Fuzzy 3D de la tienda, con su traje, mochila y mascota.
  const robotRoot = new THREE.Group();
  const robotInner = new THREE.Group();
  robotRoot.add(robotInner);
  let av: Fuzzy3D | null = null;
  let petG: THREE.Group | null = null;
  let gone = false;
  let lookToken = 0;
  const robot = {
    root: robotRoot,
    inner: robotInner,
    setMood: (m: Mood) => av?.setMood(m),
    pose: (a: number, b: boolean) => av?.pose(a, b),
    armsPose: (l: number, r: number) => av?.armsPose(l, r),
    dispose: () => {
      av?.dispose();
      if (petG) scene.remove(petG);
    },
  };
  const ROBOT_S = opts.tall ? 1.15 : 1.45;
  robot.root.scale.setScalar(ROBOT_S);
  robot.root.visible = false;
  scene.add(robot.root);
  const petPos = new THREE.Vector3();
  async function applyLook(look: Look) {
    const my = ++lookToken;
    const next = await createFuzzy3D(look);
    if (gone || my !== lookToken) {
      next.dispose();
      return;
    }
    if (av) {
      robotInner.remove(av.root);
      if (petG) scene.remove(petG);
      av.dispose();
    }
    av = next;
    robotInner.add(next.root);
    petG = next.pet;
    if (petG) {
      petG.scale.setScalar(ROBOT_S * 1.4);
      petPos.copy(robotRoot.position).add(new THREE.Vector3(0.5 * ROBOT_S, 0, 0.3 * ROBOT_S));
      scene.add(petG);
    }
    next.setMood(mood);
  }
  const robotGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: "#8ff3c8", transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  robotGlow.scale.set(1.5, 1.5, 1);
  robotGlow.visible = false;
  scene.add(robotGlow);
  let mood: Mood = "idle";
  let robotIsl = -1;
  const rPos = new THREE.Vector3();
  let wps: THREE.Vector3[] = [];
  let leg = 0;
  let legT = 0;
  let legDur = 0.3;
  let legHop = 0.4;
  let onLand: (() => void) | null = null;
  let cheerStart = -9;
  let cheerUntil = -9;
  let yawCur = 0;

  const worldSpot = (i: number) => islands[i].base.clone().add(islands[i].spot.clone().multiplyScalar(1));
  function homeOf(i: number) {
    return worldSpot(i);
  }

  function startWalk(points: THREE.Vector3[], dur: number, hop: number, done: () => void) {
    wps = points;
    leg = 0;
    legT = 0;
    legDur = dur;
    legHop = hop;
    onLand = done;
  }

  // ── Estado ─────────────────────────────────────────────────────────────────────────────────────
  let states: IslandStatus[] = Array(ISLAND_COUNT).fill("locked");
  let current: number | null = null;
  let hoverIdx: number | null = null;
  let labels: (HTMLElement | null)[] | null = null;
  let bubble: HTMLElement | null = null;

  function applyAll() {
    islands.forEach((isl) => {
      const st = states[isl.i] ?? "locked";
      const changed = isl.status !== st;
      isl.status = st;
      const d = isl.deco;
      d.beam.visible = d.arrow.visible = d.ring.visible = st === "current";
      d.star.visible = st === "done";
      d.lock.visible = d.fog.visible = st === "locked";
      setDecor(isl, desiredDetail(isl));
      if (changed) tintIsland(isl);
      else if (isl.world) tintIsland(isl);
    });
    segState = segmentStates(
      states.map((s) => s !== "locked"),
      current,
    );
    colorStones();
    if (current !== null && islands[current - 1] && robotIsl < 0 && wps.length === 0) {
      robotIsl = current - 1;
      rPos.copy(homeOf(robotIsl));
      robot.root.visible = robotGlow.visible = true;
    }
  }

  // ── Cámara y etiquetas ────────────────────────────────────────────────────────────────────────
  function fit() {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const th = Math.tan((layout.fov * Math.PI) / 360);
    const needV = (spanZ * Math.sin(ELEV) + 6.5 * Math.cos(ELEV)) / (2 * th);
    const needH = (spanX * 1.03) / (2 * th * camera.aspect);
    camera.userData.d = Math.max(needV, needH);
    const fg = scene.fog as THREE.Fog;
    fg.near = (camera.userData.d as number) * 0.95;
    fg.far = (camera.userData.d as number) * 3.2;
    camera.updateProjectionMatrix();
  }
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(host);

  const tmp = new THREE.Vector3();
  function place() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (labels)
      islands.forEach((isl) => {
        const el = labels![isl.i];
        if (!el) return;
        if (opts.tall) {
          // móvil: la etiqueta va al lado de su isla, en el hueco que deja el zigzag
          const side = isl.base.x < 0 ? 1 : -1;
          tmp.set(isl.base.x + side * (isl.rx + 0.1), isl.base.y - 0.2, isl.base.z + 0.2).project(camera);
          el.style.transform = `translate3d(${((tmp.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * h).toFixed(1)}px, 0) translate(${side > 0 ? "0" : "-100%"}, -50%)`;
          return;
        }
        tmp.set(isl.base.x, isl.base.y - 0.5, isl.base.z + isl.rz * 0.92).project(camera);
        el.style.transform = `translate3d(${((tmp.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * h).toFixed(1)}px, 0) translate(-50%, 0)`;
      });
    if (bubble) {
      tmp.set(rPos.x, rPos.y + 1.45 * ROBOT_S, rPos.z).project(camera);
      bubble.style.transform = `translate3d(${((tmp.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * h).toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }

  // ── Puntero ───────────────────────────────────────────────────────────────────────────────────
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let px = 0;
  let py = 0;
  function pick(ev: PointerEvent): number | null {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits: THREE.Object3D[] = [];
    islands.forEach((isl) => isl.deco.beam.parent!.children.forEach((c) => c.userData.island !== undefined && hits.push(c)));
    const res = ray.intersectObjects(hits, false);
    return res.length ? (res[0].object.userData.island as number) : null;
  }
  const onMove = (ev: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    px = ((ev.clientX - r.left) / r.width) * 2 - 1;
    py = ((ev.clientY - r.top) / r.height) * 2 - 1;
    if (ev.pointerType === "touch") return;
    const i = pick(ev);
    const ok = i !== null && states[i] !== "locked";
    canvas.style.cursor = ok ? "pointer" : "";
    const h = ok ? i : null;
    if (h !== hoverIdx) {
      hoverIdx = h;
      opts.onHover(h);
    }
  };
  const onClick = (ev: MouseEvent) => {
    const i = pick(ev as PointerEvent);
    if (i !== null && states[i] !== "locked") opts.onPick(i);
  };
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("click", onClick);

  // ── Bucle ─────────────────────────────────────────────────────────────────────────────────────
  let running = true;
  let raf = 0;
  let last = performance.now();
  const hopWave = (u: number) => Math.sin(Math.PI * u);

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
    const calm = opts.calm;
    if (built < ISLAND_COUNT) buildNext();
    if (weak) {
      shadowClock += dt;
      if (shadowClock > 0.25 || built < ISLAND_COUNT) {
        renderer.shadowMap.needsUpdate = true;
        shadowClock = 0;
      }
    }

    // cielo
    clouds.forEach((c) => {
      if (!calm) c.g.position.x = cx + ((c.x0 - cx + t * c.v + spanX) % (spanX * 2 + 40)) - spanX - 20;
    });
    const W = spanX + 20;
    const night = stars.visible;
    balloons.forEach((b) => {
      const run = calm ? 0 : t * b.sp;
      b.g.position.set(cx + ((b.x0 + run) % W) - W / 2, b.y + Math.sin(t * 0.7 + b.ph) * 0.45, b.z0 + Math.sin(t * 0.2 + b.ph) * 2.5);
      b.g.rotation.z = calm ? 0 : Math.sin(t * 0.8 + b.ph) * 0.07;
      b.g.rotation.y = calm ? 0 : Math.sin(t * 0.3 + b.ph) * 0.5;
      b.flame.scale.setScalar(0.3 + (calm ? 0 : Math.sin(t * 17 + b.ph * 5) * 0.05 + Math.sin(t * 9 + b.ph) * 0.04));
    });
    flocks.forEach((f) => {
      f.g.visible = !night;
      if (night || calm) return;
      f.g.position.set(cx + ((f.x0 + t * f.sp) % (W + 6)) - (W + 6) / 2, f.y + Math.sin(t * 0.5 + f.x0) * 0.6, f.z);
      f.wings.forEach(([r, l], q) => {
        const a = Math.sin(t * 8 + q * 0.7) * 0.65;
        r.rotation.x = a;
        l.rotation.x = -a;
      });
    });
    shooters.forEach((o) => {
      const ph = ((t - o.t0) % o.every) / 1.1;
      const on = night && !calm && ph >= 0 && ph < 1;
      o.s.visible = on;
      if (on) {
        o.s.position.set(cx + spanX * 0.45 - ph * (spanX * 0.9), o.y - ph * 14, o.z);
        (o.s.material as THREE.SpriteMaterial).opacity = Math.sin(ph * Math.PI) * 0.95;
      }
    });
    if (!calm) {
      for (let k = 0; k < nMotes; k++) {
        const a = mSeed[k * 3];
        const b = mSeed[k * 3 + 1];
        mPos[k * 3] += Math.cos(t * (0.3 + a) + b * 9) * dt * 0.25;
        mPos[k * 3 + 1] += Math.sin(t * (0.5 + b) + a * 9) * dt * 0.2;
        mPos[k * 3 + 2] += Math.sin(t * (0.3 + a * 0.5) + b * 7) * dt * 0.2;
      }
      (mGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      waterTex.offset.y = -t * 0.9;
    }

    glintTint.set(night ? "#a9c2ff" : "#fff3c8");
    for (let k = 0; k < nGl; k++) {
      const u = calm ? 0.25 : Math.max(0, Math.sin(t * glSeed[k * 2 + 1] + glSeed[k * 2]));
      const v = u * u * u;
      glCol.set([glintTint.r * v, glintTint.g * v, glintTint.b * v], k * 3);
    }
    (glGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;

    // islas
    islands.forEach((isl) => {
      isl.appear = Math.min(1, isl.appear + dt / 0.9);
      const e = 1 - (1 - isl.appear) ** 3;
      const over = isl.appear < 1 ? 1 + Math.sin(isl.appear * Math.PI) * 0.12 : 1;
      isl.hover += ((hoverIdx === isl.i ? 1 : 0) - isl.hover) * Math.min(1, dt * 10);
      const s = Math.max(0.001, e * over) * (1 + isl.hover * 0.07);
      isl.pivot.scale.setScalar(s);
      isl.pivot.position.set(isl.base.x, isl.base.y + (calm ? 0 : Math.sin(t * 0.7 + isl.ph) * 0.1) + (1 - e) * -1.2 + isl.hover * (0.38 + (calm ? 0 : Math.sin(t * 5) * 0.03)), isl.base.z);
      isl.world?.update(t, dt, calm);
      isl.hero?.update(t, dt);
      const d = isl.deco;
      (d.hov.material as THREE.MeshBasicMaterial).opacity = isl.hover * (0.7 + (calm ? 0 : Math.sin(t * 6) * 0.15));
      d.hov.scale.set(isl.rx * (1.25 + isl.hover * 0.12), 1, isl.rz * (1.25 + isl.hover * 0.12));
      if (d.arrow.visible) {
        d.arrow.position.set(0, 2.5 + Math.abs(Math.sin(t * 3.2)) * 0.35, 0);
        d.arrow.rotation.y = t * 1.5;
      }
      if (d.ring.visible) {
        const u = calm ? 0 : (t * 0.55) % 1;
        d.ring.scale.set(isl.rx * (1.1 + u * 0.4), 1, isl.rz * (1.1 + u * 0.4));
        ringMat.opacity = calm ? 0.55 : 0.7 * (1 - u);
      }
      if (d.star.visible) {
        d.star.position.set(0, 2.1 + Math.sin(t * 2 + isl.ph) * 0.1, 0);
        d.star.rotation.y = Math.sin(t * 1.4 + isl.ph) * 0.5;
      }
      if (d.lock.visible) {
        d.lock.position.y = 2.0 + Math.sin(t * 1.4 + isl.ph) * 0.08;
        d.fog.children.forEach((c, k) => (c.position.x = (k - 1.5) * 1.0 + (calm ? 0 : Math.sin(t * 0.4 + k) * 0.25)));
      }
    });
    beamMat.opacity = calm ? 0.2 : 0.16 + Math.sin(t * 2.6) * 0.06;

    // ruta
    if (stones && glowPts && glowCol) {
      const pos = glowPts.geometry.attributes.position as THREE.BufferAttribute;
      const dummy = new THREE.Object3D();
      const gcol = glowCol;
      segs.forEach((sg, k) => {
        const st = segState[k] ?? "locked";
        const gc = stoneCols[st];
        for (let q = 0; q < sg.n + 1 && sg.first + q < stonePos.length; q++) {
          const idx = sg.first + q;
          const p = stonePos[idx];
          const by = (calm ? 0 : Math.sin(t * 1.3 + idx * 0.7) * 0.04) + (st === "locked" ? -0.03 : 0);
          dummy.position.set(p.x, p.y + by, p.z);
          dummy.rotation.y = idx * 0.9;
          dummy.scale.setScalar(st === "locked" ? 0.88 : 1);
          dummy.updateMatrix();
          stones!.setMatrixAt(idx, dummy.matrix);
          pos.setXYZ(idx, p.x, p.y + by + 0.08, p.z);
          const k2 = st === "next" ? 0.2 + 1.1 * Math.max(0, Math.sin(t * 3.4 - q * 0.8)) : st === "done" ? 0.6 + 0.7 * Math.max(0, Math.sin(t * 2.2 - idx * 0.55)) : 0;
          gcol.set([gc.r * k2, gc.g * k2, gc.b * k2], idx * 3);
        }
      });
      stones.instanceMatrix.needsUpdate = true;
      pos.needsUpdate = true;
      (glowPts.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }

    // fiestas
    for (let q = queue.length - 1; q >= 0; q--)
      if (tNow >= queue[q].at) {
        const f = queue[q].fn;
        queue.splice(q, 1);
        f();
      }
    for (let f = fx.length - 1; f >= 0; f--)
      if (fx[f].update(t, dt)) {
        fx[f].dispose();
        fx.splice(f, 1);
      }

    // robot
    let hop = 0;
    let yawGoal = yawCur;
    if (wps.length > 1) {
      legT += dt / legDur;
      const a = wps[leg];
      const b = wps[leg + 1];
      const u = Math.min(1, legT);
      rPos.lerpVectors(a, b, u);
      hop = hopWave(u) * legHop;
      yawGoal = Math.atan2(b.x - a.x, b.z - a.z);
      if (legT >= 1) {
        leg++;
        legT = 0;
        if (leg >= wps.length - 1) {
          rPos.copy(wps[wps.length - 1]);
          wps = [];
          const f = onLand;
          onLand = null;
          f?.();
        }
      }
    } else if (robotIsl >= 0) {
      const next = islands[(current ?? robotIsl + 1) - 1] ?? islands[robotIsl];
      const home = homeOf(robotIsl);
      rPos.lerp(home, 0.2);
      const dx = (islands[Math.min(ISLAND_COUNT - 1, robotIsl + 1)]?.base.x ?? next.base.x) - home.x;
      yawGoal = Math.max(-1.1, Math.min(1.1, dx * 0.12)) + 0.1;
    }
    const cheering = t >= cheerStart && t < cheerUntil;
    const jump = cheering ? Math.abs(Math.sin((t - cheerStart) * 7)) * 0.4 * ROBOT_S : 0;
    const bob = calm || wps.length ? 0 : Math.sin(t * 2.2) * 0.012;
    robot.root.position.set(rPos.x, rPos.y + hop + jump + bob, rPos.z);
    av?.update(t, dt, calm);
    if (petG) {
      const side = new THREE.Vector3(Math.cos(yawCur), 0, -Math.sin(yawCur)).multiplyScalar(0.62 * ROBOT_S);
      const want = new THREE.Vector3(rPos.x + side.x + 0.1 * ROBOT_S, rPos.y, rPos.z + side.z + 0.3 * ROBOT_S);
      petPos.lerp(want, Math.min(1, dt * (wps.length ? 6 : 3)));
      petG.position.set(petPos.x, petPos.y + (cheering ? Math.abs(Math.sin((t - cheerStart) * 8 + 1)) * 0.25 * ROBOT_S : 0), petPos.z);
      petG.rotation.y = Math.atan2(rPos.x - petPos.x, rPos.z - petPos.z);
      petG.visible = robot.root.visible;
    }
    robotGlow.position.set(rPos.x, rPos.y + 0.03, rPos.z);
    (robotGlow.material as THREE.SpriteMaterial).opacity = (wps.length ? 0.25 : 0.5) + (calm ? 0 : Math.sin(t * 2) * 0.08);
    yawCur += (yawGoal - yawCur) * Math.min(1, dt * 9);
    const spinU = cheering ? Math.min(1, (t - cheerStart) / 0.9) : 1;
    robot.root.rotation.y = yawCur + (cheering && spinU < 1 ? (1 - (1 - spinU) ** 3) * Math.PI * 2 : 0);
    const sq = wps.length ? Math.abs(Math.sin(Math.PI * legT)) : 0;
    robot.inner.scale.set(1 - sq * 0.05, 1 + sq * 0.09, 1 - sq * 0.05);
    const wantMood: Mood = cheering ? "happy" : "idle";
    if (wantMood !== mood) {
      mood = wantMood;
      robot.setMood(mood);
    }
    const wave = !calm && !cheering && wps.length === 0 && t % 7 > 5.2 && t % 7 < 6.6 ? 0.62 + Math.sin(t * 13) * 0.2 : 0;
    if (cheering) robot.pose(1, t % 3.4 < 0.12);
    else {
      robot.pose(0, t % 3.4 < 0.12);
      if (wave) robot.armsPose(0, wave);
    }

    // cámara
    if (kick > 0.01) kick *= Math.exp(-dt * 6);
    else kick = 0;
    const fov = layout.fov + kick;
    if (Math.abs(camera.fov - fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const d = camera.userData.d as number;
    // cámara que flota: deriva lenta en dos ritmos, vaivén vertical y un leve acercamiento
    const az = calm ? 0 : Math.sin(t * 0.17) * 0.045 + Math.sin(t * 0.43) * 0.012 + (opts.tall ? 0 : px * 0.06);
    const el = ELEV + (calm ? 0 : Math.sin(t * 0.29) * 0.012 + (opts.tall ? 0 : -py * 0.03));
    const dz = calm ? d : d * (1 + Math.sin(t * 0.13) * 0.012);
    camera.position.set(cx + Math.sin(az) * dz * Math.cos(el), cy + 0.2 + dz * Math.sin(el) + (calm ? 0 : Math.sin(t * 0.37) * 0.18), cz + 0.3 + Math.cos(az) * dz * Math.cos(el));
    camera.lookAt(cx, cy, cz + 0.2);
    camera.updateMatrixWorld();
    place();
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);
  void applyLook(init.look);
  setNightNow(opts.night);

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
    setNight(on) {
      setNightNow(on);
    },
    setLook(look) {
      void applyLook(look);
    },
    setStates(s, cur) {
      states = s;
      current = cur;
      applyAll();
    },
    setLabels(els) {
      labels = els;
    },
    setBubble(el) {
      bubble = el;
    },
    setHover(i) {
      hoverIdx = i;
    },
    travel(from, to) {
      if (!islands[from] || !islands[to] || from === to) return;
      const pts: THREE.Vector3[] = [];
      const dir = to > from ? 1 : -1;
      pts.push(homeOf(from));
      for (let i = from; i !== to; i += dir) {
        const sg = segs.find((q) => q.from === Math.min(i, i + dir));
        if (sg) {
          const list = stonePos.slice(sg.first, sg.first + sg.n + 1).map((p) => p.clone().add(new THREE.Vector3(0, 0.12, 0)));
          if (dir < 0) list.reverse();
          pts.push(...list);
        }
        pts.push(homeOf(i + dir));
      }
      robotIsl = from;
      rPos.copy(pts[0]);
      robot.root.visible = robotGlow.visible = true;
      startWalk(pts, 0.34, 0.42, () => {
        robotIsl = to;
        cheerStart = tNow;
        cheerUntil = tNow + 2.2;
        queue.push({ at: tNow + 0.05, fn: () => cele(to) });
        opts.onArrive(to);
      });
    },
    cheer(i) {
      cheerStart = tNow + 0.2;
      cheerUntil = tNow + 2.2;
      queue.push({ at: tNow + 0.25, fn: () => cele(i) });
    },
    select(i) {
      return new Promise((resolve) => {
        if (!islands[i]) return resolve();
        const from = rPos.clone();
        const to = homeOf(i);
        const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 0.9, 0));
        robotIsl = i;
        shock(islands[i].base.clone().setY(islands[i].base.y + 0.15), "#7bffc4", Math.max(islands[i].rx, islands[i].rz) * 0.8);
        // en equipos lentos no se espera más de ~1.6 s: la navegación nunca queda bloqueada por la animación
        const safety = window.setTimeout(resolve, 1600);
        startWalk([from, mid, to], 0.4, 0.2, () => {
          window.clearTimeout(safety);
          resolve();
        });
      });
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("click", onClick);
      fx.forEach((f) => f.dispose());
      islands.forEach((i) => (i.hero?.dispose(), i.world?.dispose()));
      stones?.dispose();
      disposables.forEach((o) => o.dispose());
      robot.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
