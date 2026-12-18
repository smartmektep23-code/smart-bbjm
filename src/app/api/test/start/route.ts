import { NextResponse } from "next/server";
import { safeRoute } from "@/lib/http";
import { randomUUID } from "crypto";
import { getRoster, getSettings, listResults } from "@/lib/store";
import { getBank, passagesFor, pickQuestions, toPublic } from "@/lib/bank";
import { signAttempt } from "@/lib/attempt";
import { viewQuestion } from "@/lib/shuffle";
import { CODE_RE, NAME_RE, deriveStudentId, normalizeName } from "@/lib/student";
import { MODES, MODES_RU, asLang, gradeOfClass, publishKey, storedClassName, type Mode } from "@/lib/types";
import { BREAK_SECONDS, VARIANT_COUNT, planBlocks, sectionOf } from "@/lib/sections";
import { displayTitle, storedTitle } from "@/lib/titles";
import { resolveSchool } from "@/lib/schools";

export const dynamic = "force-dynamic";
// Google кестесіне баяу сұрауларды қайталауға уақыт жетуі үшін
export const maxDuration = 60;

export const POST = safeRoute(async (req: Request) => {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Сұрау пішімі қате. / Неверный формат запроса." }, { status: 400 });
  }
  const lang = asLang(body.lang);
  const T = (kk: string, ru: string) => (lang === "ru" ? ru : kk);
  const bad = (kk: string, ru: string, status = 400) => NextResponse.json({ error: T(kk, ru) }, { status });

  const name = normalizeName(String(body.name ?? ""));
  const chosenClass = String(body.className ?? "");
  const code = String(body.code ?? "").trim();
  const variant = Number(body.variant);
  const mode = String(body.mode ?? "") as Mode;
  const scope = String(body.scope ?? "all");

  if (!NAME_RE.test(name) || name.split(" ").length < 2)
    return bad("Аты-жөніңізді толық жазыңыз (тек әріптер, кемінде екі сөз).", "Напишите фамилию и имя полностью (только буквы, не менее двух слов).");
  const school = await resolveSchool(body.school);
  if (!school) return bad("Мектеп табылмады немесе өшірілген. Сілтемені мұғаліміңізден тексеріңіз.", "Школа не найдена или отключена. Проверьте ссылку у учителя.", 404);
  // Баптаулар, оқушылар тізімі және сұрақтар базасы қатар оқылады (Google кестесіне тізбекті сұраулар баяу)
  const [settings, roster, bank] = await Promise.all([getSettings(school.id), getRoster(school.id), getBank(school.id)]);
  const grade = gradeOfClass(chosenClass, lang, settings.classes);
  if (!grade) return bad("Сыныпты тізімнен таңдаңыз.", "Выберите класс из списка.");
  // Орыс сыныптары «4А (орыс)» болып сақталады, қазақ 4А сыныбымен араласпайды
  const className = storedClassName(chosenClass, lang);
  if (!CODE_RE.test(code)) return bad("Оқушы коды 3–12 латын әрпі немесе цифрдан тұруы керек.", "Код ученика должен состоять из 3–12 латинских букв или цифр.");
  if (!Number.isInteger(variant) || variant < 1 || variant > VARIANT_COUNT) return bad("Тест нұсқасын таңдаңыз (1–10).", "Выберите вариант теста (1–10).");
  if (!MODES.some((m) => m.id === mode)) return bad("Тест режимін таңдаңыз.", "Выберите режим теста.");
  if (scope !== "all" && !sectionOf(grade, scope)) return bad("Бөлім дұрыс таңдалмаған.", "Раздел выбран неверно.");
  if (mode === "final" && scope !== "all") return bad("Қорытынды сынақ тек толық тест түрінде тапсырылады.", "Итоговый тест сдаётся только полностью.");

  if (!settings.published[publishKey(grade, variant, lang)])
    return bad("Бұл нұсқаны мұғалім әлі жарияламаған.", "Учитель ещё не опубликовал этот вариант.", 403);

  let studentId: string;
  if (roster.length > 0) {
    const entry = roster.find((r) => r.code.toUpperCase() === code.toUpperCase());
    if (!entry || entry.className !== className || normalizeName(entry.name).toLowerCase() !== name.toLowerCase()) {
      return bad(
        "Аты-жөні, сынып және оқушы коды тізімдегі мәліметке сәйкес келмейді. Мұғаліміңізге хабарласыңыз.",
        "ФИО, класс и код ученика не совпадают со списком. Обратитесь к учителю.",
        403,
      );
    }
    studentId = `S-${entry.code.toUpperCase()}`;
  } else {
    studentId = deriveStudentId(name, className, code);
  }

  // Кестеге жазылатын атау әрқашан қазақша (мұғалім панелі үшін), оқушыға — өз тілінде
  const stored = storedTitle(grade, variant, lang);
  const modeName = MODES.find((m) => m.id === mode)!.name;

  if (mode === "final" && settings.grades[String(grade) as "4" | "9"].finalOneAttempt) {
    try {
      const prev = await listResults(school.id);
      if (prev.some((r) => r.studentId === studentId && r.testTitle === stored && r.mode === modeName)) {
        return bad(
          "Сіз бұл нұсқаның қорытынды сынағын тапсырып қойғансыз. Дайындық немесе бақылау режимін таңдаңыз.",
          "Вы уже сдали итоговый тест по этому варианту. Выберите режим «Подготовка» или «Контроль».",
          409,
        );
      }
    } catch (e) {
      console.error("Алдыңғы нәтижелерді тексеру мүмкін болмады:", (e as Error).message);
    }
  }

  // Бақылау мен қорытынды сынақта құрылым әрқашан ББЖМ стандарты бойынша (саны мен уақыты)
  const official = mode !== "practice";
  const { questions, minutes } = pickQuestions(bank, grade, variant, scope, settings, lang, { official, random: true });
  if (questions.length === 0) return bad("Бұл нұсқада белсенді тапсырма жоқ.", "В этом варианте нет активных заданий.");

  const startedAt = Date.now();
  const sectionIds = [...new Set(questions.map((q) => q.section))];
  // Бақылау мен қорытынды режимінде тест ББЖМ-дегідей блоктарға бөлінеді: әр блоктың өз таймері, арасында үзіліс
  const blocks = mode === "practice" ? [] : planBlocks(grade, sectionIds, (id) => sectionOf(grade, id)?.minutes ?? 1, lang);
  // Дайындық режимінде уақыт шектелмейді (техникалық шек — 4 сағат)
  const durationSec = mode === "practice" ? 0 : blocks.reduce((a, b) => a + b.seconds, 0) || minutes * 60;
  const breaksSec = Math.max(0, blocks.length - 1) * BREAK_SECONDS;
  const deadline = startedAt + (mode === "practice" ? 4 * 3600 : durationSec + breaksSec) * 1000;
  const attemptId = randomUUID();
  const token = await signAttempt({
    aid: attemptId, sid: studentId, n: name, c: className, g: grade, v: variant, m: mode, sc: scope,
    q: questions.map((q) => q.id), st: startedAt, dl: deadline, l: lang, s: school.id,
    ...(official ? { sh: 1 as const } : {}),
    ...(blocks.length ? { bl: blocks.map((b) => ({ id: b.id, s: b.sections, t: b.seconds })) } : {}),
  });
  const sec = (id: string) => {
    const s = sectionOf(grade, id)!;
    return lang === "ru" ? s.nameRu : s.name;
  };

  return NextResponse.json({
    token, attemptId, studentId, name, className, grade, variant, mode, lang,
    modeName: T(modeName, MODES_RU[mode].name), scope,
    scopeName: scope === "all" ? T("Толық тест", "Полный тест") : sec(scope),
    testTitle: displayTitle(grade, variant, lang), startedAt, deadline, durationSec,
    sections: sectionIds.map((id) => ({ id, name: sec(id) })),
    blocks, breakSec: BREAK_SECONDS,
    passages: passagesFor(questions),
    questions: questions.map((q) => toPublic(official ? viewQuestion(q, attemptId) : q)),
  });
});
