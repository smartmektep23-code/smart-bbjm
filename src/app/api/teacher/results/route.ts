import { NextResponse } from "next/server";
import { safeRoute } from "@/lib/http";
import { guard } from "@/lib/teacherApi";
import { listResults } from "@/lib/store";
import { getBank } from "@/lib/bank";
import { getBackend } from "@/lib/backend";

export const dynamic = "force-dynamic";
// Google кестесіне баяу сұрауларды қайталауға уақыт жетуі үшін
export const maxDuration = 60;

export const GET = safeRoute(async (req: Request) => {
  const g = await guard(req);
  if (g instanceof NextResponse) return g;
  const school = g.school;
  try {
    const [results, bank] = await Promise.all([listResults(school), getBank(school)]);
    const meta: Record<string, { s: string; t: string; x: string; g: number; v: number }> = {};
    for (const q of bank) meta[q.id] = { s: q.section, t: q.topic, x: q.question.slice(0, 140), g: q.grade, v: q.variant };
    return NextResponse.json({ results, meta, backend: getBackend().kind });
  } catch (e) {
    return NextResponse.json({ error: `Нәтижелерді оқу мүмкін болмады: ${(e as Error).message}` }, { status: 502 });
  }
}, { detail: true });
