import { createClient } from "npm:@supabase/supabase-js@2";
import { handle, HttpError, type Store } from "./handler.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(SUPABASE_URL, SERVICE_KEY, opts);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const store: Store = {
  async getUser(token) {
    const { data, error } = await createClient(SUPABASE_URL, ANON_KEY, opts).auth.getUser(token);
    return error || !data.user ? null : { id: data.user.id };
  },
  async getRole(userId) {
    const { data } = await admin.from("profiles").select("role").eq("id", userId).maybeSingle();
    return (data?.role as string | undefined) ?? null;
  },
  async failuresOf(userId, level, challenge) {
    const { data } = await admin.from("challenge_attempts").select("failures").eq("student_id", userId).eq("level", level).eq("challenge", challenge).maybeSingle();
    return (data?.failures as number | undefined) ?? 0;
  },
  async addFailure(userId, level, challenge) {
    const { data } = await admin.from("challenge_attempts").select("failures").eq("student_id", userId).eq("level", level).eq("challenge", challenge).maybeSingle();
    await admin.from("challenge_attempts").upsert({ student_id: userId, level, challenge, failures: ((data?.failures as number | undefined) ?? 0) + 1, last_attempt_at: new Date().toISOString() });
  },
  async award(userId, level, challenge, stars) {
    const { data, error } = await admin.rpc("award_progress", { p_student: userId, p_level: level, p_challenge: challenge, p_stars: stars, p_blocks: 0 });
    if (error) {
      if (error.code === "42501" && /ACCESS_DENIED/.test(error.message ?? "")) throw new HttpError(403, "Esta actividad no está disponible ahora");
      throw new HttpError(500, "No se pudo guardar el progreso");
    }
    return data as Record<string, unknown>;
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "") || null;
    return json(await handle(body, token, store));
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    console.error(err);
    return json({ error: "Error interno" }, 500);
  }
});
