import { describe, expect, it } from "vitest";
import { applyItem, lookFromAvatar, lookKey, parseDemo } from "./look";

describe("fuente única del avatar", () => {
  it("un avatar antiguo (solo color y accesorios) sigue siendo válido", () => {
    const l = lookFromAvatar({ variant: "purple", hat: "hat-wizard", glasses: "gl-sun", neck: "neck-cape" }, "alumno-1");
    expect(l).toMatchObject({ variant: "purple", hat: "hat-wizard", glasses: "gl-sun", neck: "neck-cape", suit: null, pack: null, pet: null });
  });
  it("sin avatar guardado usa el color estable del alumno (el mismo que el SVG)", () => {
    const a = lookFromAvatar(null, "abc");
    const b = lookFromAvatar(undefined, "abc");
    expect(a.variant).toBe(b.variant);
  });
  it("los artículos nuevos de la tienda llegan al 3D por su id guardado", () => {
    const l = lookFromAvatar({ variant: "cyan", suit: "suit-astro", pack: "pack-explorer", pet: "pet-frog", gear: "gear-headphones" });
    expect(l).toMatchObject({ suit: "astro", pack: "explorer", pet: "p_frog", gear: "headphones" });
  });
  it("ids desconocidos o color inválido se ignoran sin romper nada", () => {
    const l = lookFromAvatar({ variant: "magenta", suit: "suit-dragon", pet: "pet-unicornio" }, "k");
    expect(l.suit).toBeNull();
    expect(l.pet).toBeNull();
    expect(["cyan", "purple", "orange", "green", "rainbow"]).toContain(l.variant);
  });
  it("la clave cambia solo cuando cambia el aspecto", () => {
    const a = lookFromAvatar({ variant: "red" });
    expect(lookKey(a)).toBe(lookKey(lookFromAvatar({ variant: "red" })));
    expect(lookKey(a)).not.toBe(lookKey(lookFromAvatar({ variant: "red", suit: "suit-ninja" })));
  });
  it("la demostración local combina prendas sin tocar el resto", () => {
    const base = lookFromAvatar({ variant: "green" });
    expect(parseDemo("astro,explorer,p_panda", base)).toMatchObject({ variant: "green", suit: "astro", pack: "explorer", pet: "p_panda" });
    expect(parseDemo(null, base)).toBe(base);
  });
});

describe("probador", () => {
  it("probar un artículo cambia solo esa ranura y no toca el original", () => {
    const base = lookFromAvatar({ variant: "cyan", hat: "hat-cap" });
    const a = applyItem(base, "hat", "hat-crown");
    const b = applyItem(base, "color", "color-gold");
    expect(a).toMatchObject({ variant: "cyan", hat: "hat-crown" });
    expect(b).toMatchObject({ variant: "gold", hat: "hat-cap" });
    expect(base.hat).toBe("hat-cap");
  });
});
