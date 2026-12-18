import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { getSecretKey } from "./secret";
import type { Grade, Lang, Mode } from "./types";

export interface AttemptPayload {
  aid: string; // әрекет ID
  sid: string; // оқушы ID
  n: string; // аты-жөні
  c: string; // сыныбы
  g: Grade;
  v: number;
  m: Mode;
  sc: string; // "all" немесе бөлім ID
  q: string[];
  st: number; // басталған уақыт (ms)
  dl: number; // аяқталу мерзімі (ms)
  l?: Lang; // тест тілі
  s?: string; // мектеп ID (жоқ болса — негізгі мектеп)
  /** Блоктар (бақылау/қорытынды режимінде): id, бөлімдері, уақыты (с) */
  bl?: { id: string; s: string[]; t: number }[];
  /** 1 — жауап нұсқаларының реті араластырылған (бақылау/қорытынды) */
  sh?: 1;
}

/** Әрекеттің жауап нұсқаларын араластыру кілті (араластырылмаса — бос) */
export const shuffleSeed = (att: AttemptPayload) => (att.sh ? att.aid : "");

/** Блок жабылғанда жауаптар осы қолтаңбалы белгіге бекітіледі — кейін өзгертуге болмайды. */
export interface BlockLock {
  aid: string;
  i: number; // блок реті
  a: Record<string, number>; // жауаптар
  u: number; // жұмсалған уақыт (с)
  at: number; // жабылған уақыт (ms)
  p?: string; // алдыңғы блок белгісінің хэші (тізбек: блокты қайта жабуға болмайды)
}
export interface BlockOpen {
  aid: string;
  i: number;
  at: number; // блок басталған уақыт (ms)
  p: string; // алдыңғы блок белгісінің хэші
}
/**
 * Ағымдағы блок жауаптарының аралық көшірмесі: оқушы беттен шығып кетіп, блок уақыты өткен соң оралса да,
 * уақытында берген жауаптары осы қолтаңбалы көшірме арқылы қабылданады.
 */
export interface BlockSave {
  aid: string;
  i: number; // блок реті
  o: string; // блоктың «ашу» белгісінің хэші (1-блокта бос)
  a: Record<string, number>;
  at: number; // сақталған уақыт (ms)
}
/** Блок уақыты біткеннен кейін желі кідірісіне берілетін қосымша уақыт */
export const BLOCK_GRACE_MS = 90_000;

async function signTyped(typ: string, p: object, expMs: number) {
  return new SignJWT({ ...p, typ })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(expMs / 1000))
    .sign(getSecretKey());
}
async function verifyTyped<T>(typ: string, token: unknown): Promise<T | null> {
  if (typeof token !== "string" || !token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    return payload.typ === typ ? (payload as unknown as T) : null;
  } catch {
    return null;
  }
}
export const signBlockLock = (p: BlockLock, att: AttemptPayload) => signTyped("block-lock", p, att.dl + 30 * 60_000);
export const verifyBlockLock = (t: unknown) => verifyTyped<BlockLock>("block-lock", t);
export const signBlockOpen = (p: BlockOpen, att: AttemptPayload) => signTyped("block-open", p, att.dl + 30 * 60_000);
export const verifyBlockOpen = (t: unknown) => verifyTyped<BlockOpen>("block-open", t);

export const signBlockSave = (p: BlockSave, att: AttemptPayload) => signTyped("block-save", p, att.dl + 30 * 60_000);
export const verifyBlockSave = (t: unknown) => verifyTyped<BlockSave>("block-save", t);

export async function signAttempt(p: AttemptPayload) {
  return new SignJWT({ ...p, typ: "attempt" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor((p.dl + 30 * 60_000) / 1000))
    .sign(getSecretKey());
}

export async function verifyAttempt(token: string): Promise<AttemptPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (payload.typ !== "attempt") return null;
    return payload as unknown as AttemptPayload;
  } catch {
    return null;
  }
}

export function formatDate(d = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Almaty",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value || "";
  return `${g("year")}-${g("month")}-${g("day")} ${g("hour")}:${g("minute")}`;
}

export function formatDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
