import "server-only";
import { getBackend } from "./backend";
import type { Question, ResultRow, Settings, SectionSettings } from "./types";
import { FORMAT_VERSION, defaultSettings, sectionsOf } from "./sections";

export const TABS = {
  results: "Нәтижелер",
  questions: "Сұрақтар",
  settings: "Баптаулар",
  students: "Оқушылар",
};

export const RESULT_HEADERS = [
  "Тапсырылған күні", "Оқушы ID", "Аты-жөні", "Сыныбы", "Нұсқа нөмірі", "Тест атауы", "Режим", "Бөлім",
  "Жалпы сұрақ саны", "Дұрыс жауап саны", "Қате жауап саны", "Жинаған балл", "Максималды балл", "Пайыздық нәтиже",
  "Жұмсалған уақыт", "Пәндер бойынша нәтижелер", "Тақырыптық талдау", "Қате жауап берген сұрақтар ID", "Әрекет ID",
];
const ATTEMPT_COL = 18;

export async function appendResult(r: ResultRow) {
  const v = [
    r.date, r.studentId, r.name, r.className, String(r.variant), r.testTitle, r.mode, r.scope,
    String(r.total), String(r.correct), String(r.wrong), String(r.score), String(r.maxScore), String(r.percent),
    r.time, r.sectionsText, r.topicsText, r.wrongIds.join(","), r.attemptId,
  ];
  return getBackend().append(TABS.results, RESULT_HEADERS, v, { col: ATTEMPT_COL, key: r.attemptId });
}

export function parseTime(t: string): number {
  const m = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(String(t).trim());
  if (!m) return 0;
  return m[3] !== undefined ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : Number(m[1]) * 60 + Number(m[2]);
}

const num = (x: string | undefined) => Number(String(x ?? "").replace(",", ".")) || 0;

export async function listResults(): Promise<ResultRow[]> {
  const rows = await getBackend().read(TABS.results);
  return rows
    .slice(1)
    .filter((r) => r.some((c) => c))
    .map((r) => ({
      date: r[0] || "", studentId: r[1] || "", name: r[2] || "", className: r[3] || "",
      variant: num(r[4]), testTitle: r[5] || "", mode: r[6] || "", scope: r[7] || "",
      total: num(r[8]), correct: num(r[9]), wrong: num(r[10]), score: num(r[11]), maxScore: num(r[12]),
      percent: num(r[13]), time: r[14] || "", timeSec: parseTime(r[14] || ""),
      sectionsText: r[15] || "", topicsText: r[16] || "",
      wrongIds: (r[17] || "").split(",").map((s) => s.trim()).filter(Boolean), attemptId: r[18] || "",
    }));
}

// ---------------- Кэш ----------------
const TTL = 30_000;
let qCache: { at: number; data: Question[] } | null = null;
let sCache: { at: number; data: Settings } | null = null;
let rCache: { at: number; data: RosterEntry[] } | null = null;

// ---------------- Мұғалім өзгерткен сұрақтар ----------------
export async function getCustomQuestions(): Promise<Question[]> {
  if (qCache && Date.now() - qCache.at < TTL) return qCache.data;
  const rows = await getBackend().read(TABS.questions);
  const data: Question[] = [];
  for (const r of rows.slice(1)) {
    try {
      if (r[1]) data.push({ ...(JSON.parse(r[1]) as Question), custom: true });
    } catch {
      /* бұзылған жол өткізіледі */
    }
  }
  qCache = { at: Date.now(), data };
  return data;
}

export async function saveCustomQuestions(list: Question[]) {
  const rows = [["ID", "JSON", "Сынып", "Нұсқа", "Бөлім", "Сұрақ", "Өшірілген"]];
  for (const q of list) {
    const { custom: _c, ...clean } = q;
    void _c;
    rows.push([q.id, JSON.stringify(clean), String(q.grade), String(q.variant), q.section, q.question.slice(0, 200), q.disabled ? "иә" : ""]);
  }
  await getBackend().overwrite(TABS.questions, rows);
  qCache = null;
}

