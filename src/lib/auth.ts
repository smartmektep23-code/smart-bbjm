import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { timingSafeEqual, createHash } from "crypto";
import { getSecretKey, TEACHER_COOKIE } from "./secret";
import { MAIN_SCHOOL, listSchools, passwordVersion, resolveSchool } from "./schools";

const SESSION_HOURS = 8;

export function checkPassword(input: string): boolean {
  const expected = process.env.TEACHER_PASSWORD;
  if (!expected) return false;
  // Ұзындықтары әртүрлі болса да уақыт бойынша ақпарат бермеу үшін хэштерді салыстырамыз
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export interface TeacherSession {
  /** Мұғалім қазір жұмыс істеп отырған мектеп */
  school: string;
  /** Бас әкімші (TEACHER_PASSWORD): мектептерді басқарады, кез келген мектепті көре алады */
  admin: boolean;
}

export async function createTeacherSession(s: TeacherSession & { pv?: string }) {
  const token = await new SignJWT({ role: "teacher", sch: s.school, adm: s.admin, ...(s.pv ? { pv: s.pv } : {}) })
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

/**
 * Сессияны тексеру. Мектеп мұғалімінің сессиясы мектеп өшірілсе немесе құпиясөзі ауыстырылса бірден жарамсыз болады.
 * Бұрынғы (мектепсіз) сессиялар — TEACHER_PASSWORD арқылы кірген, яғни негізгі мектептің әкімшісі.
 */
export async function getTeacherSession(): Promise<TeacherSession | null> {
  const token = (await cookies()).get(TEACHER_COOKIE)?.value;
  if (!token) return null;
  let payload: Record<string, unknown>;
  try {
    payload = (await jwtVerify(token, getSecretKey())).payload as Record<string, unknown>;
  } catch {
    return null;
  }
  if (payload.role !== "teacher") return null;
  const school = typeof payload.sch === "string" && payload.sch ? payload.sch : MAIN_SCHOOL;
  const admin = payload.sch === undefined ? true : payload.adm === true;
  if (admin) {
    if (school === MAIN_SCHOOL) return { school, admin };
    // Мектеп табылмаса, негізгі мектепке үнсіз ауыспаймыз (әйтпесе басқа мектептің деректері «негізгіде» көрінеді)
    const s = await resolveSchool(school);
    return s ? { school: s.id, admin } : null;
  }
  try {
    const s = (await listSchools()).find((x) => x.id === school);
    if (!s || !s.active || passwordVersion(s.hash) !== payload.pv) return null;
  } catch {
    return null;
  }
  return { school, admin: false };
}

export async function isTeacher(): Promise<boolean> {
  return (await getTeacherSession()) !== null;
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
