import { NextResponse } from "next/server";
import { safeRoute } from "@/lib/http";
import { getBackend } from "@/lib/backend";
import { verifyAttempt, verifyBlockOpen, formatDate, formatDuration, shuffleSeed } from "@/lib/attempt";
import { viewQuestion } from "@/lib/shuffle";
import { getBank } from "@/lib/bank";
import { MAIN_SCHOOL } from "@/lib/schools";
import { blockExpired, blockOpenedAt, blockQuestionIds, pickAnswers, savedAnswers, verifiedLocks } from "@/lib/blocks";
import { sectionOf, sectionsOf } from "@/lib/sections";
import { displayTitle, storedTitle } from "@/lib/titles";
import { appendResult, getSettings } from "@/lib/store";
import { clearProgress } from "@/lib/progress";
import { MODES, MODES_RU, type ReviewItem, type SectionScore, type TestResult, type TopicScore } from "@/lib/types";

export const dynamic = "force-dynamic";
// Google кестесіне баяу сұрауларды қайталауға уақыт жетуі үшін
export const maxDuration = 60;

export const POST = safeRoute(async (req: Request) => {
  let body: { token?: string; answers?: Record<string, unknown>; locks?: unknown; open?: string; save?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Сұрау пішімі қате." }, { status: 400 });
  }
  const att = body.token ? await verifyAttempt(body.token) : null;
  if (!att) return NextResponse.json({ error: "Тест сессиясы жарамсыз немесе мерзімі өтіп кеткен. Тестті қайта бастаңыз. / Сессия теста недействительна или истекла. Начните тест заново." }, { status: 401 });

  const lang = att.l === "ru" ? "ru" : "kk";
  const T = (kk: string, ru: string) => (lang === "ru" ? ru : kk);
  const bank = new Map((await getBank(att.s || MAIN_SCHOOL)).map((q) => [q.id, q]));
  const now = Date.now();
  let answers: Record<string, unknown> = body.answers && typeof body.answers === "object" ? body.answers : {};
  let blockTimeSec: number | null = null;
  if (att.bl?.length) {
    // Блок режимі: жабылған блоктардың жауаптары тек қолтаңбалы белгілерден алынады (браузердегі өзгерістер есептелмейді),
    // ағымдағы блоктың жауаптары оның уақыты өтпеген болса ғана қабылданады, кейінгі блоктар — ашылмаған, жауапсыз.
    const tipOpen = await verifyBlockOpen(body.open);
    const tip = tipOpen && tipOpen.aid === att.aid ? { i: tipOpen.i, p: tipOpen.p } : null;
    const { locks, lastHash } = await verifiedLocks(att, body.locks, tip);
    const merged: Record<string, number> = {};
    let spent = 0;
    for (const l of locks) {
      Object.assign(merged, l.a);
      spent += l.u;
    }
    const k = locks.length;
    if (k < att.bl.length) {
      const opened = await blockOpenedAt(att, k, body.open);
      if (opened && (k === 0 || opened.p === lastHash)) {
        const sec = att.bl[k].t;
        const ids = blockQuestionIds(att, k, bank);
        if (!blockExpired(opened.at, sec, now) && now <= att.dl + 60_000) Object.assign(merged, pickAnswers(body.answers, ids, bank));
        // Уақыт өтіп кетсе (оқушы шығып кетіп, кеш оралды) — блок уақыты ішінде сақталған көшірмедегі жауаптар
        else Object.assign(merged, await savedAnswers(att, k, body.open, body.save, ids, bank));
        spent += Math.max(0, Math.min(sec, Math.round((now - opened.at) / 1000)));
      }
    }
    answers = merged;
    blockTimeSec = spent;
  }
  // Баптауларды оқу сәтсіз болса да нәтиже сақталуы керек: бұл жағдайда қорытынды сынақтың жауаптары жасырылады
  const settings = await getSettings(att.s || MAIN_SCHOOL).catch((e) => {
    console.error("Баптауларды оқу мүмкін болмады:", (e as Error).message);
    return null;
  });

  const secStats = new Map<string, { correct: number; total: number }>();
  const topicStats = new Map<string, TopicScore>();
  const review: ReviewItem[] = [];
  let correct = 0, wrong = 0, unanswered = 0, score = 0, maxScore = 0;
  const wrongIds: string[] = [];

  const seed = shuffleSeed(att);
  att.q.forEach((qid, index) => {
    const q0 = bank.get(qid);
    if (!q0) return;
    // Оқушы көрген ретпен бағаланады (жауаптар да сол ретпен келеді)
    const q = viewQuestion(q0, seed);
    const pts = q.points ?? 1;
    maxScore += pts;
    const raw = answers[qid];
    const chosen = typeof raw === "number" && Number.isInteger(raw) && raw >= 0 && raw < q.options.length ? raw : null;
    const ok = chosen === q.correctAnswer;
    if (chosen === null) unanswered++;
    if (ok) {
      correct++;
      score += pts;
    } else {
      wrong++;
      wrongIds.push(qid);
    }
    const ss = secStats.get(q.section) || { correct: 0, total: 0 };
    ss.total++;
    if (ok) ss.correct++;
    secStats.set(q.section, ss);
    const tk = `${q.section}|${q.topic}`;
    const ts = topicStats.get(tk) || { section: q.section, topic: q.topic, correct: 0, total: 0 };
    ts.total++;
    if (ok) ts.correct++;
    topicStats.set(tk, ts);
    review.push({
      id: q.id, index: index + 1, section: q.section, topic: q.topic, question: q.question, options: q.options,
      chosen, correctAnswer: q.correctAnswer, correct: ok, explanation: q.explanation,
      ...(q.image ? { image: q.image, imageAlt: q.imageAlt || "" } : {}),
    });
  });

  const total = review.length;
  const percent = maxScore ? Math.round((score / maxScore) * 1000) / 10 : 0;
  const limit = att.m === "practice" ? Infinity : Math.round((att.dl - att.st) / 1000);
  const timeSpentSec = blockTimeSec ?? Math.max(0, Math.min(Math.round((now - att.st) / 1000), limit));

  const sections: SectionScore[] = sectionsOf(att.g)
    .filter((s) => secStats.has(s.id))
    .map((s) => {
      const st = secStats.get(s.id)!;
      return { id: s.id, name: T(s.name, s.nameRu), correct: st.correct, total: st.total, percent: Math.round((st.correct / st.total) * 100) };
    });
  const topics = [...topicStats.values()];

  const recommendations: string[] = [];
  for (const s of sections) {
    if (s.percent < 70) {
      const weak = topics.filter((t) => t.section === s.id && t.correct < t.total).map((t) => t.topic);
      recommendations.push(
        `${s.name} (${s.percent}%): ${T(sectionOf(att.g, s.id)!.tip, sectionOf(att.g, s.id)!.tipRu)}${weak.length ? ` ${T("Қайталайтын тақырыптар", "Темы для повторения")}: ${[...new Set(weak)].join(", ")}.` : ""}`,
      );
    }
  }
  if (unanswered > 0)
    recommendations.push(T(
      `${unanswered} сұраққа жауап берілмеді. Алдымен сенімді сұрақтарға жауап беріп, қиындарына кейін оралыңыз.`,
      `Без ответа осталось вопросов: ${unanswered}. Сначала отвечайте на вопросы, в которых уверены, к трудным возвращайтесь позже.`,
    ));
  if (recommendations.length === 0) recommendations.push(T("Өте жақсы нәтиже! Деңгейіңізді сақтау үшін келесі нұсқаларды орындаңыз.", "Отличный результат! Чтобы сохранить уровень, выполните следующие варианты."));

  // Кестеге қазақша жазылады (мұғалім панелі үшін), оқушыға өз тілінде қайтарылады
  const modeName = MODES.find((m) => m.id === att.m)!.name;
  const testTitle = storedTitle(att.g, att.v, lang);
  const scopeName = att.sc === "all" ? "Толық тест" : sectionOf(att.g, att.sc)?.name || att.sc;
  const date = formatDate(new Date(now));
  const sectionsText = sections.map((s) => `${sectionOf(att.g, s.id)!.name}: ${s.correct}/${s.total} (${s.percent}%)`).join("; ");
  const topicsText = topics.map((t) => `${sectionOf(att.g, t.section)?.short || t.section} — ${t.topic}: ${t.correct}/${t.total}`).join("; ");

  let saved: TestResult["saved"] = "ok";
  let saveError: string | undefined;
  try {
    saved = await appendResult(att.s || MAIN_SCHOOL, {
      date, studentId: att.sid, name: att.n, className: att.c, variant: att.v, testTitle, mode: modeName, scope: scopeName,
      total, correct, wrong, score, maxScore, percent, time: formatDuration(timeSpentSec), timeSec: timeSpentSec,
      sectionsText, topicsText, wrongIds, attemptId: att.aid,
    });
    // Vercel-де Google байланысы жоқ болса, жазба /tmp ішінде ғана қалады және жоғалады — оқушыға «сақталды» деп көрсетпейміз
    if (saved === "ok" && getBackend().kind === "local" && process.env.VERCEL) saved = "temporary";
    // Нәтиже жазылды: аралық жауаптар енді керек емес (оқушы қайта кірсе, жаңа тест басталады)
    await clearProgress(att);
  } catch (e) {
    saved = "error";
    saveError = T("Нәтиже кестеге сақталмады. Мұғаліміңізге хабарлаңыз.", "Результат не сохранился в таблицу. Сообщите учителю.");
    console.error("Нәтижені сақтау қатесі:", (e as Error).message);
  }

  const answersHidden = att.m === "final" && !settings?.grades[String(att.g) as "4" | "9"].finalShowAnswers;
  const result: TestResult = {
    attemptId: att.aid, studentId: att.sid, name: att.n, className: att.c, grade: att.g, variant: att.v,
    testTitle: displayTitle(att.g, att.v, lang), mode: att.m,
    modeName: T(modeName, MODES_RU[att.m].name),
    scopeName: att.sc === "all" ? T("Толық тест", "Полный тест") : T(scopeName, sectionOf(att.g, att.sc)?.nameRu || att.sc), correct, wrong, unanswered, total, score, maxScore, percent, timeSpentSec, date,
    sections, topics, recommendations, answersHidden, saved, saveError,
    review: answersHidden
      ? review.map((r) => ({ ...r, correctAnswer: null, explanation: "" }))
      : review,
  };
  return NextResponse.json(result);
});
