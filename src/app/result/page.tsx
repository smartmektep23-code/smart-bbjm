"use client";
import RichText from "@/components/RichText";
import QuestionImage from "@/components/QuestionImage";
import { useEffect, useState } from "react";
import Link from "next/link";
import { RESULT_KEY, fmtTime, load } from "@/lib/client";
import { LETTERS, type TestResult } from "@/lib/types";
import { Donut, PercentBars } from "@/components/Charts";
import { useLang } from "@/components/LangProvider";

export default function ResultPage() {
  const { t } = useLang();
  const [r, setR] = useState<TestResult | null>(null);
  const [ready, setReady] = useState(false);
  const [onlyWrong, setOnlyWrong] = useState(true);

  useEffect(() => {
    setR(load<TestResult>(sessionStorage, RESULT_KEY));
    setReady(true);
  }, []);

  if (!ready) return <div className="py-20 text-center text-slate-400">{t("Жүктелуде…", "Загрузка…")}</div>;
  if (!r)
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <p className="font-semibold">{t("Нәтиже табылмады", "Результат не найден")}</p>
        <Link href="/start" className="btn-primary mt-4">{t("Жаңа тест", "Новый тест")}</Link>
      </div>
    );

  const level = r.percent >= 85 ? t("Жоғары деңгей", "Высокий уровень") : r.percent >= 65 ? t("Жақсы деңгей", "Хороший уровень") : r.percent >= 40 ? t("Орта деңгей", "Средний уровень") : t("Төмен деңгей", "Низкий уровень");
  const list = r.review.filter((x) => !onlyWrong || !x.correct);

  return (
    <div className="space-y-6 animate-fade-up">
      {r.saved === "duplicate" && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{t("Бұл әрекеттің нәтижесі бұрын сақталған, қайта жазылған жоқ.", "Результат этой попытки уже сохранён и повторно не записан.")}</p>}
      {r.saved === "temporary" && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{t("Нәтиже Google кестесіне жазылмады: сайтқа Google байланысы әлі қосылмаған, сондықтан нәтиже уақытша ғана сақталды. Мұғаліміңізге хабарлаңыз.", "Результат не записан в Google-таблицу: подключение к Google ещё не настроено, поэтому результат сохранён лишь временно. Сообщите учителю.")}</p>}
      {r.saved === "error" && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{r.saveError}</p>}
      {r.saved === "ok" && <p className="no-print rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">✓ {t("Нәтиже мұғалімнің кестесіне сақталды.", "Результат сохранён в таблицу учителя.")}</p>}

      <div className="card grid items-center gap-6 p-6 md:grid-cols-[auto_1fr]">
        <div className="mx-auto"><Donut percent={Math.round(r.percent)} /></div>
        <div>
          <div className="text-sm text-slate-500">{r.date} · ID {r.studentId}</div>
          <h1 className="text-2xl font-black">{r.name}</h1>
          <p className="text-slate-600 dark:text-slate-300">{r.className} · {r.testTitle} · {r.modeName} · {r.scopeName}</p>
          <span className="chip mt-2 bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{level}</span>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              [t("Балл", "Балл"), `${r.score}/${r.maxScore}`],
              [t("Дұрыс", "Верно"), r.correct],
              [t("Қате", "Ошибки"), r.wrong - r.unanswered],
              [t("Жауапсыз", "Без ответа"), r.unanswered],
              [t("Уақыт", "Время"), fmtTime(r.timeSpentSec)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <div className="text-xs text-slate-500">{k}</div>
                <div className="text-xl font-extrabold tabular-nums">{v}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="font-bold">{t("Пәндер бойынша нәтиже", "Результаты по предметам")}</h2>
          <PercentBars data={r.sections.map((s) => ({ name: s.name.replace("Оқу сауаттылығы", "Оқу").replace(" сауаттылығы", "").replace("Читательская грамотность", "Чтение").replace(" грамотность", ""), percent: s.percent }))} />
          <div className="mt-2 grid gap-1 text-sm">
            {r.sections.map((s) => (
              <div key={s.id} className="flex justify-between"><span>{s.name}</span><b>{s.correct}/{s.total} · {s.percent}%</b></div>
            ))}
          </div>
        </div>
        <div className="card p-5">
          <h2 className="font-bold">{t("Ұсыныстар", "Рекомендации")}</h2>
          <ul className="mt-3 space-y-3 text-sm">
            {r.recommendations.map((t, i) => (
              <li key={i} className="flex gap-2"><span>💡</span><span>{t}</span></li>
            ))}
          </ul>
          <h3 className="mt-5 font-semibold">{t("Тақырыптар", "Темы")}</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {r.topics.map((t) => (
              <span key={t.section + t.topic} className={`chip ${t.correct === t.total ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"}`}>
                {t.topic}: {t.correct}/{t.total}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold">{t("Жауаптарды талдау", "Разбор ответов")}</h2>
          <div className="no-print flex gap-2">
            <button className={onlyWrong ? "btn-primary" : "btn-ghost"} onClick={() => setOnlyWrong(true)}>{t("Тек қателер", "Только ошибки")}</button>
            <button className={!onlyWrong ? "btn-primary" : "btn-ghost"} onClick={() => setOnlyWrong(false)}>{t("Барлығы", "Все")}</button>
          </div>
        </div>
        {r.answersHidden && <p className="mt-3 rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-800">{t("Қорытынды сынақта дұрыс жауаптар көрсетілмейді. Талдауды мұғаліміңізбен бірге жасаңыз.", "В итоговом тесте правильные ответы не показываются. Разберите ошибки вместе с учителем.")}</p>}
        <div className="mt-4 space-y-3">
          {list.length === 0 && <p className="text-sm text-slate-500">{t("Қате жоқ — керемет!", "Ошибок нет — отлично!")}</p>}
          {list.map((x) => (
            <div key={x.id} className={`rounded-xl border p-4 ${x.correct ? "border-emerald-200 dark:border-emerald-500/30" : "border-rose-200 dark:border-rose-500/30"}`}>
              <div className="text-xs text-slate-500">{t(`${x.index}-сұрақ`, `Вопрос ${x.index}`)} · {x.topic}</div>
              <RichText className="mt-1 font-medium" text={x.question} />
              <QuestionImage src={x.image} alt={x.imageAlt} />
              <div className="mt-2 grid gap-1 text-sm">
                {x.options.map((o, i) => (
                  <div key={i} className={`rounded-lg px-2 py-1 ${i === x.correctAnswer ? "bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300" : i === x.chosen ? "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300" : ""}`}>
                    {LETTERS[i]}) {o} {i === x.chosen && t("← сіздің жауабыңыз", "← ваш ответ")}
                  </div>
                ))}
                {x.chosen === null && <div className="text-rose-600">{t("Жауап берілмеген", "Нет ответа")}</div>}
              </div>
              {x.explanation && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300"><b>{t("Түсіндірме", "Объяснение")}:</b> {x.explanation}</p>}
            </div>
          ))}
        </div>
      </div>

      <div className="no-print flex flex-wrap gap-3">
        <Link href="/start" className="btn-primary">{t("Келесі нұсқа", "Следующий вариант")}</Link>
        <button className="btn-ghost" onClick={() => window.print()}>🖨 {t("Басып шығару / PDF", "Печать / PDF")}</button>
      </div>
    </div>
  );
}
