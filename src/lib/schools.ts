import "server-only";
import { randomBytes, scryptSync, timingSafeEqual, createHash } from "crypto";
import { getBackend } from "./backend";

/**
 * Бірнеше мектеп.
 * - «main» — негізгі мектеп: бұрынғы деректер (Нәтижелер, Баптаулар, ...) өзгеріссіз осы мектепке тиесілі.
 *   Оның әкімшісі TEACHER_PASSWORD құпиясөзімен кіреді (логин: admin немесе бос) және басқа мектептерді басқарады.
 * - Басқа мектептер «Мектептер» парағында сақталады: әрқайсысының өз логині мен құпиясөзі бар,
 *   деректері кестенің «<id> · Нәтижелер» сияқты жеке парақтарына жазылады, сондықтан бір-бірін көрмейді.
 */
export const MAIN_SCHOOL = "main";
export const SCHOOLS_TAB = "Мектептер";
export const SCHOOL_ID_RE = /^[a-z0-9][a-z0-9-]{1,23}$/;
export const LOGIN_RE = /^[A-Za-z0-9._-]{3,32}$/;
const HEADERS = ["ID", "Атауы", "Логин", "Құпиясөз хэші", "Белсенді", "Құрылған күні"];

export interface School {
  id: string;
  name: string;
  login: string;
  hash: string;
  active: boolean;
  created: string;
}
export type PublicSchool = Omit<School, "hash">;

export function mainSchoolName() {
  return (process.env.SCHOOL_NAME || "").trim() || "Негізгі мектеп";
}

/** Мектептің парағы: негізгі мектепте бұрынғы атау сақталады */
export function schoolTab(base: string, school: string) {
  return !school || school === MAIN_SCHOOL ? base : `${school} · ${base}`;
}

// ---------- құпиясөз ----------
export function hashPassword(pw: string) {
  const salt = randomBytes(16).toString("base64url");
  const h = scryptSync(pw, salt, 32).toString("base64url");
  return `scrypt$${salt}$${h}`;
}
export function verifyPassword(pw: string, stored: string) {
  const [kind, salt, h] = stored.split("$");
  if (kind !== "scrypt" || !salt || !h) return false;
  const a = scryptSync(pw, salt, 32);
  const b = Buffer.from(h, "base64url");
  return a.length === b.length && timingSafeEqual(a, b);
}
/** Құпиясөз өзгерсе, бұрын берілген сессиялар жарамсыз болуы үшін хэштің қысқа ізі */
export function passwordVersion(stored: string) {
  return createHash("sha256").update(stored).digest("base64url").slice(0, 10);
}

// ---------- оқу/жазу ----------
const TTL = 30_000;
let cache: { at: number; data: School[] } | null = null;

export async function listSchools(fresh = false): Promise<School[]> {
  if (!fresh && cache && Date.now() - cache.at < TTL) return cache.data;
  let rows: string[][];
  try {
    rows = await getBackend().read(SCHOOLS_TAB);
  } catch (e) {
    // Кесте уақытша жауап бермесе, оқушыларға ескі тізім жеткілікті (әкімшінің өзгертуі үшін fresh=true — қате лақтырылады)
    if (!fresh && cache) return cache.data;
    throw e;
  }
  const data = rows
    .slice(1)
    .filter((r) => r[0] && SCHOOL_ID_RE.test(r[0].trim()))
    .map((r) => ({
      id: r[0].trim(),
      name: (r[1] || "").trim() || r[0].trim(),
      login: (r[2] || "").trim(),
      hash: (r[3] || "").trim(),
      active: !/^(жоқ|no|false|0)$/i.test((r[4] || "").trim()),
      created: r[5] || "",
    }));
  cache = { at: Date.now(), data };
  return data;
}

export async function saveSchools(list: School[]) {
  const rows = [HEADERS, ...list.map((s) => [s.id, s.name, s.login, s.hash, s.active ? "иә" : "жоқ", s.created])];
  await getBackend().overwrite(SCHOOLS_TAB, rows);
  cache = null;
}

export const toPublicSchool = ({ hash: _h, ...s }: School): PublicSchool => (void _h, s);

/** Оқушы сілтемесіндегі мектеп: бар және белсенді болса ғана. Бос/main — негізгі мектеп. */
export async function resolveSchool(id: unknown): Promise<{ id: string; name: string } | null> {
  const sid = String(id ?? "").trim().toLowerCase();
  if (!sid || sid === MAIN_SCHOOL) return { id: MAIN_SCHOOL, name: mainSchoolName() };
  if (!SCHOOL_ID_RE.test(sid)) return null;
  // Оқу қатесі жоғары лақтырылады («қайталаңыз» деп жауап беріледі), «мектеп табылмады» деп көрсетілмейді
  const s = (await listSchools()).find((x) => x.id === sid);
  return s && s.active ? { id: s.id, name: s.name } : null;
}

export async function schoolName(id: string) {
  if (id === MAIN_SCHOOL) return mainSchoolName();
  try {
    return (await listSchools()).find((x) => x.id === id)?.name || id;
  } catch {
    return id;
  }
}
