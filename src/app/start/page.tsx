"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { restoreProgress, saveAttempt, selectAttempt, unfinishedAttempts, type AttemptState, type ServerProgress } from "@/lib/client";
import { fetchJson } from "@/lib/fetchJson";
import { classesOf, type Mode } from "@/lib/types";
import { useLang } from "@/components/LangProvider";

interface VariantInfo {
  variant: number;
  title: string;
  available: boolean;
  ready: boolean;
  questionCount: number;
  practiceCount?: number;
  minutes: number;
  sections: { id: string; name: string; count: number; practiceCount?: number; minutes: number }[];
}
interface Config {
  grades: { grade: 4 | 9; variants: VariantInfo[] }[];
  modes: { id: Mode; name: string; desc: string }[];
  format: string;
  school?: { id: string; name: string };
  classes?: string[];
}

/** Мектеп сілтемесі (/start?school=ID) осы құрылғыда есте сақталады */
const SCHOOL_KEY = "sbjm_school";

export default function StartPage() {
  const router = useRouter();
  const { lang, setLang, t } = useLang();
  const [cfg, setCfg] = useState<Config | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [name, setName] = useState("");
  const [className, setClassName] = useState("");
  const [code, setCode] = useState("");
  const [variant, setVariant] = useState<number | null>(null);
  const [scope, setScope] = useState("all");
  const [mode, setMode] = useState<Mode>("control");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [school, setSchool] = useState<string | null>(null);
  const [noSchool, setNoSchool] = useState(false);
  const [pending, setPending] = useState<AttemptState[]>([]);
  const [resumeCode, setResumeCode] = useState<Record<string, string>>({});
  const [resumeErr, setResumeErr] = useState<Record<string, string>>({});

  useEffect(() => {
    const fromUrl = (new URLSearchParams(window.location.search).get("school") || "").trim().toLowerCase();
    if (fromUrl) localStorage.setItem(SCHOOL_KEY, fromUrl);
    setSchool(fromUrl || localStorage.getItem(SCHOOL_KEY) || "");
    setPending(unfinishedAttempts());
  }, []);

  /** Аяқталмаған тестті жалғастыру: бөгде оқушы ашып алмауы үшін оқушы кодын сұраймыз */
  function resume(a: AttemptState) {
    const c = (resumeCode[a.attemptId] || "").trim().toUpperCase();
    if (a.code && c !== a.code.toUpperCase()) {
      return setResumeErr((r) => ({ ...r, [a.attemptId]: t("Оқушы коды сәйкес келмейді.", "Код ученика не совпадает.") }));
    }
    selectAttempt(a);
    router.push("/test");
  }

  useEffect(() => {
    if (school === null) return;
    setLoadErr("");
    setNoSchool(false);
    fetchJson<Config & { noSchool?: boolean }>(`/api/config?lang=${lang}&school=${encodeURIComponent(school)}`)
      .then(async ({ ok, data: d }) => {
        if (ok) return setCfg(d);
        if (d.noSchool) {
          setCfg(null);
          setNoSchool(true);
          return setLoadErr(d.error || "");
        }
        throw new Error();
      })
      .catch(() => setLoadErr(t("Баптауларды жүктеу мүмкін болмады. Бетті жаңартыңыз.", "Не удалось загрузить настройки. Обновите страницу.")));
    setVariant(null);
    setScope("all");
    setClassName("");
  }, [lang, t, school]);


  const grade = className ? (className.startsWith("4") ? 4 : 9) : null;
  const variants = useMemo(() => cfg?.grades.find((g) => g.grade === grade)?.variants ?? [], [cfg, grade]);
  const current = variants.find((v) => v.variant === variant);

  useEffect(() => {
    setVariant(null);
    setScope("all");
  }, [grade]);
  useEffect(() => {
    if (mode === "final") setScope("all");
  }, [mode]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const n = name.trim().replace(/\s+/g, " ");
    if (n.split(" ").length < 2) return setError(t("Аты-жөніңізді толық жазыңыз (тегі мен аты).", "Напишите фамилию и имя полностью."));
    if (!className) return setError(t("Сыныбыңызды таңдаңыз.", "Выберите класс."));
    if (!/^[A-Za-z0-9]{3,12}$/.test(code.trim())) return setError(t("Оқушы коды 3–12 латын әрпі немесе цифр болуы керек.", "Код ученика: 3–12 латинских букв или цифр."));
    if (!variant) return setError(t("Тест нұсқасын таңдаңыз.", "Выберите вариант теста."));
    // Осы оқушының осы нұсқа бойынша аяқталмаған тесті бар болса — жаңасын бастамай, тоқтаған жерінен жалғастырамыз
    const same = pending.find(
      (a) =>
        (a.school ?? "") === (school ?? "") && a.variant === variant && a.mode === mode && a.scope === scope &&
        (a.code ?? "").toUpperCase() === code.trim().toUpperCase() &&
        a.name.toLowerCase() === n.toLowerCase() && (a.className === className || a.className.startsWith(`${className} `)),
    );
    if (same) {
      selectAttempt(same);
      return router.push("/test");
    }
    setBusy(true);
    try {
      const { ok, data } = await fetchJson<{ startedAt: number; resumed?: boolean; serverNow?: number; progress?: ServerProgress }>("/api/test/start", {
        json: { name: n, className, code: code.trim(), variant, scope, mode, lang, school },
      });
      if (!ok) throw new Error(data.error || t("Қате", "Ошибка"));
      // Аяқталмаған тест серверде сақталған (компьютер өшіп қалды немесе басқа компьютер): тоқтаған жерінен жалғасады.
      if (data.resumed) {
        const { progress, resumed: _r, serverNow: _n, ...rest } = data;
        void _r;
        void _n;
        restoreProgress({ ...(rest as unknown as AttemptState), clockOffset: (data.serverNow ?? Date.now()) - Date.now(), code: code.trim().toUpperCase(), school: school ?? "" }, progress);
        return router.push("/test");
      }
      // Құрылғы сағаты қате болса да таймер сервер уақытымен жүруі үшін айырмашылықты сақтаймыз
      // Тест құрылғыда сақталады: оқушы беттен шығып кетсе де, сол сілтеме арқылы оралып жалғастырады
      saveAttempt({ ...(data as unknown as AttemptState), clockOffset: data.startedAt - Date.now(), code: code.trim().toUpperCase(), school: school ?? "" });
      router.push("/test");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const minutes = current ? (scope === "all" ? current.minutes : current.sections.find((s) => s.id === scope)?.minutes ?? 0) : 0;
  const pr = mode === "practice";
  const secCount = (s: { count: number; practiceCount?: number }) => (pr ? s.practiceCount ?? s.count : s.count);
  const fullCount = current ? (pr ? current.practiceCount ?? current.questionCount : current.questionCount) : 0;
  const count = current ? (scope === "all" ? fullCount : secCount(current.sections.find((s) => s.id === scope) ?? { count: 0 })) : 0;

  return (
    <div className="mx-auto max-w-4xl animate-fade-up">
      <h1 className="text-3xl font-black tracking-tight">{t("Тест нұсқалары", "Варианты теста")}</h1>
      <p className="mt-1 text-slate-500">{t("Мәліметтеріңізді толтырып, нұсқа мен режимді таңдаңыз.", "Заполните данные, выберите вариант и режим.")}</p>
      {cfg?.school && (
        <p className="mt-3 inline-flex items-center gap-2 rounded-xl bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
          🏫 {cfg.school.name}
        </p>
      )}
      {pending.length > 0 && (
        <div className="mt-4 space-y-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-500/10">
          <p className="font-bold text-amber-900 dark:text-amber-200">
            {t("Аяқталмаған тест бар. Жауаптар сақталған, тест тоқтаған жерінен жалғасады.", "Есть незавершённый тест. Ответы сохранены, тест продолжится с того же места.")}
          </p>
          {pending.map((a) => (
            <div key={a.attemptId} className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 text-sm dark:bg-slate-900">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{a.name} · {a.className}</div>
                <div className="text-xs text-slate-500">{a.testTitle} · {a.modeName} · {a.scopeName}</div>
                {a.mode !== "practice" && (
                  <div className="text-xs text-amber-700 dark:text-amber-300">{t("Уақыт тоқтамайды: оралған соң қалған уақытпен жалғасады.", "Время не останавливается: тест продолжится с оставшимся временем.")}</div>
                )}
              </div>
              {a.code && (
                <input
                  className="input w-32 font-mono uppercase"
                  placeholder={t("Оқушы коды", "Код ученика")}
                  aria-label={t("Оқушы коды", "Код ученика")}
                  value={resumeCode[a.attemptId] || ""}
                  onChange={(e) => setResumeCode((r) => ({ ...r, [a.attemptId]: e.target.value }))}
                  maxLength={12}
                />
              )}
              <button type="button" className="btn-primary" onClick={() => resume(a)}>{t("Жалғастыру", "Продолжить")} →</button>
              {resumeErr[a.attemptId] && <p className="w-full text-xs text-rose-600">{resumeErr[a.attemptId]}</p>}
            </div>
          ))}
        </div>
      )}
      {loadErr && (
        <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          {loadErr}

        </p>
      )}

      <form onSubmit={submit} className="mt-6 space-y-6">
        <div className="card p-5">
          <div className="label">1. Тестілеу тілі / Язык тестирования</div>
          <div className="mt-2 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Тестілеу тілі / Язык тестирования">
            {([
              ["kk", "Қазақ тілінде", "Қазақ сыныптары"],
              ["ru", "На русском языке", "Русские классы"],
            ] as const).map(([l, title, sub]) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={lang === l}
                onClick={() => setLang(l)}
                className={`rounded-xl border-2 p-4 text-left transition ${lang === l ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-500/10" : "border-slate-200 hover:border-indigo-300 dark:border-slate-700"}`}
              >
                <div className="text-lg font-bold">{title}</div>
                <div className="text-xs text-slate-500">{sub}</div>
              </button>
            ))}
          </div>
        </div>
        <div className="card grid gap-4 p-5 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <label className="label" htmlFor="name">{t("2. Аты-жөні", "2. Фамилия и имя")}</label>
            <input id="name" className="input" placeholder={t("Мысалы: Сәрсенов Әли", "Например: Иванов Артём")} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
          </div>
          <div>
            <label className="label" htmlFor="cls">{t("3. Сыныбы", "3. Класс")}</label>
            <select id="cls" className="input" value={className} onChange={(e) => setClassName(e.target.value)}>
              <option value="">{t("Таңдаңыз", "Выберите")}</option>
              {(cfg?.classes ?? classesOf(lang)).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="code">{t("Оқушы коды", "Код ученика")}</label>
            <input id="code" className="input font-mono uppercase" placeholder={t("Мұғалім берген код, мысалы 4A017", "Код от учителя, например 4A017")} value={code} onChange={(e) => setCode(e.target.value)} maxLength={12} />
            <p className="mt-1 text-xs text-slate-400">{t("Код сізді басқа оқушылардан ажыратады: әр тапсырғанда бірдей кодты енгізіңіз.", "Код отличает вас от других учеников: вводите один и тот же код при каждой попытке.")}</p>
          </div>
        </div>

        <div className="card p-5">
          <div className="label">{t("4. Тест нұсқасы", "4. Вариант теста")} {grade ? t(`(${grade}-сынып)`, `(${grade} класс)`) : ""}</div>
          {!grade ? (
            <p className="text-sm text-slate-400">{t("Алдымен сыныпты таңдаңыз.", "Сначала выберите класс.")}</p>
          ) : (
            <>
            {variants.length > 0 && !variants.some((v) => v.available) && (
              <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                {t(
                  "Бұл сыныпқа әзірге бірде-бір нұсқа жарияланбаған. Мұғалім панеліндегі «Сұрақтар базасы» бетінде нұсқаны таңдап, «Жариялау» батырмасын басқаннан кейін ғана оны таңдауға болады.",
                  "Для этого класса пока не опубликован ни один вариант. Вариант станет доступен после того, как учитель нажмёт «Опубликовать» в панели учителя.",
                )}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {variants.map((v) => (
                <button
                  type="button"
                  key={v.variant}
                  disabled={!v.available}
                  onClick={() => setVariant(v.variant)}
                  className={`rounded-xl border p-3 text-left transition ${
                    variant === v.variant
                      ? "border-indigo-500 bg-indigo-50 ring-4 ring-indigo-500/20 dark:bg-indigo-500/10"
                      : "border-slate-200 hover:border-indigo-300 dark:border-slate-700"
                  } disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <div className="text-xl font-black">{v.variant}</div>
                  <div className="text-xs leading-tight text-slate-500">{v.title}</div>
                  {!v.available && <div className="mt-1 text-[10px] font-semibold text-slate-400">{v.ready ? t("жарияланбаған", "не опубликован") : t("дайындалуда", "готовится")}</div>}
                </button>
              ))}
            </div>
            </>
          )}
        </div>

        <div className="card p-5">
          <div className="label">{t("Режим", "Режим")}</div>
          <div className="grid gap-3 sm:grid-cols-3">
            {cfg?.modes.map((m) => (
              <button
                type="button"
                key={m.id}
                onClick={() => setMode(m.id)}
                className={`rounded-xl border p-4 text-left transition ${
                  mode === m.id ? "border-violet-500 bg-violet-50 ring-4 ring-violet-500/20 dark:bg-violet-500/10" : "border-slate-200 dark:border-slate-700"
                }`}
              >
                <div className="font-bold">{m.name}</div>
                <div className="mt-1 text-xs text-slate-500">{m.desc}</div>
              </button>
            ))}
          </div>
          {current && mode !== "final" && (
            <div className="mt-4">
              <label className="label" htmlFor="scope">{t("Бөлім", "Раздел")}</label>
              <select id="scope" className="input" value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="all">{t("Толық тест", "Полный тест")} ({fullCount} {t("тапсырма", "заданий")})</option>
                {current.sections.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({secCount(s)} {t("тапсырма", "заданий")})</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {current && (
          <div className="flex flex-wrap gap-3 text-sm">
            <span className="chip bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">{count} {t("тапсырма", "заданий")}</span>
            <span className="chip bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{mode === "practice" ? t("уақыт шектелмейді", "без ограничения времени") : `${minutes} ${t("минут", "мин")}`}</span>
          </div>
        )}
        {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
        <button className="btn-primary w-full py-3.5 text-base sm:w-auto sm:px-10" disabled={busy || !cfg}>
          {busy ? t("Жүктелуде…", "Загрузка…") : t("Тестті бастау", "Начать тест")}
        </button>
      </form>
    </div>
  );
}
