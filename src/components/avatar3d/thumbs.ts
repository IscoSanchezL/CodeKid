import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Look } from "@/avatar/look";
import { lookKey } from "@/avatar/look";
import { createFuzzy3D } from "./fuzzy3d";

/**
 * Miniaturas 3D de los artículos: UN solo renderizador oculto dibuja a Fuzzy con cada prenda, una a una, y entrega
 * imágenes (así el catálogo muestra renders reales sin abrir decenas de contextos WebGL).
 */
const SIZE = 300;
let ctx: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; pm: THREE.PMREMGenerator; env: THREE.WebGLRenderTarget } | null = null;
const cache = new Map<string, Promise<string | null>>();
let chain: Promise<unknown> = Promise.resolve();

function setup() {
  if (ctx) return ctx;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.7;
  scene.add(new THREE.HemisphereLight("#d8ecff", "#4a5a9a", 0.9));
  const key = new THREE.DirectionalLight("#fff4e0", 2.2);
  key.position.set(2, 3, 3);
  const rim = new THREE.DirectionalLight("#8fdcff", 1.1);
  rim.position.set(-2.5, 1.5, -2);
  scene.add(key, rim);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
  camera.position.set(0, 0.75, 3.7);
  camera.lookAt(0, 0.55, 0);
  ctx = { renderer, scene, camera, pm, env };
  return ctx;
}

/** Imagen (data URL) del personaje con ese aspecto, o null si el navegador no puede dibujarla. Se guarda en memoria. */
export function getThumb(look: Look): Promise<string | null> {
  const key = lookKey(look);
  let p = cache.get(key);
  if (!p) {
    p = new Promise<string | null>((resolve) => {
      chain = chain.then(async () => {
        try {
          const { renderer, scene, camera } = setup();
          const f = await createFuzzy3D(look);
          f.root.rotation.y = -0.45;
          f.setExpression("happy");
          f.update(0, 0, true);
          f.update(0.1, 0.1, true);
          scene.add(f.root);
          if (f.pet) {
            // la mascota va a su lado, como en el escenario
            f.root.position.x = -0.3;
            f.pet.position.set(0.62, 0, 0.35);
            f.pet.rotation.y = -0.5;
            scene.add(f.pet);
          }
          renderer.render(scene, camera);
          const url = renderer.domElement.toDataURL("image/png");
          scene.remove(f.root);
          if (f.pet) scene.remove(f.pet);
          f.dispose();
          resolve(url);
        } catch {
          resolve(null);
        }
      });
    });
    cache.set(key, p);
  }
  return p;
}

export function disposeThumbs() {
  if (!ctx) return;
  ctx.pm.dispose();
  ctx.env.dispose();
  ctx.renderer.dispose();
  ctx.renderer.forceContextLoss();
  ctx = null;
  cache.clear();
}
