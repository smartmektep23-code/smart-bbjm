import "server-only";
import { getBackend } from "./backend";
import { CLASS_RE, type Question, type ResultRow, type Settings, type SectionSettings } from "./types";
import { FORMAT_VERSION, defaultSettings, sectionsOf } from "./sections";
import { MAIN_SCHOOL, schoolTab } from "./schools";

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

export async function appendResult(school: string, r: ResultRow) {
  const v = [
    r.date, r.studentId, r.name, r.className, String(r.variant), r.testTitle, r.mode, r.scope,
    String(r.total), String(r.correct), String(r.wrong), String(r.score), String(r.maxScore), String(r.percent),
    r.time, r.sectionsText, r.topicsText, r.wrongIds.join(","), r.attemptId,
  ];
  return getBackend().append(schoolTab(TABS.results, school), RESULT_HEADERS, v, { col: ATTEMPT_COL, key: r.attemptId });
}

export function parseTime(t: string): number {
  const m = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(String(t).trim());
  if (!m) return 0;
  return m[3] !== undefined ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : Number(m[1]) * 60 + Number(m[2]);
}

const num = (x: string | undefined) => Number(String(x ?? "").replace(",", ".")) || 0;

export async function listResults(school: string): Promise<ResultRow[]> {
  const rows = await getBackend().read(schoolTab(TABS.results, school));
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
// Әр мектептің өз кэші
const qCache = new Map<string, { at: number; data: Question[] }>();
const sCache = new Map<string, { at: number; data: Settings }>();
const rCache = new Map<string, { at: number; data: RosterEntry[] }>();
/**
 * Кэшпен оқу. Google кестесі уақытша жауап бермесе, ескі (бірақ бұрын сәтті оқылған) деректер қолданылады.
 * Ескі дерек жоқ болса, қате лақтырылады: бос/әдепкі мәнді кэштеп қою (мысалы, «нұсқа жарияланбаған»
 * немесе «оқушылар тізімі жоқ» деп 30 секунд бойы қате жауап беру) болмайды.
 */
async function cachedLoad<T>(m: Map<string, { at: number; data: T }>, k: string, load: () => Promise<T>): Promise<T> {
  const c = m.get(k);
  if (c && Date.now() - c.at < TTL) return c.data;
  try {
    const data = await load();
    m.set(k, { at: Date.now(), data });
    return data;
  } catch (e) {
    if (c) {
      console.warn(`[SMART ББЖМ] Кестені оқу қатесі, ескі деректер қолданылды: ${(e as Error).message}`);
      return c.data;
    }
    throw e;
  }
}

// ---------------- Мұғалім өзгерткен сұрақтар ----------------
export async function getCustomQuestions(school: string): Promise<Question[]> {
  return cachedLoad(qCache, school, async () => {
    const rows = await getBackend().read(schoolTab(TABS.questions, school));
    const data: Question[] = [];
    for (const r of rows.slice(1)) {
      try {
        if (r[1]) data.push({ ...(JSON.parse(r[1]) as Question), custom: true });
      } catch {
        /* бұзылған жол өткізіледі */
      }
    }
    return data;
  });
}

export async function saveCustomQuestions(school: string, list: Question[]) {
  const rows = [["ID", "JSON", "Сынып", "Нұсқа", "Бөлім", "Сұрақ", "Өшірілген"]];
  for (const q of list) {
    const { custom: _c, ...clean } = q;
    void _c;
    rows.push([q.id, JSON.stringify(clean), String(q.grade), String(q.variant), q.section, q.question.slice(0, 200), q.disabled ? "иә" : ""]);
  }
  await getBackend().overwrite(schoolTab(TABS.questions, school), rows);
  qCache.delete(school);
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
  // Мектептің өз сыныптары (бос болса — әдепкі тізім)
  if (input.classes && typeof input.classes === "object") {
    const clean = (xs: unknown) =>
      [...new Set((Array.isArray(xs) ? xs : []).map((x) => String(x).trim().toUpperCase()).filter((x) => CLASS_RE.test(x)))].slice(0, 40);
    const kk = clean(input.classes.kk);
    const ru = clean(input.classes.ru);
    if (kk.length || ru.length) d.classes = { kk, ru };
  }
  if (sameFormat && typeof input.format === "string" && input.format.trim()) d.format = input.format.trim().slice(0, 200);
  if (input.published && typeof input.published === "object") {
    for (const [k, v] of Object.entries(input.published)) if (/^(4|9)-\d{1,2}(-ru)?$/.test(k)) d.published[k] = Boolean(v);
  }
  return d;
}

export async function getSettings(school: string): Promise<Settings> {
  return cachedLoad(sCache, school, async () => {
    // Кестені оқу қатесі жоғары лақтырылады (әдепкі баптаулармен «нұсқа жарияланбаған» деп қате жауап бермеу үшін)
    const rows = await getBackend().read(schoolTab(TABS.settings, school));
    let data = defaultSettings();
    const row = rows.find((r) => r[0] === "settings");
    try {
      if (row?.[1]) data = sanitizeSettings(JSON.parse(row[1]));
    } catch (e) {
      console.error("Баптаулар JSON-ы бұзылған:", (e as Error).message);
    }
    // PUBLISHED_VARIANTS тек негізгі мектепке қолданылады: басқа мектептер нұсқаларын өздері жариялайды
    return school === MAIN_SCHOOL ? applyEnvPublished(data) : data;
  });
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

export async function saveSettings(school: string, s: Settings) {
  const clean = sanitizeSettings(s);
  await getBackend().overwrite(schoolTab(TABS.settings, school), [["Кілт", "JSON"], ["settings", JSON.stringify(clean)]]);
  const data = school === MAIN_SCHOOL ? applyEnvPublished(clean) : clean;
  sCache.set(school, { at: Date.now(), data });
  return data;
}

// ---------------- Оқушылар тізімі (міндетті емес) ----------------
export interface RosterEntry {
  code: string;
  name: string;
  className: string;
}

/** «Оқушылар» парағы толтырылса, тіркелу осы тізім бойынша тексеріледі. Бағандар: Код | Аты-жөні | Сыныбы */
export async function getRoster(school: string): Promise<RosterEntry[]> {
  const tab = schoolTab(TABS.students, school);
  // Оқу қатесі жоғары лақтырылады: бос тізімді кэштесе, тексеру 30 секундқа өшіп, оқушы ID басқаша есептелер еді
  return cachedLoad(rCache, school, async () => {
    const rows = await getBackend().read(tab);
    if (rows.length === 0) {
      // Тақырып жолын жазу — тек ыңғайлылық үшін, сәтсіз болса да тест жалғасады
      getBackend()
        .overwrite(tab, [["Код", "Аты-жөні", "Сыныбы"]])
        .catch((e) => console.warn("Оқушылар парағының тақырыбын жазу мүмкін болмады:", (e as Error).message));
    }
    return rows
      .slice(1)
      .filter((r) => r[0] && r[1] && r[2])
      .map((r) => ({ code: r[0].trim(), name: r[1].trim(), className: r[2].trim() }));
  });
}

export const ROSTER_HEADERS = ["Код", "Аты-жөні", "Сыныбы"];

/** Мұғалім панелінен оқушылар тізімін толық қайта жазу */
export async function saveRoster(school: string, list: RosterEntry[]) {
  await getBackend().overwrite(schoolTab(TABS.students, school), [ROSTER_HEADERS, ...list.map((r) => [r.code, r.name, r.className])]);
  rCache.set(school, { at: Date.now(), data: list });
}
