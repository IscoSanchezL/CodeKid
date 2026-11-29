import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/**
 * Modelos GLB del mundo (CC0: Quaternius y Kenney). Viven en /public/assets/3d y se cargan solo cuando una escena los pide.
 * Procedencia, licencia y commit de cada uno: /public/assets/3d/inventory.json
 */
export const MODEL_BASE = "/assets/3d/";

export type Part = {
  geometry: THREE.BufferGeometry;
  /** Material original del GLB (se clona y se tiñe por bioma). */
  material: THREE.MeshStandardMaterial;
  matrix: THREE.Matrix4;
};

export type Template = {
  id: string;
  parts: Part[];
  /** Medidas originales del modelo y su base (y mínima), para normalizar su escala. */
  size: THREE.Vector3;
  baseY: number;
  center: THREE.Vector3;
};

let loader: GLTFLoader | null = null;
const cache = new Map<string, Promise<Template | null>>();

function getLoader() {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

/** Convierte cualquier material del GLB (incluidos los «unlit» de Kenney) en uno con luz y sombras. */
function toStandard(m: THREE.Material, hasVertexColors: boolean): THREE.MeshStandardMaterial {
  const src = m as THREE.MeshStandardMaterial & { map?: THREE.Texture | null };
  const mat = new THREE.MeshStandardMaterial({
    name: m.name,
    color: src.color ? src.color.clone() : new THREE.Color("#ffffff"),
    map: src.map ?? null,
    roughness: 0.88,
    metalness: 0,
    side: THREE.DoubleSide,
    vertexColors: hasVertexColors,
  });
  if (src.map) {
    mat.map!.colorSpace = THREE.SRGBColorSpace;
    mat.alphaTest = src.alphaTest > 0 ? src.alphaTest : 0.35;
  }
  if (src.normalMap) mat.normalMap = src.normalMap;
  return mat;
}

function parse(id: string, gltf: { scene: THREE.Group }): Template {
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  const parts: Part[] = [];
  const box = new THREE.Box3().setFromObject(scene);
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const hasColors = !!mesh.geometry.attributes.color;
    parts.push({ geometry: mesh.geometry, material: toStandard(mats[0], hasColors), matrix: mesh.matrixWorld.clone() });
  });
  const size = box.getSize(new THREE.Vector3());
  return { id, parts, size, baseY: box.min.y, center: box.getCenter(new THREE.Vector3()) };
}

export function loadModel(id: string): Promise<Template | null> {
  let p = cache.get(id);
  if (!p) {
    p = getLoader()
      .loadAsync(`${MODEL_BASE}${id.startsWith("w_") ? "worlds/" : ""}${id}.glb`)
      .then((g) => parse(id, g))
      .catch((e) => {
        console.warn(`No se pudo cargar el modelo ${id}`, e);
        return null;
      });
    cache.set(id, p);
  }
  return p;
}

export async function loadModels(ids: string[]): Promise<Map<string, Template>> {
  const unique = [...new Set(ids)];
  const out = new Map<string, Template>();
  const all = await Promise.all(unique.map(loadModel));
  all.forEach((t, i) => t && out.set(unique[i], t));
  return out;
}

/** Cuánto se tiñe cada tipo de material en un bioma. */
export type Tint = { leaf?: string; wood?: string; stone?: string; dirt?: string; /** Color de gemas y cristales (materiales «crystal»). */ gem?: string; /** Multiplica el color de cualquier material (oscurece o enfría modelos de textura única). */ mul?: string; sway?: number; emissive?: string };

