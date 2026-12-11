import { NextResponse } from "next/server";
import { getSettings } from "@/lib/store";
import { getBank, pickQuestions } from "@/lib/bank";
import { VARIANT_COUNT, VARIANT_TITLES, sectionsOf } from "@/lib/sections";
import { MODES, type Grade } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Оқушы бетіне арналған жария ақпарат (жауап кілттерінсіз) */
export async function GET() {
  const settings = await getSettings();
  const bank = await getBank();
  const grades = ([4, 9] as Grade[]).map((grade) => {
    const variants = [];
    for (let v = 1; v <= VARIANT_COUNT; v++) {
      const full = pickQuestions(bank, grade, v, "all", settings);
      const published = Boolean(settings.published[`${grade}-${v}`]);
      variants.push({
        variant: v,
        title: VARIANT_TITLES[v],
        available: published && full.questions.length > 0,
        questionCount: full.questions.length,
        minutes: full.minutes,
        sections: sectionsOf(grade)
          .map((s) => {
            const p = pickQuestions(bank, grade, v, s.id, settings);
            return { id: s.id, name: s.name, count: p.questions.length, minutes: p.minutes };
          })
          .filter((s) => s.count > 0),
      });
    }
    return { grade, variants };
  });
  return NextResponse.json({ grades, modes: MODES, format: settings.format });
}
