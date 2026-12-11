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
}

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