const LEAF = /leaves|leafs?|foliage|palm|grass|fern|plant/i;
const WOOD = /bark|wood|trunk/i;
const STONE = /rock|stone|brick|pebble/i;
const DIRT = /dirt|soil|^rock/i;
const GEM = /crystal|jewel|gem/i;
/** Luminosidad (lineal) del follaje «leafsGreen» de Kenney: sirve de referencia para mantener el contraste entre follaje claro y oscuro al teñir. */
const REF_LEAF = 0.647;
const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** Material de un modelo para un bioma concreto (color del follaje, de la madera, de la piedra y viento). */
export function biomeMaterial(base: THREE.MeshStandardMaterial, tint: Tint, uniforms: { uTime: { value: number } }): THREE.MeshStandardMaterial {
  const m = base.clone();
  const n = m.name || "";
  const isLeaf = LEAF.test(n);
  if (isLeaf && tint.leaf) {
    if (m.map) m.color.set(tint.leaf);
    else {
      // modelos de color plano (Kenney): se conserva la diferencia entre follaje claro y oscuro
      const k = Math.min(1.25, lum(m.color) / REF_LEAF);
      m.color.set(tint.leaf).multiplyScalar(k);
    }
  } else if (GEM.test(n) && tint.gem && !m.map) m.color.set(tint.gem);
  else if (DIRT.test(n) && tint.dirt && !m.map) m.color.set(tint.dirt);
  else if (WOOD.test(n) && tint.wood) m.color.multiply(new THREE.Color(tint.wood));
  else if (STONE.test(n) && tint.stone) m.color.multiply(new THREE.Color(tint.stone));
  if (tint.mul) m.color.multiply(new THREE.Color(tint.mul));
  if (tint.emissive && isLeaf) {
    m.emissive = new THREE.Color(tint.emissive);
    m.emissiveIntensity = 0.35;
  }
  const k = isLeaf ? (tint.sway ?? 0.035) : 0;
  if (k > 0) {
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = uniforms.uTime;
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            float ph = uTime * 1.35 + instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 1.3;
          #else
            float ph = uTime * 1.35;
          #endif
          float hh = max(0.0, position.y);
          transformed.x += sin(ph) * hh * ${k.toFixed(4)};
          transformed.z += cos(ph * 0.83) * hh * ${(k * 0.65).toFixed(4)};`,
        );
    };
    m.customProgramCacheKey = () => `sway-${k}`;
  }
  return m;
}

/**
 * Reúne todas las copias de cada modelo y las dibuja como mallas instanciadas (una por parte del modelo),
 * así cientos de árboles y flores cuestan unas pocas llamadas de dibujo.
 */
export class Instancer {
  private items = new Map<string, { tpl: Template; tint: Tint; mats: THREE.Matrix4[] }>();
  constructor(
    private templates: Map<string, Template>,
    private uniforms: { uTime: { value: number } },
  ) {}

  /** Coloca un modelo con su base en (x, y, z), con `height` casillas de alto (o de ancho si es plano). */
  add(id: string, tint: Tint, x: number, y: number, z: number, height: number, ry: number, squash = 1) {
    const tpl = this.templates.get(id);
    if (!tpl) return false;
    const k = `${id}|${tint.leaf}|${tint.wood}|${tint.stone}|${tint.dirt}|${tint.gem}|${tint.mul}|${tint.emissive}|${tint.sway}`;
    let it = this.items.get(k);
    if (!it) this.items.set(k, (it = { tpl, tint, mats: [] }));
    const s = height / Math.max(tpl.size.y, tpl.size.x * 0.5, tpl.size.z * 0.5, 1e-4);
    // normaliza: origen en el centro de la base
    const m = new THREE.Matrix4()
      .makeTranslation(x, y, z)
      .multiply(new THREE.Matrix4().makeRotationY(ry))
      .multiply(new THREE.Matrix4().makeScale(s * squash, s, s * squash))
      .multiply(new THREE.Matrix4().makeTranslation(-tpl.center.x, -tpl.baseY, -tpl.center.z));
    it.mats.push(m);
    return true;
  }

  /** Coloca un modelo con una escala uniforme fija (para piezas modulares que deben encajar: torres, muros). */
  addUniform(id: string, tint: Tint, x: number, y: number, z: number, scale: number, ry: number) {
    const tpl = this.templates.get(id);
    if (!tpl) return false;
    const k = `${id}|${tint.leaf}|${tint.wood}|${tint.stone}|${tint.dirt}|${tint.gem}|${tint.mul}|${tint.emissive}|${tint.sway}`;
    let it = this.items.get(k);
    if (!it) this.items.set(k, (it = { tpl, tint, mats: [] }));
    const m = new THREE.Matrix4()
      .makeTranslation(x, y, z)
      .multiply(new THREE.Matrix4().makeRotationY(ry))
      .multiply(new THREE.Matrix4().makeScale(scale, scale, scale))
      .multiply(new THREE.Matrix4().makeTranslation(-tpl.center.x, -tpl.baseY, -tpl.center.z));
    it.mats.push(m);
    return true;
  }

  /** Coloca una copia con una matriz ya calculada (el modelo se escala por su propio tamaño). */
  addMatrix(id: string, tint: Tint, matrix: THREE.Matrix4) {
    const tpl = this.templates.get(id);
    if (!tpl) return false;
    const k = `${id}|${tint.leaf}|${tint.wood}|${tint.stone}|${tint.dirt}|${tint.gem}|${tint.mul}|${tint.emissive}|${tint.sway}|m`;
    let it = this.items.get(k);
    if (!it) this.items.set(k, (it = { tpl, tint, mats: [] }));
    it.mats.push(matrix.clone().multiply(new THREE.Matrix4().makeTranslation(-tpl.center.x, -tpl.baseY, -tpl.center.z)));
    return true;
  }

  build(group: THREE.Group, track: (o: { dispose: () => void }) => void, shadows = true) {
    const tmp = new THREE.Matrix4();
    this.items.forEach((it) => {
      for (const part of it.tpl.parts) {
        const mat = biomeMaterial(part.material, it.tint, this.uniforms);
        track(mat);
        const mesh = new THREE.InstancedMesh(part.geometry, mat, it.mats.length);
        it.mats.forEach((m, i) => mesh.setMatrixAt(i, tmp.multiplyMatrices(m, part.matrix)));
        mesh.castShadow = shadows;
        mesh.receiveShadow = shadows;
        mesh.frustumCulled = false;
        mesh.instanceMatrix.needsUpdate = true;
        group.add(mesh);
      }
    });
  }
}
