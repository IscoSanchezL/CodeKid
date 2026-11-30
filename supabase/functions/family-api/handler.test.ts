import { describe, expect, it } from "vitest";
import { FAMILY_LIMITS, HttpError, MAX_FAILED, handle, type ChildRow, type Crypto, type Store } from "./handler.ts";

type Link = { familyId: string; child: ChildRow };

/** Almacén en memoria: familias, adultos y perfiles infantiles, con las mismas reglas que la base real. */
function makeStore() {
  const roles: Record<string, string> = { mama: "guardian", papa: "guardian", maestra: "teacher", nino: "student", otra: "guardian" };
  const tokens: Record<string, string> = { t_mama: "mama", t_papa: "papa", t_maestra: "teacher_x", t_nino: "nino", t_otra: "otra", t_teacher: "maestra" };
  const families = new Map<string, string[]>(); // adulto -> familias
  const links: Link[] = [];
  const log: string[] = [];
  let seq = 0;
  const store: Store = {
    async getUser(t) {
      const id = tokens[t];
      return id && roles[id] ? { id } : null;
    },
    async getRole(id) {
      return roles[id] ?? null;
    },
    async familyIdsOf(id) {
      return families.get(id) ?? [];
    },
    async createFamily(id) {
      const fid = `fam-${++seq}`;
      families.set(id, [fid]);
      log.push(`createFamily:${id}`);
      return fid;
    },
    async listChildren(fid) {
      return links.filter((l) => l.familyId === fid).map((l) => ({ ...l.child }));
    },
    async getChild(fid, cid) {
      const l = links.find((x) => x.familyId === fid && x.child.id === cid);
      return l ? { ...l.child } : null;
    },
    async createChild(a) {
      const id = `00000000-0000-0000-0000-${String(++seq).padStart(12, "0")}`;
      links.push({
        familyId: a.familyId,
        child: { id, name: a.name, avatar: {}, ageBand: a.ageBand, track: a.track, linkStatus: "active", hasPin: Boolean(a.pinHash), pinHash: a.pinHash, failedCount: 0, lockedUntil: null },
      });
      return id;
    },
    async updateChild(cid, p) {
      const l = links.find((x) => x.child.id === cid)!;
      if (p.name) l.child.name = p.name;
      if (p.ageBand) l.child.ageBand = p.ageBand;
      if (p.track) l.child.track = p.track;
    },
    async setLinkStatus(fid, cid, s) {
      links.find((x) => x.familyId === fid && x.child.id === cid)!.child.linkStatus = s;
    },
    async setPinHash(cid, h) {
      const c = links.find((x) => x.child.id === cid)!.child;
      c.pinHash = h;
      c.hasPin = Boolean(h);
    },
    async registerFailure(cid, n, lock) {
      const c = links.find((x) => x.child.id === cid)!.child;
      c.failedCount = n;
      c.lockedUntil = lock;
    },
    async clearFailures(cid) {
      const c = links.find((x) => x.child.id === cid)!.child;
      c.failedCount = 0;
      c.lockedUntil = null;
    },
    async signInChild(cid) {
      log.push(`signIn:${cid}`);
      return { access_token: `a-${cid}`, refresh_token: `r-${cid}` };
    },
  };
  return { store, links, log, families };
}

const crypto: Crypto = {
  randomPin: () => "1234",
  hashPin: async (p) => `h:${p}`,
  verifyPin: async (p, h) => h === `h:${p}`,
};
const NOW = new Date("2026-12-01T10:00:00Z");
const call = (s: Store, token: string | null, body: Record<string, unknown>) => handle(body, token, s, crypto, NOW);
const fails = async (p: Promise<unknown>, status: number) => {
  const err = await p.then(() => null, (e) => e);
  expect(err).toBeInstanceOf(HttpError);
  expect((err as HttpError).status).toBe(status);
  return err as HttpError;
};

