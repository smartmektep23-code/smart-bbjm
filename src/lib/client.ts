import type { Passage, PublicQuestion, TestResult, Mode } from "./types";

export interface AttemptState {
  token: string;
  attemptId: string;
  studentId: string;
  name: string;
  className: string;
  grade: 4 | 9;
  variant: number;
  mode: Mode;
  modeName: string;
  scope: string;
  scopeName: string;
  testTitle: string;
  startedAt: number;
  deadline: number;
  durationSec: number;
  sections: { id: string; name: string }[];
  /** Бақылау/қорытынды режимінде: ББЖМ блоктары (әрқайсысының өз таймері) */
  blocks?: { id: string; name: string; sections: string[]; seconds: number }[];
  breakSec?: number;
  /** Сервер уақыты − құрылғы уақыты (ms) */
  clockOffset?: number;
  passages: Passage[];
  questions: PublicQuestion[];
  /** Құрылғыда ғана: оқушы коды мен мектеп (тестті қайта жалғастыру үшін) */
  code?: string;
  school?: string;
}

/** Ескі нұсқа: әрекет sessionStorage-та сақталатын (бет жабылса, жоғалатын) */
export const ATTEMPT_KEY = "sbjm_attempt";
/** Ағымдағы әрекет ID (localStorage) */
export const CURRENT_KEY = "sbjm_current";
export const attemptKey = (aid: string) => `sbjm_att_${aid}`;
export const saveKey = (aid: string) => `sbjm_save_${aid}`;
export const RESULT_KEY = "sbjm_result";
export const answersKey = (aid: string) => `sbjm_answers_${aid}`;
export const checksKey = (aid: string) => `sbjm_checks_${aid}`;
export const blocksKey = (aid: string) => `sbjm_blocks_${aid}`;

/** Блок күйі: ағымдағы блок, кезең (жұмыс/үзіліс), серверден алынған қолтаңбалы белгілер */
export interface BlockState {
  index: number;
  phase: "run" | "break";
  open: string;
  openedAt: number;
  closedAt?: number;
  locks: string[];
  late?: boolean;
}

export function load<T>(storage: Storage, key: string): T | null {
  try {
    const v = storage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

/** Әрекет мерзімі өткен соң сервер оны қабылдамайды (белгі мерзімі: аяқталу + 30 мин) */
const EXPIRE_MS = 30 * 60_000;

/**
 * Тест әрекеті localStorage-та сақталады: бет жабылса, қайта жүктелсе немесе телефон бетті жауып тастаса да
 * оқушы сол сілтеме арқылы оралып, тоқтаған жерінен жалғастырады.
 */
export function saveAttempt(a: AttemptState) {
  try {
    localStorage.setItem(attemptKey(a.attemptId), JSON.stringify(a));
    localStorage.setItem(CURRENT_KEY, a.attemptId);
  } catch {
    // Жад толы болса — кем дегенде осы бет үшін сақтаймыз
    sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify(a));
  }
}

export function loadCurrentAttempt(): AttemptState | null {
  const aid = localStorage.getItem(CURRENT_KEY);
  const a = aid ? load<AttemptState>(localStorage, attemptKey(aid)) : null;
  if (a && Date.now() < a.deadline + EXPIRE_MS) return a;
  const old = load<AttemptState>(sessionStorage, ATTEMPT_KEY);
  if (old && Date.now() < old.deadline + EXPIRE_MS) {
    sessionStorage.removeItem(ATTEMPT_KEY);
    saveAttempt(old);
    return old;
  }
  return null;
}

export function clearAttempt(aid: string) {
  for (const k of [attemptKey(aid), answersKey(aid), checksKey(aid), blocksKey(aid), saveKey(aid)]) localStorage.removeItem(k);
  if (localStorage.getItem(CURRENT_KEY) === aid) localStorage.removeItem(CURRENT_KEY);
  sessionStorage.removeItem(ATTEMPT_KEY);
}

/** Серверде сақталған аралық күй (басқа компьютерден жалғастырғанда) */
export interface ServerProgress {
  answers?: Record<string, number>;
  checks?: unknown;
  blocks?: unknown;
  save?: unknown;
  at?: number;
}
/** Тест серверден жалғастырылғанын тест бетінде бір рет хабарлау үшін */
export const RESUMED_KEY = "sbjm_resumed";

/**
 * Серверден келген аралық күйді құрылғыға жазады. Осы құрылғыда сол әрекеттің жауаптары бұрыннан бар болса,
 * олар жаңарақ болғандықтан өзгертілмейді.
 */
export function restoreProgress(a: AttemptState, p: ServerProgress | undefined) {
  const id = a.attemptId;
  const has = localStorage.getItem(answersKey(id)) !== null;
  saveAttempt(a);
  if (has || !p) return;
  if (p.answers) localStorage.setItem(answersKey(id), JSON.stringify(p.answers));
  if (p.checks) localStorage.setItem(checksKey(id), JSON.stringify(p.checks));
  if (p.blocks) localStorage.setItem(blocksKey(id), JSON.stringify(p.blocks));
  if (p.save) localStorage.setItem(saveKey(id), JSON.stringify(p.save));
  sessionStorage.setItem(RESUMED_KEY, JSON.stringify({ id, n: Object.keys(p.answers || {}).length, at: p.at || 0 }));
}

/** Осы құрылғыдағы аяқталмаған әрекеттер (мерзімі өткендері өшіріледі) */
export function unfinishedAttempts(): AttemptState[] {
  const out: AttemptState[] = [];
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith("sbjm_att_")) keys.push(k);
  }
  for (const k of keys) {
    const a = load<AttemptState>(localStorage, k);
    if (!a || Date.now() >= a.deadline + EXPIRE_MS) clearAttempt(k.slice("sbjm_att_".length));
    else out.push(a);
  }
  return out.sort((x, y) => y.startedAt - x.startedAt);
}

export function selectAttempt(a: AttemptState) {
  localStorage.setItem(CURRENT_KEY, a.attemptId);
}

export type { TestResult };

export function fmtTime(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}
