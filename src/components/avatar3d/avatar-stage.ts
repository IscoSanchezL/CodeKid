import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createFuzzy3D, type Expression, type Fuzzy3D, type Look } from "./fuzzy3d";

export type StageApi = {
  setLook: (look: Look, opts?: { quiet?: boolean }) => Promise<void>;
  setExpression: (e: Expression) => void;
  setAura: (on: boolean) => void;
  /** Gira al personaje hacia un ángulo (radianes). */
  turnTo: (yaw: number) => void;
  celebrate: () => void;
  dispose: () => void;
};

function labWall() {
  const cv = document.createElement("canvas");
  cv.width = 1024;
  cv.height = 512;
  const c = cv.getContext("2d")!;
  const g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "#0b1a4a");
  g.addColorStop(0.55, "#12306e");
  g.addColorStop(1, "#0a2a52");
  c.fillStyle = g;
  c.fillRect(0, 0, 1024, 512);
  // paneles hexagonales
  c.strokeStyle = "rgba(120,220,255,0.10)";
  c.lineWidth = 2;
  const r = 34;
  for (let y = -1; y < 14; y++)
    for (let x = -1; x < 22; x++) {
      const cx = x * r * 1.5;
      const cy = y * r * 1.732 + (x % 2 ? r * 0.866 : 0);
      c.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k;
        c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      c.closePath();
      c.stroke();
    }
  // tiras de luz y pantallas
  for (const [x, col] of [[110, "#4ff0ff"], [330, "#ff7ad9"], [700, "#4ff0ff"], [920, "#ffd23f"]] as const) {
    c.fillStyle = col;
    c.shadowColor = col;
    c.shadowBlur = 24;
    c.globalAlpha = 0.85;
    c.fillRect(x, 70, 6, 300);
    c.globalAlpha = 1;
  }
  c.shadowBlur = 0;
  for (const [x, y, w, h] of [[430, 90, 170, 100], [450, 210, 130, 60]] as const) {
    c.fillStyle = "rgba(80,220,255,0.16)";
    c.strokeStyle = "rgba(120,240,255,0.7)";
    c.lineWidth = 3;
    c.beginPath();
    c.roundRect(x, y, w, h, 12);
    c.fill();
    c.stroke();
    c.fillStyle = "rgba(160,250,255,0.8)";
    for (let i = 0; i < 4; i++) c.fillRect(x + 14, y + 16 + i * ((h - 30) / 4), (w - 28) * (0.4 + ((i * 37) % 6) / 10), 5);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/**
 * Laboratorio de personalización: plataforma de exhibición con luces, hologramas y reflejos. Se puede girar al personaje
 * arrastrando. No guarda nada: solo muestra el «look» que se le pase.
 */
export function createAvatarStage(host: HTMLElement, opts: { calm: boolean; onFail: () => void }): StageApi {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const weak = coarse || (navigator.hardwareConcurrency ?? 8) <= 4;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  (window as unknown as { __cd3d?: unknown }).__cd3d = { info: renderer.info };
  const canvas = renderer.domElement;
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab";
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.55;
  scene.fog = new THREE.Fog("#0a1d4f", 9, 22);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const disposables: { dispose: () => void }[] = [pm, env];
  const track = <T extends { dispose: () => void }>(o: T) => (disposables.push(o), o);

  // fondo: pared curva del laboratorio
  const wallTex = track(labWall());
  const wall = new THREE.Mesh(track(new THREE.CylinderGeometry(9, 9, 9, 48, 1, true, Math.PI - Math.PI * 0.55, Math.PI * 1.1)), track(new THREE.MeshBasicMaterial({ map: wallTex, side: THREE.BackSide, fog: false })));
  wall.position.y = 3.4;
  scene.add(wall);
  // suelo con anillos
  const floorCv = document.createElement("canvas");
  floorCv.width = floorCv.height = 512;
  {
    const c = floorCv.getContext("2d")!;
    const g = c.createRadialGradient(256, 256, 20, 256, 256, 256);
    g.addColorStop(0, "#143a7a");
    g.addColorStop(1, "#071538");
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 512);
    c.strokeStyle = "rgba(100,230,255,0.28)";
    c.lineWidth = 2;
    for (let r = 40; r < 256; r += 36) {
      c.beginPath();
      c.arc(256, 256, r, 0, 7);
      c.stroke();
    }
    for (let a = 0; a < 24; a++) {
      c.beginPath();
      c.moveTo(256, 256);
      c.lineTo(256 + Math.cos((a / 24) * 6.283) * 256, 256 + Math.sin((a / 24) * 6.283) * 256);
      c.stroke();
    }
  }
  const floorTex = track(new THREE.CanvasTexture(floorCv));
  floorTex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(track(new THREE.CircleGeometry(9, 64)), track(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.35, metalness: 0.5 })));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.14;
  floor.receiveShadow = true;
  scene.add(floor);

  // plataforma de exhibición
  const plat = new THREE.Group();
  const base = new THREE.Mesh(track(new THREE.CylinderGeometry(1.15, 1.3, 0.16, 56)), track(new THREE.MeshPhysicalMaterial({ color: "#dfe8ff", roughness: 0.25, metalness: 0.35, clearcoat: 0.8 })));
  base.position.y = -0.08;
  base.receiveShadow = true;
  const topDisc = new THREE.Mesh(track(new THREE.CylinderGeometry(1.0, 1.0, 0.03, 56)), track(new THREE.MeshStandardMaterial({ color: "#1b2c64", roughness: 0.3, metalness: 0.6 })));
  topDisc.position.y = 0.012;
  topDisc.receiveShadow = true;
  const ringMat = track(new THREE.MeshBasicMaterial({ color: "#4ff0ff" }));
  const ring = new THREE.Mesh(track(new THREE.TorusGeometry(1.06, 0.022, 8, 80)), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.03;
  const ring2 = new THREE.Mesh(track(new THREE.TorusGeometry(0.7, 0.012, 8, 64)), track(new THREE.MeshBasicMaterial({ color: "#ff7ad9", transparent: true, opacity: 0.7 })));
  ring2.rotation.x = Math.PI / 2;
  ring2.position.y = 0.032;
  plat.add(base, topDisc, ring, ring2);
  scene.add(plat);
  // hologramas que suben
  const holo: THREE.Mesh[] = [];
  const holoMat = track(new THREE.MeshBasicMaterial({ color: "#7df9ff", transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const holoG = track(new THREE.TorusGeometry(0.95, 0.008, 6, 72));
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(holoG, holoMat.clone());
    track(m.material as THREE.Material);
    m.rotation.x = Math.PI / 2;
    holo.push(m);
    scene.add(m);
  }
  const beam = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.95, 1.0, 3.2, 40, 1, true)),
    track(new THREE.MeshBasicMaterial({ color: "#5fe4ff", transparent: true, opacity: 0.025, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })),
  );
  beam.position.y = 1.6;
  scene.add(beam);

  // luces: principal cálida con sombra, contraluces de color
  scene.add(new THREE.HemisphereLight("#bcd8ff", "#1b2a66", 0.6));
  const key = new THREE.SpotLight("#fff4e0", 90, 14, 0.5, 0.6, 1.4);
  key.position.set(1.6, 4.2, 3.6);
  key.target.position.set(0, 0.5, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(weak ? 1024 : 2048, weak ? 1024 : 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const rimL = new THREE.PointLight("#4ff0ff", 14, 9, 1.6);
  rimL.position.set(-2.4, 1.6, -1.8);
  const rimR = new THREE.PointLight("#ff7ad9", 12, 9, 1.6);
  rimR.position.set(2.4, 1.2, -1.6);
  scene.add(rimL, rimR);

  // motas de luz
  const nM = weak ? 36 : 70;
  const mp = new Float32Array(nM * 3);
  const ms = new Float32Array(nM * 3);
  for (let i = 0; i < nM; i++) {
    const a = Math.random() * 6.283;
    const r = 0.8 + Math.random() * 3.4;
    mp.set([Math.cos(a) * r, Math.random() * 3.2, Math.sin(a) * r - 1], i * 3);
    ms.set([Math.random(), Math.random(), Math.random()], i * 3);
  }
  const mg = track(new THREE.BufferGeometry());
  mg.setAttribute("position", new THREE.BufferAttribute(mp, 3));
  const dot = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const x = c.getContext("2d")!;
    const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 32, 32);
    return track(new THREE.CanvasTexture(c));
  })();
  const motes = new THREE.Points(mg, track(new THREE.PointsMaterial({ color: "#aeeaff", size: 0.07, map: dot, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })));
  motes.frustumCulled = false;
  scene.add(motes);

  // ── Personaje ──────────────────────────────────────────────────────────────────────────────
  const rig = new THREE.Group();
  scene.add(rig);
  let fuzzy: Fuzzy3D | null = null;
  let yaw = 0;
  let yawTarget = 0;
  let vel = 0;
  let dragging = false;
  let lastX = 0;
  let idleSince = 0;
  let pop = 1;
  let expr: Expression = "happy";
  let wantAura = false;
  let tNow = 0;
  let cheer = 0;
  const fx: { update: (t: number) => boolean; dispose: () => void }[] = [];
  let token = 0;

  function ringBurst(color: string) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const g = new THREE.RingGeometry(0.5, 0.62, 56);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.y = 0.06;
    scene.add(m);
    const born = tNow;
    fx.push({
      update(t) {
        const u = (t - born) / 0.9;
        m.scale.setScalar(1 + u * 1.6);
        mat.opacity = 0.9 * (1 - Math.min(1, u)) ** 2;
        return u >= 1;
      },
      dispose() {
        scene.remove(m);
        g.dispose();
        mat.dispose();
      },
    });
  }
  function sparkles() {
    const n = 34;
    const pos = new Float32Array(n * 3);
    const vel2 = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      pos.set([Math.cos(a) * 0.3, 0.3 + Math.random() * 0.7, Math.sin(a) * 0.3], i * 3);
      vel2.set([Math.cos(a) * (0.6 + Math.random()), 0.6 + Math.random() * 1.6, Math.sin(a) * (0.6 + Math.random())], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: "#fff3a8", size: 0.12, map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const p = new THREE.Points(g, mat);
    p.frustumCulled = false;
    scene.add(p);
    const born = tNow;
    fx.push({
      update(t) {
        const age = t - born;
        for (let i = 0; i < n; i++) {
          vel2[i * 3 + 1] -= 2.2 * 0.016;
          pos[i * 3] += vel2[i * 3] * 0.016;
          pos[i * 3 + 1] += vel2[i * 3 + 1] * 0.016;
          pos[i * 3 + 2] += vel2[i * 3 + 2] * 0.016;
        }
        (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        mat.opacity = Math.max(0, 1 - age / 1.2);
        return age > 1.2;
      },
      dispose() {
        scene.remove(p);
        g.dispose();
        mat.dispose();
      },
    });
  }

  async function setLook(look: Look, o?: { quiet?: boolean }) {
    const my = ++token;
    const next = await createFuzzy3D(look);
    if (my !== token) {
      next.dispose();
      return;
    }
    if (fuzzy) {
      rig.remove(fuzzy.root);
      if (fuzzy.pet) rig.remove(fuzzy.pet);
      fuzzy.dispose();
    }
    fuzzy = next;
    rig.add(next.root);
    if (next.pet) {
      next.pet.position.set(0.95, 0, 0.55);
      next.pet.rotation.y = -0.5;
      rig.add(next.pet);
    }
    next.setExpression(expr);
    next.setAura(wantAura);
    if (!o?.quiet) {
      pop = 0;
      ringBurst("#7df9ff");
      sparkles();
    }
  }

  // ── Interacción: arrastrar para girar ─────────────────────────────────────────────────────
  const down = (e: PointerEvent) => {
    dragging = true;
    lastX = e.clientX;
    vel = 0;
    canvas.style.cursor = "grabbing";
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    yawTarget += dx * 0.012;
    vel = dx * 0.012;
    idleSince = tNow;
  };
  const up = () => {
    dragging = false;
    canvas.style.cursor = "grab";
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  function fit() {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const th = Math.tan((30 * Math.PI) / 360);
    const needV = 1.75 / (2 * th);
    const needH = 2.7 / (2 * th * camera.aspect);
    camera.userData.d = Math.max(needV, needH);
    camera.updateProjectionMatrix();
  }
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(host);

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
    const calm = opts.calm;
    // giro con inercia y giro suave en reposo
    if (!dragging) {
      yawTarget += vel;
      vel *= Math.pow(0.04, dt);
      if (!calm && t - idleSince > 3 && Math.abs(vel) < 0.001) yawTarget += dt * 0.25;
    }
    yaw += (yawTarget - yaw) * Math.min(1, dt * 10);
    rig.rotation.y = yaw;
    pop = Math.min(1, pop + dt / 0.5);
    const sc = pop < 1 ? 1 + Math.sin(pop * Math.PI) * 0.14 - (1 - pop) * 0.1 : 1;
    rig.scale.setScalar(sc);
    cheer = Math.max(0, cheer - dt);
    if (fuzzy) {
      fuzzy.update(t, dt, calm);
      fuzzy.root.position.y = (cheer > 0 ? Math.abs(Math.sin(t * 9)) * 0.14 : 0) + (calm ? 0 : Math.sin(t * 1.6) * 0.025 + 0.03);
    }
    // anillos holográficos
    holo.forEach((h, i) => {
      const u = ((t * 0.28 + i / 3) % 1);
      h.position.y = 0.05 + u * 1.9;
      h.scale.setScalar(1 - u * 0.25);
      (h.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - u) * Math.min(1, u * 6);
    });
    ring2.rotation.z = t * 0.6;
    (ringMat as THREE.MeshBasicMaterial).color.setHSL(0.5 + Math.sin(t * 0.8) * 0.04, 1, 0.62);
    if (!calm) {
      for (let i = 0; i < nM; i++) {
        mp[i * 3 + 1] += dt * (0.1 + ms[i * 3] * 0.25);
        if (mp[i * 3 + 1] > 3.4) mp[i * 3 + 1] = 0;
        mp[i * 3] += Math.sin(t * 0.7 + ms[i * 3 + 1] * 9) * dt * 0.08;
      }
      (mg.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    for (let f = fx.length - 1; f >= 0; f--)
      if (fx[f].update(t)) {
        fx[f].dispose();
        fx.splice(f, 1);
      }
    const d = camera.userData.d as number;
    const el = (11 * Math.PI) / 180;
    camera.position.set(0, 0.62 + d * Math.sin(el), d * Math.cos(el));
    camera.lookAt(0, 0.52, 0);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  const io = new IntersectionObserver((e) => {
    running = e[0]?.isIntersecting ?? true;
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
    setLook,
    setExpression(e) {
      expr = e;
      fuzzy?.setExpression(e);
    },
    setAura(on) {
      wantAura = on;
      fuzzy?.setAura(on);
    },
    turnTo(y) {
      yawTarget = y;
      vel = 0;
      idleSince = tNow;
    },
    celebrate() {
      cheer = 1.6;
      ringBurst("#ffd75a");
      sparkles();
      fuzzy?.setExpression("happy");
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      fx.forEach((f) => f.dispose());
      fuzzy?.dispose();
      disposables.forEach((o) => o.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
