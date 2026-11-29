import * as THREE from "three";

/** Contenedor de geometrías, materiales y texturas de un personaje: se liberan todas juntas al cambiar de aspecto. */
export class Kit {
  geos: THREE.BufferGeometry[] = [];
  mats: THREE.Material[] = [];
  texs: THREE.Texture[] = [];
  std(color: string, o: THREE.MeshPhysicalMaterialParameters = {}) {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0.05, clearcoat: 0.55, clearcoatRoughness: 0.3, ...o });
    this.mats.push(m);
    return m;
  }
  glow(color: string, o: THREE.MeshBasicMaterialParameters = {}) {
    const m = new THREE.MeshBasicMaterial({ color, ...o });
    this.mats.push(m);
    return m;
  }
  glass(color: string, opacity = 0.5) {
    const m = new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
    this.mats.push(m);
    return m;
  }
  mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
    this.geos.push(g);
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = shadow;
    return o;
  }
  tex(t: THREE.Texture) {
    this.texs.push(t);
    return t;
  }
  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.texs.forEach((t) => t.dispose());
  }
}

/** Piezas que el personaje anima cada fotograma. */
export type Animated = {
  flutter: { g: THREE.Object3D; ph: number; amp: number }[];
  spin: { o: THREE.Object3D; speed: number }[];
  pulse: { o: THREE.Object3D; ph: number; amp: number; base: number }[];
  flap: { g: THREE.Object3D; side: number; speed: number; amp: number }[];
};

export const newAnimated = (): Animated => ({ flutter: [], spin: [], pulse: [], flap: [] });

export type Ctx = {
  kit: Kit;
  inner: THREE.Group;
  faceZ: number;
  glow: string;
  arms: THREE.Group[];
  anim: Animated;
};
