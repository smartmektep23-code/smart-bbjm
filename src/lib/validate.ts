import type { Passage, Question } from "./types";
import { objectiveAllowed } from "./objectives";
import { sectionOf } from "./sections";

export interface Issue {
  id: string;
  level: "error" | "warning";
  message: string;
}

/** Қауіпсіз арифметикалық бағалау: тек сандар, амалдар және sqrt/pow/PI */
export function evalCalc(expr: string): number | null {
  const e = expr.replace(/\s+/g, "").replace(/,/g, ".").replace(/\^/g, "**").replace(/×/g, "*").replace(/:/g, "/");
  const stripped = e.replace(/sqrt|pow|PI|abs|round/g, "");
  if (!/^[0-9+\-*/().]*$/.test(stripped)) return null;
  try {
    const fn = new Function("sqrt", "pow", "PI", "abs", "round", `return (${e});`);
    const v = fn(Math.sqrt, Math.pow, Math.PI, Math.abs, Math.round);
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** Жауап нұсқасындағы бірінші санды алу: "1 250 тг" → 1250, "12,5 м" → 12.5, "3/4" → 0.75 */
/** Сурет мекенжайы: public/img ішіндегі файл немесе мұғалім жүктеген сығылған сурет (Google кестесінің ұяшығына сыюы керек) */
export const MAX_IMAGE_DATA = 40_000;
export function imageError(src: string): string | null {
  if (/^\/img\/[\w\-./]+\.(svg|png|jpe?g|webp)$/i.test(src) && !src.includes("..")) return null;
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src)) {
    return src.length <= MAX_IMAGE_DATA ? null : `Сурет тым үлкен (${Math.round(src.length / 1000)} мың таңба, шегі ${MAX_IMAGE_DATA / 1000} мың).`;
  }
  return "Сурет мекенжайы қате: /img/... файлы немесе PNG/JPEG/WebP сурет болуы керек.";
}

/** Барлық нұсқасы сан болса (өсу ретімен тұрады), реті өзгертілмейді */
export function numericOptions(options: string[]): boolean {
  return options.every((o) => optionNumber(o) !== null) && options.every((o) => /^[\s\d.,:\/−+-]*[^\d]{0,12}$/.test(o));
}

