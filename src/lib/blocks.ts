import "server-only";
import { createHash } from "node:crypto";
import { BREAK_SECONDS } from "./sections";
import { BLOCK_GRACE_MS, verifyBlockLock, verifyBlockOpen, verifyBlockSave, type AttemptPayload, type BlockLock } from "./attempt";
import type { Question } from "./types";

/** Блоктағы сұрақтар ID-лері (тест ретімен) */
export function blockQuestionIds(att: AttemptPayload, index: number, bank: Map<string, Question>): string[] {
  const b = att.bl?.[index];
  if (!b) return [];
  return att.q.filter((id) => {
    const q = bank.get(id);
    return q ? b.s.includes(q.section) : false;
  });
}

/** Блоктың басталған уақыты: 1-блок — тест басталған сәт, қалғаны — қолтаңбалы «ашу» белгісі бойынша. */
export async function blockOpenedAt(att: AttemptPayload, index: number, openToken: unknown): Promise<{ at: number; p?: string } | null> {
  if (index === 0) return { at: att.st };
  const o = await verifyBlockOpen(openToken);
  return o && o.aid === att.aid && o.i === index ? { at: o.at, p: o.p } : null;
}

/** Белгінің қысқа хэші — келесі блок осы хэш арқылы алдыңғы блоктың нақты бір белгісіне байланады. */
export function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("base64url").slice(0, 22);
}

/**
 * Жабылған блоктар тізбегін тексереді: 0,1,…,k-1 блоктары үзіліссіз және әрқайсысы алдыңғы блоктың
 * дәл сол белгісіне байланған болуы керек. Тізбек үзілген жерден кейінгі белгілер ескерілмейді.
 */
export async function verifiedLocks(
  att: AttemptPayload,
  tokens: unknown,
  tip?: { i: number; p?: string } | null,
): Promise<{ locks: BlockLock[]; lastHash: string | null }> {
  const byIndex = new Map<number, { l: BlockLock; t: string }[]>();
  if (Array.isArray(tokens)) {
    for (const t of tokens.slice(0, 10)) {
      const l = await verifyBlockLock(t);
      if (l && l.aid === att.aid) byIndex.set(l.i, [...(byIndex.get(l.i) || []), { l, t: t as string }]);
    }
  }
  // Барлық үзіліссіз тізбектер (0-блоктан бастап, әрқайсысы алдыңғы белгіге байланған)
  const n = att.bl?.length ?? 0;
  const chains: { locks: BlockLock[]; lastHash: string | null }[] = [{ locks: [], lastHash: null }];
  const walk = (i: number, prev: BlockLock[], prevHash: string | null) => {
    if (i >= n) return;
    for (const c of byIndex.get(i) || []) {
      if (i === 0 ? c.l.p : c.l.p !== prevHash) continue;
      const locks = [...prev, c.l];
      const h = tokenHash(c.t);
      chains.push({ locks, lastHash: h });
      walk(i + 1, locks, h);
    }
  };
  walk(0, [], null);
  // Ағымдағы блоктың «ашу» белгісі тізбектің соңын нақты көрсетеді: тек соған сәйкес тізбек қабылданады
  if (tip && tip.i > 0) {
    const hit = chains.find((c) => c.locks.length === tip.i && c.lastHash === tip.p);
    if (hit) return hit;
  }
  return chains.reduce((a, c) => (c.locks.length > a.locks.length ? c : a));
}

/** Келесі блокты ашу уақыты: үзіліс біткенше оқушы ерте бастай алады, кешіксе — блок үзіліс соңында басталған деп саналады. */
export function nextOpenAt(prev: BlockLock, now: number) {
  return Math.min(now, prev.at + BREAK_SECONDS * 1000);
}

export function blockExpired(openedAt: number, seconds: number, now: number) {
  return now > openedAt + seconds * 1000 + BLOCK_GRACE_MS;
}

export function pickAnswers(raw: unknown, ids: string[], bank: Map<string, Question>): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== "object") return out;
  const src = raw as Record<string, unknown>;
  for (const id of ids) {
    const v = src[id];
    const q = bank.get(id);
    if (q && typeof v === "number" && Number.isInteger(v) && v >= 0 && v < q.options.length) out[id] = v;
  }
  return out;
}

/** Блоктың «ашу» белгісінің хэші (1-блокта белгі жоқ) */
export const openHash = (index: number, open: unknown) => (index === 0 || typeof open !== "string" || !open ? "" : tokenHash(open));

/**
 * Блок уақыты өтіп кеткенде қабылданатын жауаптар: тек блок уақыты ішінде серверде қол қойылған соңғы көшірмеден.
 * Көшірме осы әрекетке, осы блокқа және блоктың дәл осы «ашу» белгісіне тиесілі болуы керек.
 */
export async function savedAnswers(
  att: AttemptPayload, index: number, open: unknown, saveToken: unknown, ids: string[], bank: Map<string, Question>,
): Promise<Record<string, number>> {
  const s = await verifyBlockSave(saveToken);
  if (!s || s.aid !== att.aid || s.i !== index || s.o !== openHash(index, open)) return {};
  return pickAnswers(s.a, ids, bank);
}

/** Көшірмеге жазылатын жауаптар: тек осы тесттің сұрақтары, бүтін сан 0–9 */
export function cleanAnswers(raw: unknown, ids: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== "object") return out;
  const src = raw as Record<string, unknown>;
  for (const id of ids) {
    const v = src[id];
    if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 10) out[id] = v;
  }
  return out;
}
