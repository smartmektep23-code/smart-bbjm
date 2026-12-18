import { NextResponse } from "next/server";
import { randomInt } from "crypto";
import { safeRoute } from "@/lib/http";
import { guard } from "@/lib/teacherApi";
import { getRoster, getSettings, saveRoster, type RosterEntry } from "@/lib/store";
import { CODE_RE, NAME_RE, normalizeName } from "@/lib/student";
import { RU_SUFFIX, classesOf } from "@/lib/types";

export const dynamic = "force-dynamic";
// Google кестесіне баяу сұрауларды қайталауға уақыт жетуі үшін
export const maxDuration = 60;

const MAX_ROWS = 3000;
// Шатастыруға болатын таңбалар жоқ (0/O, 1/I/L)
const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function genCode(taken: Set<string>) {
  for (;;) {
    const c = Array.from({ length: 6 }, () => ABC[randomInt(ABC.length)]).join("");
    if (!taken.has(c)) return c;
  }
}

async function allowedClasses(school: string) {
  const s = await getSettings(school);
  return [...classesOf("kk", s.classes), ...classesOf("ru", s.classes).map((c) => c + RU_SUFFIX)];
}

export const GET = safeRoute(async (req: Request) => {
  const g = await guard(req);
  if (g instanceof NextResponse) return g;
  const [roster, classes] = await Promise.all([getRoster(g.school), allowedClasses(g.school)]);
  return NextResponse.json({ roster, classes });
}, { detail: true });

/** Тізімді толық сақтау. Коды бос жолдарға код автоматты жасалады. Бір жол қате болса, ештеңе сақталмайды. */
export const PUT = safeRoute(async (req: Request) => {
  const g = await guard(req, true);
  if (g instanceof NextResponse) return g;
  let body: { roster?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Сұрау пішімі қате." }, { status: 400 });
  }
  if (!Array.isArray(body.roster)) return NextResponse.json({ error: "Тізім жоқ." }, { status: 400 });
  if (body.roster.length > MAX_ROWS) return NextResponse.json({ error: `Тізімде ${MAX_ROWS}-ден көп оқушы болмауы керек.` }, { status: 400 });
  const classes = new Set(await allowedClasses(g.school));
  const errors: string[] = [];
  const taken = new Set<string>();
  const rows = body.roster.map((x, i) => {
    const r = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    const name = normalizeName(String(r.name ?? ""));
    const className = String(r.className ?? "").trim();
    const code = String(r.code ?? "").trim().toUpperCase();
    const n = i + 1;
    if (!NAME_RE.test(name) || name.split(" ").length < 2) errors.push(`${n}-жол: аты-жөні толық емес немесе рұқсат етілмеген таңба бар («${name}»).`);
    if (!classes.has(className)) errors.push(`${n}-жол: «${className}» сыныбы мектеп баптауларында жоқ.`);
    if (code) {
      if (!CODE_RE.test(code)) errors.push(`${n}-жол: код 3–12 латын әрпі немесе цифрдан тұруы керек («${code}»).`);
      else if (taken.has(code)) errors.push(`${n}-жол: «${code}» коды қайталанады.`);
      taken.add(code);
    }
    return { name, className, code };
  });
  if (errors.length) return NextResponse.json({ error: "Тізімде қателер бар, ештеңе сақталмады.", errors: errors.slice(0, 30) }, { status: 400 });
  const list: RosterEntry[] = rows.map((r) => ({ ...r, code: r.code || genCode(taken) }));
  for (const r of list) taken.add(r.code);
  await saveRoster(g.school, list);
  return NextResponse.json({ roster: list });
}, { detail: true });
