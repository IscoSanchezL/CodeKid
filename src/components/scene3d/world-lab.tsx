"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { loadModels } from "./assets3d";
import { shapeLevel } from "./archipelago-layout";
import { biomeFor } from "./biomes";
import { decorateWorld } from "./world-compose";
import { buildWorld } from "./world";

/** Banco de pruebas de los modelos nuevos de mundos: una rejilla con cada pieza y su nombre. Solo para desarrollo. */
export function WorldLab() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!;
    let dead = false;
    const qs = new URLSearchParams(location.search);
    const ids = qs.get("ids")?.split(",");
    if (qs.has("hero")) {
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(el.clientWidth, el.clientHeight);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      el.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const sky = ["#3a9cf0", "#8fd3ff", "#eef9ff"];
      const cv = document.createElement("canvas");
      cv.width = 8;
      cv.height = 256;
      const x = cv.getContext("2d")!;
      const g = x.createLinearGradient(0, 0, 0, 256);
      sky.forEach((c, i) => g.addColorStop(i / 2, c));
      x.fillStyle = g;
      x.fillRect(0, 0, 8, 256);
      const bg = new THREE.CanvasTexture(cv);
      bg.colorSpace = THREE.SRGBColorSpace;
      scene.background = bg;
      scene.fog = new THREE.Fog(sky[2], 34, 100);
      scene.add(new THREE.HemisphereLight("#cfeeff", "#a9d27f", 0.9));
      const sun = new THREE.DirectionalLight("#fff1d2", 2.6);
      sun.position.set(7, 12, 8);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.03;
      scene.add(sun);
      const rim = new THREE.DirectionalLight("#9fd6ff", 0.55);
      rim.position.set(-6, 4, -7);
      scene.add(rim);
      const quality = { shadows: true, shadowSize: 2048, particles: 0, lowPower: false, lite: true, density: Number(qs.get("d") ?? 0.55) };
      const wi = Math.max(1, Math.min(10, Number(qs.get("w") ?? 1)));
      const world = buildWorld(shapeLevel(wi - 1), biomeFor(wi), quality);
      scene.add(world.group);
      const hero = decorateWorld(wi - 1, world, biomeFor(wi), quality, (qs.get("detail") as "full" | "map" | "lite") ?? (qs.has("map") ? "map" : "full"));
      scene.add(hero.group);
      const cam = new THREE.PerspectiveCamera(32, el.clientWidth / el.clientHeight, 0.1, 120);
      const yaw = Number(qs.get("yaw") ?? 0);
      const dist = Number(qs.get("dist") ?? 20);
      const el0 = (Number(qs.get("el") ?? 33) * Math.PI) / 180;
      cam.position.set(Math.sin(yaw) * dist * Math.cos(el0), 0.4 + dist * Math.sin(el0), Math.cos(yaw) * dist * Math.cos(el0));
      cam.lookAt(0, 0.7, -0.2);
      let tt = 0;
      const loop = () => {
        if (dead) return;
        tt += 0.016;
        world.update(tt, 0.016, false);
        hero.update(tt, 0.016);
        renderer.render(scene, cam);
        requestAnimationFrame(loop);
      };
      Promise.all([world.ready, hero.ready]).then(() => {
        loop();
        setTimeout(() => {
          const i = renderer.info;
          document.body.dataset.calls = String(i.render.calls);
          document.body.dataset.labReady = "1";
        }, 1500);
      });
      return;
    }
    fetch("/assets/3d/inventory.json")
      .then((r) => r.json())
      .then(async (inv: { models: { id: string }[] }) => {
        const list = ids ?? inv.models.map((m) => m.id).filter((id) => id.startsWith("w_"));
        const tpls = await loadModels(list);
        if (dead) return;
        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(el.clientWidth, el.clientHeight);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        el.appendChild(renderer.domElement);
        const scene = new THREE.Scene();
        scene.background = new THREE.Color("#cfe9ff");
        scene.add(new THREE.HemisphereLight("#ffffff", "#8fae7a", 1.1));
        const sun = new THREE.DirectionalLight("#fff3dc", 2.2);
        sun.position.set(3, 6, 4);
        scene.add(sun);
        const cols = 16;
        const gap = 2.2;
        list.forEach((id, i) => {
          const t = tpls.get(id);
          if (!t) return;
          const g = new THREE.Group();
          for (const p of t.parts) {
            const m = new THREE.Mesh(p.geometry, p.material);
            m.applyMatrix4(p.matrix);
            g.add(m);
          }
          const s = 1.6 / Math.max(t.size.x, t.size.y, t.size.z, 1e-4);
          g.scale.setScalar(s);
          g.position.set((i % cols) * gap - ((cols - 1) * gap) / 2 - t.center.x * s, -t.baseY * s - Math.floor(i / cols) * gap * 0.0, -Math.floor(i / cols) * gap - t.center.z * s);
          scene.add(g);
          const cv = document.createElement("canvas");
          cv.width = 256;
          cv.height = 64;
          const c = cv.getContext("2d")!;
          c.fillStyle = "#0b1440";
          c.font = "bold 26px sans-serif";
          c.textAlign = "center";
          c.fillText(id.replace("w_", "") + ` ${t.size.y.toFixed(1)}`, 128, 40);
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true }));
          sp.scale.set(2, 0.5, 1);
          sp.position.set((i % cols) * gap - ((cols - 1) * gap) / 2, -0.35, -Math.floor(i / cols) * gap + 0.7);
          scene.add(sp);
        });
        const rows = Math.ceil(list.length / cols);
        const cam = new THREE.PerspectiveCamera(36, el.clientWidth / el.clientHeight, 0.1, 200);
        cam.position.set(0, 9 + rows * 0.6, 8 + rows * 1.1);
        cam.lookAt(0, 0.5, -rows * gap * 0.45);
        renderer.render(scene, cam);
        document.body.dataset.labReady = "1";
      });
    return () => {
      dead = true;
    };
  }, []);
  return <div ref={host} style={{ position: "fixed", inset: 0 }} />;
}
