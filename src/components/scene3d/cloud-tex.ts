import * as THREE from "three";

/** Nube esponjosa pintada: lóbulos suaves, luz arriba, sombra azulada abajo y base plana que se disuelve. */
export function cloudTexture(seed0: number): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 256;
  const c = cv.getContext("2d")!;
  {
    let sd = seed0;
    const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const blobs: [number, number, number][] = [];
    const n = 15;
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n;
      const mound = Math.sin(u * Math.PI);
      const x = 70 + u * 372 + (r() - 0.5) * 26;
      const rad = 34 + mound * 52 + r() * 20;
      const y = 178 - mound * 62 - r() * 22;
      blobs.push([x, y, rad]);
    }
    const draw = (dy: number, shrink: number, inner: string, outer: string) => {
      for (const [x, y, rad] of blobs) {
        const R2 = rad * shrink;
        const g = c.createRadialGradient(x, y + dy, R2 * 0.05, x, y + dy, R2);
        g.addColorStop(0, inner);
        g.addColorStop(0.72, outer);
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y + dy, R2, 0, Math.PI * 2);
        c.fill();
      }
    };
    draw(7, 0.98, "rgba(196,216,246,1)", "rgba(210,226,250,0.95)"); // sombra
    draw(-4, 0.9, "rgba(255,255,255,1)", "rgba(255,255,255,0.95)"); // cuerpo
    draw(-18, 0.55, "rgba(255,255,255,1)", "rgba(255,255,255,0.9)"); // luz
    c.globalCompositeOperation = "destination-out"; // base plana y suave
    const f = c.createLinearGradient(0, 168, 0, 214);
    f.addColorStop(0, "rgba(0,0,0,0)");
    f.addColorStop(1, "rgba(0,0,0,1)");
    c.fillStyle = f;
    c.fillRect(0, 168, 512, 88);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
