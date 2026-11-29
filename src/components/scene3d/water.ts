import * as THREE from "three";

/**
 * Agua con carácter: lagos con degradado de profundidad, ondas, destellos y espuma en la orilla, y cascadas con vetas que
 * caen, brillo y espuma en la base. Son materiales propios (sombreador) y comparten un único reloj.
 */
export type WaterUniforms = { uTime: { value: number } };

const NOISE = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}`;

export function lakeMaterial(u: WaterUniforms, deep = "#1b86b8", shallow = "#6fe0e8", foam = "#ffffff") {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: u.uTime, uDeep: { value: new THREE.Color(deep) }, uShallow: { value: new THREE.Color(shallow) }, uFoam: { value: new THREE.Color(foam) } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uFoam;
      varying vec2 vUv; varying vec3 vW;
      ${NOISE}
      void main(){
        vec2 c = vUv - 0.5;
        float r = length(c) * 2.0;
        float depth = smoothstep(1.0, 0.15, r);
        vec3 col = mix(uShallow, uDeep, depth);
        vec2 p = vW.xz * 3.2;
        float n = vnoise(p + vec2(uTime * 0.35, uTime * 0.2)) * 0.6 + vnoise(p * 2.1 - vec2(uTime * 0.25, -uTime * 0.3)) * 0.4;
        float ripple = sin(r * 26.0 - uTime * 2.2 + n * 4.0) * 0.5 + 0.5;
        col += (ripple - 0.5) * 0.06;
        float spark = smoothstep(0.82, 0.95, vnoise(p * 3.0 + uTime * 0.8));
        col += spark * 0.35;
        float edge = smoothstep(0.72, 0.97, r + (n - 0.5) * 0.12);
        col = mix(col, uFoam, edge * 0.85);
        float a = (1.0 - smoothstep(0.96, 1.0, r)) * 0.94;
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
  });
}

export function fallMaterial(u: WaterUniforms, tint = "#d9f6ff") {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: u.uTime, uTint: { value: new THREE.Color(tint) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uTint; varying vec2 vUv;
      ${NOISE}
      void main(){
        float x = vUv.x, y = vUv.y;
        float streak = vnoise(vec2(x * 16.0, y * 2.6 + uTime * 2.4)) * 0.6 + vnoise(vec2(x * 34.0, y * 5.0 + uTime * 3.6)) * 0.4;
        float edge = smoothstep(0.0, 0.14, x) * smoothstep(1.0, 0.86, x);
        float top = smoothstep(1.0, 0.92, y);
        float foam = smoothstep(0.14, 0.0, y);
        vec3 col = mix(vec3(0.55, 0.85, 0.98), uTint, streak);
        col = mix(col, vec3(1.0), foam * 0.9);
        float a = (0.55 + streak * 0.45) * edge * top;
        gl_FragColor = vec4(col, clamp(a + foam * 0.5, 0.0, 0.95));
        #include <colorspace_fragment>
      }`,
  });
}