// ---------------- Баптаулар ----------------
export function sanitizeSettings(input: Partial<Settings>): Settings {
  const d = defaultSettings();
  // Формат ауысқанда (мысалы, 2021 → 2025) ескі бөлім саны мен уақыты қолданылмайды, тек жариялау мен режим баптаулары сақталады
  const sameFormat = input.formatVersion === FORMAT_VERSION;
  const clamp = (n: unknown, a: number, b: number, def: number) => {
    const x = Math.round(Number(n));
    return Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : def;
  };
  for (const g of ["4", "9"] as const) {
    const src = input.grades?.[g];
    if (!src) continue;
    d.grades[g].finalOneAttempt = src.finalOneAttempt ?? d.grades[g].finalOneAttempt;
    d.grades[g].finalShowAnswers = src.finalShowAnswers ?? d.grades[g].finalShowAnswers;
    for (const s of sectionsOf(Number(g) as 4 | 9)) {
      const ss: Partial<SectionSettings> = (sameFormat && src.sections?.[s.id]) || {};
      const def = d.grades[g].sections[s.id];
      d.grades[g].sections[s.id] = {
        enabled: ss.enabled ?? def.enabled,
        count: clamp(ss.count, 1, 100, def.count),
        minutes: clamp(ss.minutes, 1, 300, def.minutes),
      };
    }
  }
  if (sameFormat && typeof input.format === "string" && input.format.trim()) d.format = input.format.trim().slice(0, 200);
  if (input.published && typeof input.published === "object") {
    for (const [k, v] of Object.entries(input.published)) if (/^(4|9)-\d{1,2}(-ru)?$/.test(k)) d.published[k] = Boolean(v);
  }
  return d;
}

export async function getSettings(): Promise<Settings> {
  if (sCache && Date.now() - sCache.at < TTL) return sCache.data;
  let data = defaultSettings();
  try {
    const rows = await getBackend().read(TABS.settings);
    const row = rows.find((r) => r[0] === "settings");
    if (row?.[1]) data = sanitizeSettings(JSON.parse(row[1]));
  } catch (e) {
    console.error("Баптауларды оқу қатесі:", (e as Error).message);
  }
  data = applyEnvPublished(data);
  sCache = { at: Date.now(), data };
  return data;
}

/**
 * PUBLISHED_VARIANTS орта айнымалысы: мұғалім панелінен тыс жариялау.
 * "all" — барлық нұсқа; немесе "4-1,4-2,9-1" түріндегі тізім. Бұл нұсқалар әрқашан ашық тұрады.
 */
function applyEnvPublished(s: Settings): Settings {
  const raw = (process.env.PUBLISHED_VARIANTS || "").trim();
  if (!raw) return s;
  const published = { ...s.published };
  if (raw.toLowerCase() === "all") {
    for (const g of [4, 9]) for (let v = 1; v <= 10; v++) {
      published[`${g}-${v}`] = true;
      published[`${g}-${v}-ru`] = true;
    }
  } else {
    for (const k of raw.split(/[\s,;]+/)) if (/^(4|9)-\d{1,2}(-ru)?$/.test(k)) published[k] = true;
  }
  return { ...s, published };
}

export async function saveSettings(s: Settings) {
  const clean = sanitizeSettings(s);
  await getBackend().overwrite(TABS.settings, [["Кілт", "JSON"], ["settings", JSON.stringify(clean)]]);
  sCache = null;
  return applyEnvPublished(clean);
}

// ---------------- Оқушылар тізімі (міндетті емес) ----------------
export interface RosterEntry {
  code: string;
  name: string;
  className: string;
}

/** «Оқушылар» парағы толтырылса, тіркелу осы тізім бойынша тексеріледі. Бағандар: Код | Аты-жөні | Сыныбы */
export async function getRoster(): Promise<RosterEntry[]> {
  if (rCache && Date.now() - rCache.at < TTL) return rCache.data;
  let data: RosterEntry[] = [];
  try {
    const rows = await getBackend().read(TABS.students);
    if (rows.length === 0) await getBackend().overwrite(TABS.students, [["Код", "Аты-жөні", "Сыныбы"]]);
    data = rows
      .slice(1)
      .filter((r) => r[0] && r[1] && r[2])
      .map((r) => ({ code: r[0].trim(), name: r[1].trim(), className: r[2].trim() }));
  } catch (e) {
    console.error("Оқушылар тізімін оқу қатесі:", (e as Error).message);
  }
  rCache = { at: Date.now(), data };
  return data;
}
