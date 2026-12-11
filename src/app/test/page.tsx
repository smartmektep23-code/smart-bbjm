"use client";
import RichText from "@/components/RichText";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ATTEMPT_KEY, RESULT_KEY, answersKey, checksKey, fmtTime, load, type AttemptState } from "@/lib/client";
import { LETTERS } from "@/lib/types";
import { useLang } from "@/components/LangProvider";

type Check = { correct: boolean; correctAnswer: number; explanation: string };

export default function TestPage() {
  const router = useRouter();
  const { t } = useLang();
  const [att, setAtt] = useState<AttemptState | null>(null);
  const [missing, setMissing] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [checks, setChecks] = useState<Record<string, Check>>({});
  const [idx, setIdx] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showNav, setShowNav] = useState(false);
  const submitted = useRef(false);

  useEffect(() => {
    const a = load<AttemptState>(sessionStorage, ATTEMPT_KEY);
    if (!a) return setMissing(true);
    setAtt(a);
    setAnswers(load(localStorage, answersKey(a.attemptId)) || {});
    setChecks(load(localStorage, checksKey(a.attemptId)) || {});
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const submit = useCallback(async () => {
    if (!att || submitted.current) return;
    submitted.current = true;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/test/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: att.token, answers }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("Қате", "Ошибка"));
      sessionStorage.setItem(RESULT_KEY, JSON.stringify(data));
      sessionStorage.removeItem(ATTEMPT_KEY);
      localStorage.removeItem(answersKey(att.attemptId));
      localStorage.removeItem(checksKey(att.attemptId));
      router.push("/result");
    } catch (e) {
      submitted.current = false;
      setSubmitting(false);
      setError(`${(e as Error).message} ${t("Интернет байланысын тексеріп, «Аяқтау» батырмасын қайта басыңыз. Жауаптарыңыз сақталған.", "Проверьте интернет и снова нажмите «Завершить». Ваши ответы сохранены.")}`);
    }
  }, [att, answers, router, t]);

  const timed = att ? att.mode !== "practice" : false;
  const remaining = att ? Math.round((att.deadline - now) / 1000) : 0;
  const elapsed = att ? Math.round((now - att.startedAt) / 1000) : 0;

  useEffect(() => {
    if (att && timed && remaining <= 0 && !submitted.current) submit();
  }, [att, timed, remaining, submit]);

  // Беттен абайсыз шығып кетуден сақтандыру
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (!submitted.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, []);

  const passages = useMemo(() => new Map(att?.passages.map((p) => [p.id, p]) || []), [att]);

  if (missing)
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <p className="text-lg font-semibold">{t("Белсенді тест жоқ", "Нет активного теста")}</p>
        <Link href="/start" className="btn-primary mt-4">{t("Тестті бастау", "Начать тест")}</Link>
      </div>
    );
  if (!att) return <div className="py-20 text-center text-slate-400">{t("Жүктелуде…", "Загрузка…")}</div>;

  const q = att.questions[idx];
  const passage = q.passageId ? passages.get(q.passageId) : undefined;
  const answered = Object.keys(answers).filter((k) => att.questions.some((x) => x.id === k)).length;
  const progress = Math.round((answered / att.questions.length) * 100);
  const check = checks[q.id];
  const sectionName = att.sections.find((s) => s.id === q.section)?.name;

  function choose(i: number) {
    if (check) return;
    const next = { ...answers, [q.id]: i };
    setAnswers(next);
    localStorage.setItem(answersKey(att!.attemptId), JSON.stringify(next));
  }

  async function doCheck() {
    if (answers[q.id] === undefined) return;
    const res = await fetch("/api/test/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: att!.token, id: q.id, answer: answers[q.id] }),
    });
    const data = await res.json();
    if (!res.ok) return setError(data.error);
    const next = { ...checks, [q.id]: data };
    setChecks(next);
    localStorage.setItem(checksKey(att!.attemptId), JSON.stringify(next));
  }

  const lowTime = timed && remaining < 300;

  return (
    <div className="space-y-4">
      <div className="card sticky top-[4.5rem] z-20 flex flex-wrap items-center gap-3 p-3 sm:p-4">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold">{att.testTitle}</div>
          <div className="truncate text-xs text-slate-500">{att.name} · {att.className} · {att.modeName} · {att.scopeName}</div>
        </div>
        <div className={`rounded-xl px-3 py-1.5 font-mono text-lg font-bold tabular-nums ${lowTime ? "animate-pulse bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" : "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"}`} aria-live="polite">
          ⏱ {timed ? fmtTime(remaining) : fmtTime(elapsed)}
        </div>
        <button className="btn-ghost lg:hidden" onClick={() => setShowNav((s) => !s)}>№ {idx + 1}/{att.questions.length}</button>
        <div className="w-full">
          <div className="flex justify-between text-xs text-slate-500"><span>{t("Орындалуы", "Выполнено")}</span><span>{answered}/{att.questions.length} · {progress}%</span></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          {passage && (
            <details open className="card p-5">
              <summary className="cursor-pointer select-none font-bold text-indigo-700 dark:text-indigo-300">📄 {passage.title}</summary>
              <div className="mt-3 max-h-[45vh] overflow-y-auto pr-2 text-[15px] leading-relaxed text-slate-700 dark:text-slate-300" lang={passage.lang}><RichText text={passage.text} /></div>
            </details>
          )}
          <div key={q.id} className="card animate-pop p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="chip bg-indigo-600 text-white">{t(`${idx + 1}-сұрақ`, `Вопрос ${idx + 1}`)}</span>
              {sectionName && <span className="chip bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{sectionName}</span>}
              <span className="chip bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{q.topic}</span>
            </div>
            <RichText className="mt-4 text-lg font-semibold leading-snug" text={q.question} />
            <div className="mt-5 grid gap-3">
              {q.options.map((o, i) => {
                const sel = answers[q.id] === i;
                const isRight = check && check.correctAnswer === i;
                const isWrong = check && sel && !check.correct;
                return (
                  <button
                    key={i}
                    onClick={() => choose(i)}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                      isRight ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10"
                      : isWrong ? "border-rose-500 bg-rose-50 dark:bg-rose-500/10"
                      : sel ? "border-indigo-500 bg-indigo-50 ring-4 ring-indigo-500/15 dark:bg-indigo-500/10"
                      : "border-slate-200 hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-sm font-bold ${sel ? "bg-indigo-600 text-white" : "bg-slate-100 dark:bg-slate-800"}`}>{LETTERS[i]}</span>
                    <span className="pt-0.5">{o}</span>
                  </button>
                );
              })}
            </div>
            {att.mode === "practice" && (
              <div className="mt-4">
                {!check ? (
                  <button className="btn-ghost" onClick={doCheck} disabled={answers[q.id] === undefined}>✔ {t("Жауапты тексеру", "Проверить ответ")}</button>
                ) : (
                  <div className={`rounded-xl p-4 text-sm ${check.correct ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300"}`}>
                    <b>{check.correct ? t("Дұрыс!", "Верно!") : `${t("Қате. Дұрыс жауап", "Неверно. Правильный ответ")}: ${LETTERS[check.correctAnswer]}`}</b>
                    <p className="mt-1">{check.explanation}</p>
                  </div>
                )}
              </div>
            )}
          </div>
          {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
          <div className="flex items-center justify-between gap-3">
            <button className="btn-ghost" onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx === 0}>← {t("Алдыңғы", "Назад")}</button>
            {idx < att.questions.length - 1 ? (
              <button className="btn-primary" onClick={() => setIdx((i) => i + 1)}>{t("Келесі", "Далее")} →</button>
            ) : (
              <button className="btn-primary" onClick={() => setConfirm(true)}>{t("Тестті аяқтау", "Завершить тест")}</button>
            )}
          </div>
        </div>

        <aside className={`${showNav ? "block" : "hidden"} lg:block`}>
          <div className="card sticky top-48 max-h-[70vh] space-y-4 overflow-y-auto p-4">
            {att.sections.map((s) => (
              <div key={s.id}>
                <div className="mb-2 text-xs font-semibold text-slate-500">{s.name}</div>
                <div className="grid grid-cols-6 gap-1.5">
                  {att.questions.map((x, i) =>
                    x.section !== s.id ? null : (
                      <button
                        key={x.id}
                        onClick={() => { setIdx(i); setShowNav(false); }}
                        className={`h-9 rounded-lg text-xs font-bold transition ${
                          i === idx ? "bg-violet-600 text-white ring-2 ring-violet-300"
                          : checks[x.id] ? (checks[x.id].correct ? "bg-emerald-500 text-white" : "bg-rose-500 text-white")
                          : answers[x.id] !== undefined ? "bg-indigo-500 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {i + 1}
                      </button>
                    ),
                  )}
                </div>
              </div>
            ))}
            <button className="btn-primary w-full" onClick={() => setConfirm(true)}>{t("Тестті аяқтау", "Завершить тест")}</button>
          </div>
        </aside>
      </div>

      {confirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="card w-full max-w-sm animate-pop p-6">
            <h2 className="text-lg font-bold">{t("Тестті аяқтайсыз ба?", "Завершить тест?")}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {t("Жауап берілді", "Отвечено")}: {answered}/{att.questions.length}.{" "}
              {answered < att.questions.length && <b className="text-rose-600">{t(`${att.questions.length - answered} сұрақ жауапсыз қалды.`, `Без ответа: ${att.questions.length - answered}.`)}</b>}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setConfirm(false)} disabled={submitting}>{t("Оралу", "Вернуться")}</button>
              <button className="btn-primary" onClick={submit} disabled={submitting}>{submitting ? t("Жіберілуде…", "Отправка…") : t("Аяқтау", "Завершить")}</button>
            </div>
          </div>
        </div>
      )}
      {submitting && !confirm && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 text-white">{t("Уақыт аяқталды. Жауаптар жіберілуде…", "Время вышло. Ответы отправляются…")}</div>}
    </div>
  );
}
