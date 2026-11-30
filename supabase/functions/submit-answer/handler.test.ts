import { describe, expect, it } from "vitest";
import { handle, HttpError, starsFor, type Store } from "./handler.ts";

function fake(role = "student") {
  const failures = new Map<string, number>();
  const awards: { level: number; challenge: number; stars: number }[] = [];
  const key = (u: string, l: number, c: number) => `${u}|${l}|${c}`;
  const store: Store = {
    getUser: async (t) => (t === "tok" ? { id: "u1" } : null),
    getRole: async () => role,
    failuresOf: async (u, l, c) => failures.get(key(u, l, c)) ?? 0,
    addFailure: async (u, l, c) => void failures.set(key(u, l, c), (failures.get(key(u, l, c)) ?? 0) + 1),
    award: async (_u, level, challenge, stars) => (awards.push({ level, challenge, stars }), { coins: stars * 5 }),
  };
  return { store, awards, failures };
}
const fails = async (p: Promise<unknown>, status: number) => {
  const e = await p.then(() => null, (x) => x);
  expect(e).toBeInstanceOf(HttpError);
  expect((e as HttpError).status).toBe(status);
};

describe("submit-answer", () => {
  it("las estrellas dependen de los fallos que cuenta el servidor", () => {
    expect([0, 1, 2, 3, 9].map(starsFor)).toEqual([3, 2, 2, 1, 1]);
  });

  it("exige sesión y una actividad que exista", async () => {
    const { store } = fake();
    await fails(handle({ level: 21, challenge: 1, answer: 0 }, null, store), 401);
    await fails(handle({ level: 21, challenge: 1, answer: 0 }, "malo", store), 401);
    await fails(handle({ level: 99, challenge: 1, answer: 0 }, "tok", store), 404);
    await fails(handle({ level: 1, challenge: 1, answer: 0 }, "tok", store), 404); // los retos de robot van por submit-result
  });

  it("acierto a la primera: 3 estrellas y premio", async () => {
    const { store, awards } = fake();
    const r = await handle({ level: 21, challenge: 1, answer: 0 }, "tok", store);
    expect(r).toMatchObject({ correct: true, stars: 3 });
    expect(awards).toEqual([{ level: 21, challenge: 1, stars: 3 }]);
  });

  it("un fallo no da premio y baja las estrellas del siguiente acierto", async () => {
    const { store, awards, failures } = fake();
    expect(await handle({ level: 21, challenge: 1, answer: 2 }, "tok", store)).toMatchObject({ correct: false, stars: 0, reward: null });
    expect(failures.get("u1|21|1")).toBe(1);
    expect(awards).toHaveLength(0);
    expect(await handle({ level: 21, challenge: 1, answer: 0 }, "tok", store)).toMatchObject({ correct: true, stars: 2 });
  });

  it("el cliente no puede pedir estrellas: solo envía la respuesta", async () => {
    const { store, awards } = fake();
    await handle({ level: 21, challenge: 1, answer: 0, stars: 3, failures: 0 }, "tok", store);
    await handle({ level: 21, challenge: 1, answer: 1, stars: 3 }, "tok", store);
    expect(awards.every((a) => a.stars === 3)).toBe(true);
    const { store: s2, awards: a2 } = fake();
    await handle({ level: 21, challenge: 1, answer: 1 }, "tok", s2);
    await handle({ level: 21, challenge: 1, answer: 1 }, "tok", s2);
    await handle({ level: 21, challenge: 1, answer: 1 }, "tok", s2);
    await handle({ level: 21, challenge: 1, answer: 0, stars: 3 }, "tok", s2);
    expect(a2).toEqual([{ level: 21, challenge: 1, stars: 1 }]);
  });

  it("un docente puede probarla, pero no guarda progreso", async () => {
    const { store, awards, failures } = fake("teacher");
    expect(await handle({ level: 21, challenge: 1, answer: 0 }, "tok", store)).toMatchObject({ correct: true, reward: null });
    expect(await handle({ level: 21, challenge: 1, answer: 2 }, "tok", store)).toMatchObject({ correct: false });
    expect(awards).toHaveLength(0);
    expect(failures.size).toBe(0);
  });

  it("rechaza respuestas enormes", async () => {
    const { store } = fake();
    await fails(handle({ level: 22, challenge: 1, answer: { a: "x".repeat(3000) } }, "tok", store), 400);
  });
});
