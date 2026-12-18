import "server-only";
import { getBackend, KvUnsupportedError } from "./backend";
import { passagesFor, toPublic } from "./bank";
import { verifyAttempt, type AttemptPayload } from "./attempt";
import { viewQuestion } from "./shuffle";
import { BREAK_SECONDS, planBlocks, sectionOf } from "./sections";
import { displayTitle } from "./titles";
import { MAIN_SCHOOL } from "./schools";
import { MODES, MODES_RU, type Question } from "./types";

/**
 * Оқушының аралық жауаптары серверде сақталады: компьютер өшіп қалса немесе оқушы басқа компьютерге
 * ауысса да, сол аты-жөні, сыныбы және коды арқылы кірсе, тест тоқтаған жерінен жалғасады.
 * Бір оқушы + бір тест (сынып деңгейі, нұсқа, режим, бөлім, тіл) = бір жазба.
 */
export function progressKey(p: { s?: string; sid: string; g: number; v: number; m: string; sc: string; l?: string }) {
  return `p:${p.s || MAIN_SCHOOL}:${p.sid}:${p.g}-${p.v}-${p.m}-${p.sc}-${p.l || "kk"}`;
}

/** Браузерден келетін аралық күй (қолтаңбалы белгілер серверде қайта тексеріледі) */
export interface ProgressData {
  answers: Record<string, number>;
  checks?: Record<string, unknown>;
  blocks?: unknown;
  save?: unknown;
  at: number;
}
interface Stored extends ProgressData {
  token: string;
}

/** Google ұяшығына 50 000 таңба сыяды */
const MAX_LEN = 45_000;

function cleanProgress(att: AttemptPayload, raw: Record<string, unknown>): ProgressData {
  const answers: Record<string, number> = {};
  const src = raw.answers && typeof raw.answers === "object" ? (raw.answers as Record<string, unknown>) : {};
  const ids = new Set(att.q);
  for (const [k, v] of Object.entries(src)) if (ids.has(k) && Number.isInteger(v) && (v as number) >= 0 && (v as number) < 10) answers[k] = v as number;
  const out: ProgressData = { answers, at: Date.now() };
  if (raw.checks && typeof raw.checks === "object" && att.m === "practice") out.checks = raw.checks as Record<string, unknown>;
  if (raw.blocks && typeof raw.blocks === "object") out.blocks = raw.blocks;
  if (raw.save && typeof raw.save === "object") out.save = raw.save;
  return out;
}

export type PutResult = "ok" | "unsupported" | "error";

export async function putProgress(att: AttemptPayload, token: string, raw: Record<string, unknown>): Promise<PutResult> {
  const data = cleanProgress(att, raw);
  let json = JSON.stringify({ ...data, token } satisfies Stored);
  if (json.length > MAX_LEN) json = JSON.stringify({ answers: data.answers, blocks: data.blocks, save: data.save, at: data.at, token });
  if (json.length > MAX_LEN) return "error";
  try {
    await getBackend().kvPut(progressKey(att), json);
    return "ok";
  } catch (e) {
    if (e instanceof KvUnsupportedError) return "unsupported";
    console.error("[SMART ББЖМ] Аралық жауаптарды сақтау қатесі:", (e as Error).message);
    return "error";
  }
}

export async function clearProgress(att: AttemptPayload) {
  try {
    await getBackend().kvPut(progressKey(att), null);
  } catch (e) {
    if (!(e instanceof KvUnsupportedError)) console.error("[SMART ББЖМ] Аралық жауаптарды өшіру қатесі:", (e as Error).message);
  }
}

/** Аяқталмаған тест бар болса — оның белгісі мен соңғы сақталған күйі. Мерзімі өтсе немесе қате болса — null. */
export async function findProgress(key: string, sid: string): Promise<{ att: AttemptPayload; token: string; data: ProgressData } | null> {
  let raw: string | null;
  try {
    raw = await getBackend().kvGet(key);
  } catch (e) {
    if (!(e instanceof KvUnsupportedError)) console.error("[SMART ББЖМ] Аралық жауаптарды оқу қатесі:", (e as Error).message);
    return null;
  }
  if (!raw) return null;
  let s: Stored;
  try {
    s = JSON.parse(raw) as Stored;
  } catch {
    return null;
  }
  const att = await verifyAttempt(s.token);
  // Белгінің мерзімі (аяқталу + 30 мин) өтпесе, тест ашылады: уақыты біткен болса, сақталған жауаптар бірден жіберіледі
  if (!att || att.sid !== sid) return null;
  return { att, token: s.token, data: { answers: s.answers || {}, checks: s.checks, blocks: s.blocks, save: s.save, at: s.at } };
}

/** Тест бетіне керекті деректер (жаңа тест пен жалғастырылған тест үшін бірдей) */
export function clientState(att: AttemptPayload, token: string, bankList: Question[]) {
  const lang = att.l === "ru" ? "ru" : "kk";
  const T = (kk: string, ru: string) => (lang === "ru" ? ru : kk);
  const bank = new Map(bankList.map((q) => [q.id, q]));
  const questions = att.q.map((id) => bank.get(id)).filter((q): q is Question => !!q);
  const official = att.m !== "practice";
  const sectionIds = [...new Set(questions.map((q) => q.section))];
  const sec = (id: string) => {
    const s = sectionOf(att.g, id)!;
    return lang === "ru" ? s.nameRu : s.name;
  };
  const names = new Map(planBlocks(att.g, sectionIds, () => 1, lang).map((b) => [b.id, b.name]));
  const blocks = (att.bl || []).map((b) => ({ id: b.id, name: names.get(b.id) || b.id, sections: b.s, seconds: b.t }));
  const durationSec = att.m === "practice" ? 0 : blocks.reduce((a, b) => a + b.seconds, 0) || Math.round((att.dl - att.st) / 1000);
  const modeName = MODES.find((m) => m.id === att.m)!.name;
  return {
    token, attemptId: att.aid, studentId: att.sid, name: att.n, className: att.c, grade: att.g, variant: att.v, mode: att.m, lang,
    modeName: T(modeName, MODES_RU[att.m].name), scope: att.sc,
    scopeName: att.sc === "all" ? T("Толық тест", "Полный тест") : sec(att.sc),
    testTitle: displayTitle(att.g, att.v, lang), startedAt: att.st, deadline: att.dl, durationSec,
    sections: sectionIds.map((id) => ({ id, name: sec(id) })),
    blocks, breakSec: BREAK_SECONDS,
    passages: passagesFor(questions),
    questions: questions.map((q) => toPublic(official ? viewQuestion(q, att.aid) : q)),
  };
}
