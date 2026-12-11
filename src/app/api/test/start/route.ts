import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getRoster, getSettings, listResults } from "@/lib/store";
import { getBank, passagesFor, pickQuestions, toPublic } from "@/lib/bank";
import { signAttempt } from "@/lib/attempt";
import { CODE_RE, NAME_RE, deriveStudentId, normalizeName } from "@/lib/student";
import { MODES, gradeOfClass, type Mode } from "@/lib/types";
import { VARIANT_COUNT, VARIANT_TITLES, sectionOf } from "@/lib/sections";

export const dynamic = "force-dynamic";
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return bad("Сұрау пішімі қате.");
  }
  const name = normalizeName(String(body.name ?? ""));
  const className = String(body.className ?? "");
  const code = String(body.code ?? "").trim();
  const variant = Number(body.variant);
  const mode = String(body.mode ?? "") as Mode;
  const scope = String(body.scope ?? "all");

  if (!NAME_RE.test(name) || name.split(" ").length < 2) return bad("Аты-жөніңізді толық жазыңыз (тек әріптер, кемінде екі сөз).");
  const grade = gradeOfClass(className);
  if (!grade) return bad("Сыныпты тізімнен таңдаңыз.");
  if (!CODE_RE.test(code)) return bad("Оқушы коды 3–12 латын әрпі немесе цифрдан тұруы керек.");
  if (!Number.isInteger(variant) || variant < 1 || variant > VARIANT_COUNT) return bad("Тест нұсқасын таңдаңыз (1–10).");
  if (!MODES.some((m) => m.id === mode)) return bad("Тест режимін таңдаңыз.");
  if (scope !== "all" && !sectionOf(grade, scope)) return bad("Бөлім дұрыс таңдалмаған.");
  if (mode === "final" && scope !== "all") return bad("Қорытынды сынақ тек толық тест түрінде тапсырылады.");

  const settings = await getSettings();
  if (!settings.published[`${grade}-${variant}`]) return bad("Бұл нұсқаны мұғалім әлі жарияламаған.", 403);

  let studentId: string;
  const roster = await getRoster();
  if (roster.length > 0) {
    const entry = roster.find((r) => r.code.toUpperCase() === code.toUpperCase());
    if (!entry || entry.className !== className || normalizeName(entry.name).toLowerCase() !== name.toLowerCase()) {
      return bad("Аты-жөні, сынып және оқушы коды тізімдегі мәліметке сәйкес келмейді. Мұғаліміңізге хабарласыңыз.", 403);
    }
    studentId = `S-${entry.code.toUpperCase()}`;
  } else {
    studentId = deriveStudentId(name, className, code);
  }

  const testTitle = `${grade}-сынып, ${variant}-нұсқа: ${VARIANT_TITLES[variant]}`;
  const modeName = MODES.find((m) => m.id === mode)!.name;

  if (mode === "final" && settings.grades[String(grade) as "4" | "9"].finalOneAttempt) {
    try {
      const prev = await listResults();
      if (prev.some((r) => r.studentId === studentId && r.testTitle === testTitle && r.mode === modeName)) {
        return bad("Сіз бұл нұсқаның қорытынды сынағын тапсырып қойғансыз. Дайындық немесе бақылау режимін таңдаңыз.", 409);
      }
    } catch (e) {
      console.error("Алдыңғы нәтижелерді тексеру мүмкін болмады:", (e as Error).message);
    }
  }

  const bank = await getBank();
  const { questions, minutes } = pickQuestions(bank, grade, variant, scope, settings);
  if (questions.length === 0) return bad("Бұл нұсқада белсенді тапсырма жоқ.");

  const startedAt = Date.now();
  // Дайындық режимінде уақыт шектелмейді (техникалық шек — 4 сағат)
  const durationSec = mode === "practice" ? 0 : minutes * 60;
  const deadline = startedAt + (mode === "practice" ? 4 * 3600 : durationSec) * 1000;
  const attemptId = randomUUID();
  const token = await signAttempt({
    aid: attemptId, sid: studentId, n: name, c: className, g: grade, v: variant, m: mode, sc: scope,
    q: questions.map((q) => q.id), st: startedAt, dl: deadline,
  });

  return NextResponse.json({
    token, attemptId, studentId, name, className, grade, variant, mode, modeName, scope,
    scopeName: scope === "all" ? "Толық тест" : sectionOf(grade, scope)!.name,
    testTitle, startedAt, deadline, durationSec,
    sections: [...new Set(questions.map((q) => q.section))].map((id) => ({ id, name: sectionOf(grade, id)!.name })),
    passages: passagesFor(questions),
    questions: questions.map(toPublic),
  });
}