export function optionNumber(opt: string): number | null {
  if (/[√π]/.test(opt)) return null;
  const t = opt.replace(/(\d)[\s ](?=\d{3}\b)/g, "$1").replace(/(\d),(\d)/g, "$1.$2").replace(/−/g, "-");
  const m = /(-?\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?/.exec(t);
  if (!m) return null;
  const a = Number(m[1]);
  return m[2] ? a / Number(m[2]) : a;
}

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 1e-6);
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function shingles(s: string) {
  const w = norm(s).split(" ");
  const set = new Set<string>();
  for (let i = 0; i < w.length - 2; i++) set.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`);
  if (set.size === 0) set.add(w.join(" "));
  return set;
}
function jaccard(a: Set<string>, b: Set<string>) {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter || 1);
}

export function validateQuestion(q: Question, passages?: Map<string, Passage>): Issue[] {
  const out: Issue[] = [];
  const err = (message: string) => out.push({ id: q.id, level: "error", message });
  const warn = (message: string) => out.push({ id: q.id, level: "warning", message });

  if (!q.question?.trim()) err("Сұрақ мәтіні бос.");
  if (!Array.isArray(q.options) || (q.options.length !== 4 && q.options.length !== 5)) err("Жауап нұсқалары 4 (A–D) немесе 5 (A–E) болуы керек.");
  else {
    if (q.options.some((o) => !String(o).trim())) err("Бос жауап нұсқасы бар.");
    const n = q.options.map((o) => String(o).toLowerCase().replace(/\s+/g, " ").trim());
    if (new Set(n).size !== n.length) err("Жауап нұсқалары қайталанады.");
  }
  if (!Number.isInteger(q.correctAnswer) || q.correctAnswer < 0 || q.correctAnswer >= (q.options?.length || 0)) err("Дұрыс жауап индексі қате.");
  if (!q.explanation?.trim()) err("Түсіндірме жоқ.");
  if (!["easy", "medium", "hard"].includes(q.difficulty)) err("Күрделілік деңгейі easy/medium/hard болуы керек.");
  if (!q.topic?.trim()) err("Тақырып көрсетілмеген.");
  if (!q.objective?.trim()) err("Оқу мақсатының коды жоқ.");
  else if (!objectiveAllowed(q.grade, q.section, q.objective)) err(`Оқу мақсаты ${q.objective} осы бөлімнің спецификациясында жоқ.`);
  if (!sectionOf(q.grade, q.section)) err(`Белгісіз бөлім: ${q.section}`);
  if (!(q.points > 0)) err("Ұпай оң сан болуы керек.");
  if (q.source === "official" && !q.sourceRef) err("Ресми/жинақ тапсырмасының дереккөзі көрсетілмеген.");
  if (q.passageId && passages && !passages.has(q.passageId)) err(`Мәтін/контекст табылмады: ${q.passageId}`);
  if (q.image !== undefined) {
    const e = imageError(q.image);
    if (e) err(e);
    else if (!q.imageAlt?.trim()) warn("Суреттің қысқа сипаттамасы (alt) жоқ.");
  }

  const mixed = /[а-яёәғқңөұүһі][a-z]|[a-z][а-яёәғқңөұүһі]/i;
  if ([q.question, ...(q.options || []), q.explanation].some((t) => mixed.test(String(t || "")))) {
    err("Бір сөзде кирилл мен латын әріптері араласып тұр (терілім қатесі).");
  }

  if (q.calc) {
    const v = evalCalc(q.calc);
    const opt = q.options?.[q.correctAnswer];
    const on = opt !== undefined ? optionNumber(opt) : null;
    if (v === null) err(`Тексеру өрнегін есептеу мүмкін емес: ${q.calc}`);
    else if (on === null) err("Дұрыс жауапта сан табылмады, бірақ тексеру өрнегі берілген.");
    else if (!near(on, v)) err(`Жауап кілті қате: ${q.calc} = ${v}, ал дұрыс деп белгіленген нұсқа «${opt}».`);
    else {
      q.options.forEach((o, i) => {
        if (i !== q.correctAnswer) {
          const x = optionNumber(o);
          if (x !== null && near(x, v)) err(`Екі нұсқа бірдей дұрыс болып тұр: «${o}».`);
        }
      });
    }
  }
  return out;
}

export interface BankReport {
  issues: Issue[];
  duplicates: { a: string; b: string; similarity: number }[];
  stats: { total: number; byVariant: Record<string, { total: number; easy: number; medium: number; hard: number; sections: Record<string, number> }> };
}

export function validateBank(questions: Question[], passages: Passage[]): BankReport {
  const pmap = new Map(passages.map((p) => [p.id, p]));
  const issues: Issue[] = [];
  const ids = new Set<string>();
  for (const q of questions) {
    if (ids.has(q.id)) issues.push({ id: q.id, level: "error", message: "ID қайталанады." });
    ids.add(q.id);
    issues.push(...validateQuestion(q, pmap));
  }

  // Қайталанған/өте ұқсас сұрақтар (мәтін + нұсқалар бойынша)
  const duplicates: BankReport["duplicates"] = [];
  const sh = questions.map((q) => ({ q, s: shingles(`${q.question} ${q.options.join(" ")}`), key: norm(q.question) }));
  for (let i = 0; i < sh.length; i++) {
    for (let j = i + 1; j < sh.length; j++) {
      if (sh[i].q.grade !== sh[j].q.grade || (sh[i].q.lang ?? "kk") !== (sh[j].q.lang ?? "kk")) continue;
      const same = sh[i].key === sh[j].key && sh[i].q.passageId === sh[j].q.passageId;
      const sim = same ? 1 : jaccard(sh[i].s, sh[j].s);
      if (sim >= 0.8) duplicates.push({ a: sh[i].q.id, b: sh[j].q.id, similarity: Math.round(sim * 100) / 100 });
    }
  }
  for (const d of duplicates) {
    issues.push({ id: d.b, level: "error", message: `${d.a} сұрағымен қайталанады (ұқсастық ${Math.round(d.similarity * 100)}%).` });
  }

  const byVariant: BankReport["stats"]["byVariant"] = {};
  for (const q of questions) {
    const k = `${q.grade}-${q.variant}${q.lang === "ru" ? "-ru" : ""}`;
    byVariant[k] ||= { total: 0, easy: 0, medium: 0, hard: 0, sections: {} };
    const b = byVariant[k];
    b.total++;
    b[q.difficulty]++;
    b.sections[q.section] = (b.sections[q.section] || 0) + 1;
  }
  return { issues, duplicates, stats: { total: questions.length, byVariant } };
}
