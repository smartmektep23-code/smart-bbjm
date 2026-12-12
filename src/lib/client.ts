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
}

export const ATTEMPT_KEY = "sbjm_attempt";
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

export type { TestResult };

export function fmtTime(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}
