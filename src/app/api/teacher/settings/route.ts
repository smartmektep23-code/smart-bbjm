import { NextResponse } from "next/server";
import { guard } from "@/lib/teacherApi";
import { getSettings, saveSettings } from "@/lib/store";
import { getBackend } from "@/lib/backend";
import { SECTIONS } from "@/lib/sections";
import type { Settings } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard(req);
  if (g instanceof NextResponse) return g;
  const school = g.school;
  return NextResponse.json({ settings: await getSettings(school), sections: SECTIONS, backend: getBackend().kind });
}

export async function PUT(req: Request) {
  const g = await guard(req, true);
  if (g instanceof NextResponse) return g;
  const school = g.school;
  try {
    const body = (await req.json()) as Settings;
    const saved = await saveSettings(school, body);
    return NextResponse.json({ settings: saved });
  } catch (e) {
    return NextResponse.json({ error: `Сақтау мүмкін болмады: ${(e as Error).message}` }, { status: 500 });
  }
}

/** Бір нұсқаны жариялау/жасыру */
export async function PATCH(req: Request) {
  const g = await guard(req, true);
  if (g instanceof NextResponse) return g;
  const school = g.school;
  const { key, published } = (await req.json()) as { key: string; published: boolean };
  if (!/^(4|9)-\d{1,2}(-ru)?$/.test(key)) return NextResponse.json({ error: "Кілт қате." }, { status: 400 });
  const s = await getSettings(school);
  const saved = await saveSettings(school, { ...s, published: { ...s.published, [key]: Boolean(published) } });
  return NextResponse.json({ settings: saved });
}