describe("api familiar", () => {
  it("exige sesión de un adulto", async () => {
    const { store } = makeStore();
    await fails(call(store, null, { action: "list-children" }), 401);
    await fails(call(store, "token_malo", { action: "list-children" }), 401);
    await fails(call(store, "t_nino", { action: "list-children" }), 403); // un menor nunca gestiona familias
  });

  it("añadir un hijo crea la familia, valida y devuelve el PIN una sola vez", async () => {
    const { store, log } = makeStore();
    const r = (await call(store, "t_mama", { action: "add-child", name: "  Sofía  ", ageBand: "7-8", withPin: true })) as { child: { name: string; track: string; hasPin: boolean }; pin: string };
    expect(r.child).toMatchObject({ name: "Sofía", track: "explorers", hasPin: true });
    expect(r.pin).toBe("1234");
    expect(log).toContain("createFamily:mama");
    const list = (await call(store, "t_mama", { action: "list-children" })) as { children: Record<string, unknown>[] };
    expect(list.children).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain("1234"); // el PIN no vuelve a salir
    expect(JSON.stringify(list)).not.toContain("pinHash");
  });

  it("valida nombre, edad y nivel", async () => {
    const { store } = makeStore();
    await fails(call(store, "t_mama", { action: "add-child", name: "", ageBand: "7-8" }), 400);
    await fails(call(store, "t_mama", { action: "add-child", name: "x".repeat(31), ageBand: "7-8" }), 400);
    await fails(call(store, "t_mama", { action: "add-child", name: "Leo", ageBand: "30" }), 400);
    await fails(call(store, "t_mama", { action: "add-child", name: "Leo", ageBand: "9-12", track: "dios" }), 400);
    const r = (await call(store, "t_mama", { action: "add-child", name: "Leo", ageBand: "13-16" })) as { child: { track: string } };
    expect(r.child.track).toBe("innovators");
  });

  it("limita los perfiles activos y permite recuperar espacio archivando", async () => {
    const { store } = makeStore();
    const ids: string[] = [];
    for (let i = 0; i < FAMILY_LIMITS.maxActiveChildren; i++) {
      const r = (await call(store, "t_mama", { action: "add-child", name: `Hijo ${i}`, ageBand: "9-12" })) as { child: { id: string } };
      ids.push(r.child.id);
    }
    await fails(call(store, "t_mama", { action: "add-child", name: "Uno más", ageBand: "9-12" }), 409);
    await call(store, "t_mama", { action: "archive-child", childId: ids[0] });
    await call(store, "t_mama", { action: "add-child", name: "Uno más", ageBand: "9-12" });
    await fails(call(store, "t_mama", { action: "restore-child", childId: ids[0] }), 409);
  });

  it("una familia no ve ni toca los hijos de otra (misma respuesta que si no existiera)", async () => {
    const { store } = makeStore();
    const r = (await call(store, "t_mama", { action: "add-child", name: "Sofía", ageBand: "7-8" })) as { child: { id: string } };
    await call(store, "t_otra", { action: "add-child", name: "Otro", ageBand: "9-12" });
    for (const action of ["update-child", "set-pin", "archive-child", "restore-child", "child-session"]) {
      const e = await fails(call(store, "t_otra", { action, childId: r.child.id, name: "Hack", mode: "none" }), 404);
      expect(e.message).toBe("Perfil no encontrado");
    }
    const mine = (await call(store, "t_otra", { action: "list-children" })) as { children: unknown[] };
    expect(mine.children).toHaveLength(1);
  });

  it("sin familia no hay nada que gestionar (salvo añadir el primer hijo)", async () => {
    const { store } = makeStore();
    await fails(call(store, "t_mama", { action: "set-pin", childId: "00000000-0000-0000-0000-000000000001" }), 404);
    expect(await call(store, "t_mama", { action: "list-children" })).toEqual({ children: [] });
  });

  it("actualiza el perfil y gestiona el PIN", async () => {
    const { store, links } = makeStore();
    const r = (await call(store, "t_mama", { action: "add-child", name: "Sofía", ageBand: "7-8" })) as { child: { id: string } };
    await call(store, "t_mama", { action: "update-child", childId: r.child.id, name: "Sofi", ageBand: "9-12", track: "creators" });
    expect(links[0].child).toMatchObject({ name: "Sofi", ageBand: "9-12", track: "creators" });
    expect(await call(store, "t_mama", { action: "set-pin", childId: r.child.id, mode: "random" })).toEqual({ pin: "1234" });
    expect(links[0].child.hasPin).toBe(true);
    expect(await call(store, "t_mama", { action: "set-pin", childId: r.child.id, mode: "none" })).toEqual({ pin: null });
    expect(links[0].child.hasPin).toBe(false);
  });

  it("sesión del hijo: sin PIN entra, con PIN lo exige y bloquea tras varios fallos", async () => {
    const { store, links, log } = makeStore();
    const a = (await call(store, "t_mama", { action: "add-child", name: "Libre", ageBand: "7-8" })) as { child: { id: string } };
    const b = (await call(store, "t_mama", { action: "add-child", name: "ConPin", ageBand: "9-12", withPin: true })) as { child: { id: string } };

    const free = (await call(store, "t_mama", { action: "child-session", childId: a.child.id })) as { session: { access_token: string } };
    expect(free.session.access_token).toBe(`a-${a.child.id}`);

    const e1 = await fails(call(store, "t_mama", { action: "child-session", childId: b.child.id }), 401);
    expect(e1.extra.needs).toBe("pin");
    expect(log.filter((l) => l === `signIn:${b.child.id}`)).toHaveLength(0);
    for (let i = 0; i < MAX_FAILED - 1; i++) await fails(call(store, "t_mama", { action: "child-session", childId: b.child.id, pin: "0000" }), 401);
    await fails(call(store, "t_mama", { action: "child-session", childId: b.child.id, pin: "0000" }), 401); // el 5.º fallo bloquea
    await fails(call(store, "t_mama", { action: "child-session", childId: b.child.id, pin: "1234" }), 429); // aunque acierte, está bloqueado
    expect(links[1].child.lockedUntil).toBeTruthy();
    // pasado el bloqueo, el PIN correcto entra y limpia los fallos
    const later = new Date(NOW.getTime() + 3 * 60_000);
    const ok = (await handle({ action: "child-session", childId: b.child.id, pin: "1234" }, "t_mama", store, crypto, later)) as { child: { name: string } };
    expect(ok.child.name).toBe("ConPin");
    expect(links[1].child.failedCount).toBe(0);
  });

  it("un perfil archivado no puede jugar, pero sus datos siguen ahí", async () => {
    const { store, links } = makeStore();
    const r = (await call(store, "t_mama", { action: "add-child", name: "Sofía", ageBand: "7-8" })) as { child: { id: string } };
    await call(store, "t_mama", { action: "archive-child", childId: r.child.id });
    await fails(call(store, "t_mama", { action: "child-session", childId: r.child.id }), 403);
    expect(links).toHaveLength(1);
    await call(store, "t_mama", { action: "restore-child", childId: r.child.id });
    await call(store, "t_mama", { action: "child-session", childId: r.child.id });
  });

  it("rechaza acciones desconocidas e identificadores raros", async () => {
    const { store } = makeStore();
    await fails(call(store, "t_mama", { action: "borrar-todo" }), 400);
    await call(store, "t_mama", { action: "add-child", name: "Sofía", ageBand: "7-8" });
    await fails(call(store, "t_mama", { action: "child-session", childId: "'; drop table profiles;--" }), 400);
  });
});
