// Comprueba la respuesta de un estudiante a una actividad de respuesta (mundos 21-25) y, solo si es correcta, guarda el
// progreso y reparte las monedas. El servidor cuenta los intentos fallidos y decide las estrellas: el cliente no puede pedir 3.
//   POST { level, challenge, answer }  con la sesión del alumno
import { checkAnswer, getQuiz, type QuizAnswer } from "./engine/quiz.ts";

export interface Store {
  getUser(token: string): Promise<{ id: string } | null>;
  getRole(userId: string): Promise<string | null>;
  failuresOf(userId: string, level: number, challenge: number): Promise<number>;
  addFailure(userId: string, level: number, challenge: number): Promise<void>;
  award(userId: string, level: number, challenge: number, stars: number): Promise<Record<string, unknown>>;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** 3 estrellas a la primera; 2 con hasta dos fallos; 1 después. */
export const starsFor = (failures: number): 1 | 2 | 3 => (failures === 0 ? 3 : failures <= 2 ? 2 : 1);

export async function handle(body: Record<string, unknown>, token: string | null, store: Store): Promise<Record<string, unknown>> {
  if (!token) throw new HttpError(401, "Inicia sesión para guardar tu progreso");
  const user = await store.getUser(token);
  if (!user) throw new HttpError(401, "Inicia sesión para guardar tu progreso");

  const level = Number(body.level);
  const challenge = Number(body.challenge);
  const quiz = getQuiz(level, challenge);
  if (!quiz) throw new HttpError(404, "Actividad no encontrada");
  if (JSON.stringify(body.answer ?? null).length > 2000) throw new HttpError(400, "Respuesta no válida");

  const correct = checkAnswer(quiz, body.answer as QuizAnswer);
  const role = await store.getRole(user.id);
  // Solo los alumnos guardan progreso y ganan monedas (un docente que prueba la actividad, no).
  if (role !== "student") return { correct, stars: correct ? 3 : 0, reward: null };

  if (!correct) {
    await store.addFailure(user.id, level, challenge);
    return { correct: false, stars: 0, reward: null };
  }
  const stars = starsFor(await store.failuresOf(user.id, level, challenge));
  const reward = await store.award(user.id, level, challenge, stars);
  return { correct: true, stars, reward };
}
