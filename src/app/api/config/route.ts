import { NextResponse } from "next/server";
import { getSettings } from "@/lib/store";
import { getBank, pickQuestions } from "@/lib/bank";
import { VARIANT_COUNT, VARIANT_TITLES, VARIANT_TITLES_RU, sectionsOf } from "@/lib/sections";
import { MODES, MODES_RU, asLang, publishKey, type Grade } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Оқушы бетіне арналған жария ақпарат (жауап кілттерінсіз). ?lang=ru — орыс сыныптарына арналған тест. */
export async function GET(req: Request) {
  const lang = asLang(new URL(req.url).searchParams.get("lang"));
  const ru = lang === "ru";
  const settings = await getSettings();
  const bank = await getBank();
  const grades = ([4, 9] as Grade[]).map((grade) => {
    const variants = [];
    for (let v = 1; v <= VARIANT_COUNT; v++) {
      // Бақылау/қорытынды — ББЖМ стандарты; дайындық — мұғалім баптауы бойынша
      const full = pickQuestions(bank, grade, v, "all", settings, lang, { official: true });
      const prac = pickQuestions(bank, grade, v, "all", settings, lang);
      const published = Boolean(settings.published[publishKey(grade, v, lang)]);
      variants.push({
        variant: v,
        title: ru ? VARIANT_TITLES_RU[v] : VARIANT_TITLES[v],
        available: published && full.questions.length > 0,
        ready: full.questions.length > 0,
        questionCount: full.questions.length,
        practiceCount: prac.questions.length,
        minutes: full.minutes,
        sections: sectionsOf(grade)
          .map((s) => {
            const p = pickQuestions(bank, grade, v, s.id, settings, lang, { official: true });
            const pp = pickQuestions(bank, grade, v, s.id, settings, lang);
            return { id: s.id, name: ru ? s.nameRu : s.name, count: p.questions.length, practiceCount: pp.questions.length, minutes: p.minutes };
          })
          .filter((s) => s.count > 0 || s.practiceCount > 0),
      });
    }
    return { grade, variants };
  });
  const modes = MODES.map((m) => (ru ? { id: m.id, ...MODES_RU[m.id] } : m));
  return NextResponse.json({ lang, grades, modes, format: settings.format });
}
