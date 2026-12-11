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
export async function getBank(): Promise<Question[]> {
  let custom: Question[] = [];
  try {
    custom = await getCustomQuestions();
  } catch (e) {
    console.error("Мұғалім өзгерістерін оқу мүмкін болмады:", (e as Error).message);
  }
  const map = new Map<string, Question>();
  for (const q of builtinQuestions()) map.set(q.id, q);
  for (const q of custom) map.set(q.id, q);
  return [...map.values()];
}

/**
 * Нұсқаның тапсырмаларын баптау бойынша іріктеу.
 * scope = "all" — толық тест; әйтпесе тек бір бөлім.
 * Әр бөлімнен ID ретімен алғашқы count тапсырма алынады (белсенді емес тапсырмалар өткізіледі).
 */
export function pickQuestions(bank: Question[], grade: Grade, variant: number, scope: string, settings: Settings, lang: Lang = "kk") {
  const gs = settings.grades[String(grade) as "4" | "9"];
  const out: Question[] = [];
  let minutes = 0;
  for (const s of sectionsOf(grade)) {
    const ss = gs.sections[s.id];
    if (!ss?.enabled) continue;
    if (scope !== "all" && scope !== s.id) continue;
    const list = bank
      .filter((q) => q.grade === grade && q.variant === variant && (q.lang ?? "kk") === lang && q.section === s.id && !q.disabled)
      .sort((a, b) => a.id.localeCompare(b.id))
      .slice(0, ss.count);
    if (list.length) {
      out.push(...list);
      minutes += ss.minutes;
    }
  }
  return { questions: out, minutes };
}

export function toPublic(q: Question): PublicQuestion {
  return { id: q.id, section: q.section, topic: q.topic, question: q.question, options: q.options, points: q.points ?? 1, passageId: q.passageId };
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
