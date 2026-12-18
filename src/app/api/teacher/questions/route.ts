import { NextResponse } from "next/server";
import { safeRoute } from "@/lib/http";
import { guard } from "@/lib/teacherApi";
import { allPassages, builtinQuestions, getBank } from "@/lib/bank";
import { getCustomQuestions, getSettings, saveCustomQuestions } from "@/lib/store";
import { validateBank, validateQuestion } from "@/lib/validate";
import { asLang, publishKey, type Question } from "@/lib/types";

export const dynamic = "force-dynamic";
// Google кестесіне баяу сұрауларды қайталауға уақыт жетуі үшін
export const maxDuration = 60;

export const GET = safeRoute(async (req: Request) => {
  const g = await guard(req);
  if (g instanceof NextResponse) return g;
  const school = g.school;
  const url = new URL(req.url);
  const grade = Number(url.searchParams.get("grade") || 4);
  const variant = Number(url.searchParams.get("variant") || 1);
  const lang = asLang(url.searchParams.get("lang"));
  const bank = await getBank(school);
  const builtinIds = new Set(builtinQuestions().map((q) => q.id));
  const passages = allPassages();
  const report = validateBank(bank, passages);
  const qs = bank.filter((q) => q.grade === grade && q.variant === variant && (q.lang ?? "kk") === lang).sort((a, b) => a.id.localeCompare(b.id));
  const ids = new Set(qs.map((q) => q.id));
  const settings = await getSettings(school);
  const counts: Record<string, number> = {};
  for (const q of bank) {
    const k = publishKey(q.grade, q.variant, q.lang ?? "kk");
    counts[k] = (counts[k] || 0) + (q.disabled ? 0 : 1);
  }
  return NextResponse.json({
    questions: qs.map((q) => ({ ...q, builtin: builtinIds.has(q.id) })),
    passages: passages.filter((p) => qs.some((q) => q.passageId === p.id)),
    issues: report.issues.filter((i) => ids.has(i.id)),
    totals: { all: bank.length, issues: report.issues.filter((i) => i.level === "error").length, duplicates: report.duplicates.length },
    counts,
    published: settings.published,
  });
}, { detail: true });

/** Сұрақты қосу немесе өзгерту (мұғалім өзгерісі ретінде сақталады) */
export const POST = safeRoute(async (req: Request) => {
  const g = await guard(req, true);
  if (g instanceof NextResponse) return g;
  const school = g.school;
  const body = (await req.json()) as Partial<Question>;
  const bank = await getBank(school);
  const existing = body.id ? bank.find((q) => q.id === body.id) : undefined;
  const grade = (existing?.grade ?? Number(body.grade)) as 4 | 9;
  const variant = existing?.variant ?? Number(body.variant);
  const lang = existing?.lang ?? asLang(body.lang);
  let id = body.id;
  if (!existing) {
    const pfx = `G${grade}-V${String(variant).padStart(2, "0")}${lang === "ru" ? "-RU" : ""}-T`;
    const n = bank.filter((q) => q.id.startsWith(pfx)).length + 1;
    id = `${pfx}${String(n).padStart(3, "0")}`;
  }
  const q: Question = {
    ...(existing || {}),
    id: id!,
    grade,
    variant,
    section: String(body.section ?? existing?.section ?? ""),
    subject: String(body.subject ?? existing?.subject ?? ""),
    topic: String(body.topic ?? "").trim(),
    objective: String(body.objective ?? "").trim(),
    difficulty: (body.difficulty ?? "medium") as Question["difficulty"],
    question: String(body.question ?? "").trim(),
    options: (body.options ?? []).map((o) => String(o).trim()),
    correctAnswer: Number(body.correctAnswer),
    explanation: String(body.explanation ?? "").trim(),
    points: Number(body.points ?? 1) || 1,
    source: body.source === "official" ? "official" : "authored",
    sourceRef: body.sourceRef ? String(body.sourceRef) : undefined,
    calc: body.calc ? String(body.calc) : undefined,
    passageId: body.passageId || existing?.passageId || undefined,
    disabled: Boolean(body.disabled),
    ...(lang === "ru" ? { lang } : {}),
    // Сурет: бос жол — суретті алып тастау
    image: body.image === undefined ? existing?.image : String(body.image || "").trim() || undefined,
    imageAlt: body.imageAlt === undefined ? existing?.imageAlt : String(body.imageAlt || "").trim().slice(0, 300) || undefined,
  };
  if (!q.image) delete q.imageAlt;
  const errors = validateQuestion(q, new Map(allPassages().map((p) => [p.id, p]))).filter((i) => i.level === "error");
  if (errors.length && !q.disabled) return NextResponse.json({ error: errors.map((e) => e.message).join(" ") }, { status: 400 });
  const custom = (await getCustomQuestions(school)).filter((x) => x.id !== q.id);
  custom.push(q);
  await saveCustomQuestions(school, custom);
  return NextResponse.json({ question: q });
}, { detail: true });

/** Мұғалім өзгерісін жою: кіріктірілген сұрақ бастапқы күйге қайтады, мұғалім қосқан сұрақ өшіріледі */
export const DELETE = safeRoute(async (req: Request) => {
  const g = await guard(req, true);
  if (g instanceof NextResponse) return g;
  const school = g.school;
  const id = new URL(req.url).searchParams.get("id");
  const custom = await getCustomQuestions(school);
  await saveCustomQuestions(school, custom.filter((x) => x.id !== id));
  return NextResponse.json({ ok: true });
}, { detail: true });
