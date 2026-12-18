import "server-only";
import { VARIANTS } from "@/data/variants";
import { getCustomQuestions } from "./store";
import type { Grade, Lang, Passage, PublicQuestion, Question, Settings, VariantFile } from "./types";
import { sectionsOf } from "./sections";

export function variantFile(grade: Grade, variant: number, lang: Lang = "kk"): VariantFile | undefined {
  return VARIANTS.find((v) => v.grade === grade && v.variant === variant && (v.lang ?? "kk") === lang);
}

export function builtinQuestions(): Question[] {
  return VARIANTS.flatMap((v) => v.questions);
}

export function allPassages(): Passage[] {
  return VARIANTS.flatMap((v) => v.passages);
}

/** Кіріктірілген база + мұғалім өзгерістері (бірдей ID — мұғалімнің нұсқасы басым) */
export async function getBank(school: string): Promise<Question[]> {
  // Оқу қатесі жоғары лақтырылады: мұғалім қосқан сұрақтарсыз бағаласа, олар бағаланбай қалып, ұпай қате шығар еді
  const custom = await getCustomQuestions(school);
  const map = new Map<string, Question>();
  for (const q of builtinQuestions()) map.set(q.id, q);
  for (const q of custom) map.set(q.id, q);
  return [...map.values()];
}

/**
 * Нұсқаның тапсырмаларын іріктеу.
 * scope = "all" — толық тест; әйтпесе тек бір бөлім.
 * official = true (Бақылау, Қорытынды сынақ): бөлім саны мен уақыты әрқашан ББЖМ стандарты бойынша
 *   (4-сынып 10/20/20, 9-сынып 15/20/8/7/8/7), мұғалімнің баптауы бұл режимдерге әсер етпейді.
 * Бөлімде стандарттан көп тапсырма болса (мысалы, мұғалім қосқан болса), әр әрекетте дәл стандарт санын
 *   іріктейміз: мәтінге байланған сұрақтар мәтінімен бірге алынады, қиындық үлесі сақталады.
 * random = false болса (санды көрсету үшін), ID ретімен алғашқылары алынады.
 */
export function pickQuestions(
  bank: Question[],
  grade: Grade,
  variant: number,
  scope: string,
  settings: Settings,
  lang: Lang = "kk",
  opts: { official?: boolean; random?: boolean } = {},
) {
  const gs = settings.grades[String(grade) as "4" | "9"];
  const out: Question[] = [];
  let minutes = 0;
  for (const s of sectionsOf(grade)) {
    const ss = opts.official ? { enabled: true, count: s.count, minutes: s.minutes } : gs.sections[s.id];
    if (!ss?.enabled) continue;
    if (scope !== "all" && scope !== s.id) continue;
    const pool = bank
      .filter((q) => q.grade === grade && q.variant === variant && (q.lang ?? "kk") === lang && q.section === s.id && !q.disabled)
      .sort((a, b) => a.id.localeCompare(b.id));
    const list = pool.length <= ss.count ? pool : opts.random ? drawBalanced(pool, ss.count) : firstUnits(pool, ss.count);
    if (list.length) {
      out.push(...list);
      minutes += ss.minutes;
    }
  }
  return { questions: out, minutes };
}

type Unit = Question[];
function unitsOf(pool: Question[]): Unit[] {
  const byPassage = new Map<string, Unit>();
  const units: Unit[] = [];
  for (const q of pool) {
    if (!q.passageId) units.push([q]);
    else if (byPassage.has(q.passageId)) byPassage.get(q.passageId)!.push(q);
    else {
      const u = [q];
      byPassage.set(q.passageId, u);
      units.push(u);
    }
  }
  return units;
}

/** Мәтін тобын бөлмей, ID ретімен алғашқы count тапсырма */
function firstUnits(pool: Question[], count: number): Question[] {
  const res: Question[] = [];
  for (const u of unitsOf(pool)) if (res.length + u.length <= count) res.push(...u);
  return res;
}

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/** Кездейсоқ, бірақ теңгерімді іріктеу: мәтін топтары толық алынады, жеке тапсырмаларда қиындық үлесі сақталады. */
function drawBalanced(pool: Question[], count: number): Question[] {
  const units = unitsOf(pool);
  const groups = units.filter((u) => u.length > 1 || u[0].passageId);
  const singles = units.filter((u) => !(u.length > 1 || u[0].passageId)).map((u) => u[0]);
  let best: Question[] = [];
  // Мәтін топтарынан санға ең жақын жиынды табамыз (бірнеше кездейсоқ әрекет)
  for (let t = 0; t < 60 && groups.length; t++) {
    const pick: Question[] = [];
    for (const g of shuffle(groups)) if (pick.length + g.length <= count) pick.push(...g);
    if (pick.length > best.length) best = pick;
    if (best.length === count) break;
  }
  const need = count - best.length;
  if (need > 0 && singles.length) {
    // Қиындық бойынша квота: пулдағы үлеске пропорционал
    const byD = new Map<string, Question[]>();
    for (const q of shuffle(singles)) byD.set(q.difficulty, [...(byD.get(q.difficulty) || []), q]);
    const chosen: Question[] = [];
    const quotas = [...byD.entries()].map(([d, qs]) => ({ d, qs, q: Math.floor((qs.length / singles.length) * need) }));
    for (const x of quotas) chosen.push(...x.qs.slice(0, x.q));
    const rest = shuffle(singles.filter((q) => !chosen.includes(q)));
    chosen.push(...rest.slice(0, need - chosen.length));
    best.push(...chosen);
  }
  const ids = new Set(best.map((q) => q.id));
  return pool.filter((q) => ids.has(q.id));
}

export function toPublic(q: Question): PublicQuestion {
  return {
    id: q.id, section: q.section, topic: q.topic, question: q.question, options: q.options, points: q.points ?? 1, passageId: q.passageId,
    ...(q.image ? { image: q.image, imageAlt: q.imageAlt || "" } : {}),
  };
}

export function passagesFor(questions: Question[]): Passage[] {
  const ids = new Set(questions.map((q) => q.passageId).filter(Boolean));
  const seen = new Set<string>();
  const res: Passage[] = [];
  for (const p of allPassages()) {
    if (ids.has(p.id) && !seen.has(p.id)) {
      seen.add(p.id);
      res.push(p);
    }
  }
  return res;
}
