import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { timingSafeEqual, createHash } from "crypto";
import { getSecretKey, TEACHER_COOKIE } from "./secret";

const SESSION_HOURS = 8;

export function checkPassword(input: string): boolean {
  const expected = process.env.TEACHER_PASSWORD;
  if (!expected) return false;
  // Ұзындықтары әртүрлі болса да уақыт бойынша ақпарат бермеу үшін хэштерді салыстырамыз
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function createTeacherSession() {
  const token = await new SignJWT({ role: "teacher" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(getSecretKey());
  (await cookies()).set(TEACHER_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
}

export async function clearTeacherSession() {
  (await cookies()).delete(TEACHER_COOKIE);
}

export async function isTeacher(): Promise<boolean> {
  const token = (await cookies()).get(TEACHER_COOKIE)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    return payload.role === "teacher";
  } catch {
    return false;
  }
}

// --- Кіру әрекеттерін шектеу (бір сервер данасы ішінде) ---
const attempts = new Map<string, { count: number; until: number }>();
export function loginRateLimited(ip: string): boolean {
  const now = Date.now();
  const a = attempts.get(ip);
  if (a && a.until > now && a.count >= 5) return true;
  return false;
}
export function registerFailedLogin(ip: string) {
  const now = Date.now();
  const a = attempts.get(ip);
  if (!a || a.until < now) attempts.set(ip, { count: 1, until: now + 10 * 60_000 });
  else a.count++;
}
export function resetLogin(ip: string) {
  attempts.delete(ip);
}

/** Өзгерту сұрауларының өз сайтымыздан келгенін тексеру (CSRF-тен қосымша қорғаныс) */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}
