"use client";
import RichText from "@/components/RichText";
import QuestionImage from "@/components/QuestionImage";
import ExamGuard from "@/components/ExamGuard";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { RESUMED_KEY, RESULT_KEY, answersKey, blocksKey, checksKey, clearAttempt, fmtTime, load, loadCurrentAttempt, saveKey, type AttemptState, type BlockState } from "@/lib/client";
import { LETTERS, type TestResult } from "@/lib/types";
import { fetchJson } from "@/lib/fetchJson";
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
  const offset = useRef(0);
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showNav, setShowNav] = useState(false);
  const submitted = useRef(false);
  const [bs, setBs] = useState<BlockState | null>(null);
  const [blockBusy, setBlockBusy] = useState(false);
  const busyRef = useRef(false);
  const retryAt = useRef(0);
  /** Блок жауаптарының серверде қол қойылған соңғы көшірмесі */
  const saveTok = useRef<{ i: number; token: string } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answersRef = useRef<Record<string, number>>({});
  const checksRef = useRef<Record<string, Check>>({});
  const bsRef = useRef<BlockState | null>(null);
  /** Серверге сақталмаған өзгеріс бар */
  const dirty = useRef(false);
  const pushing = useRef(false);
  /** Жауаптар серверге соңғы рет сақталған уақыт (0 — әлі жоқ, -1 — сервер аралық сақтауды қолдамайды) */
  const [cloudAt, setCloudAt] = useState(0);
  const [resumedNote, setResumedNote] = useState<{ n: number } | null>(null);

  useEffect(() => {
    const a = loadCurrentAttempt();
    if (!a) return setMissing(true);
    setAtt(a);
    offset.current = a.clockOffset ?? 0;
    setNow(Date.now() + offset.current);
    const saved = load<Record<string, number>>(localStorage, answersKey(a.attemptId)) || {};
    answersRef.current = saved;
    setAnswers(saved);
    saveTok.current = load(localStorage, saveKey(a.attemptId));
    const ch = load<Record<string, Check>>(localStorage, checksKey(a.attemptId)) || {};
    checksRef.current = ch;
    setChecks(ch);
    const r = load<{ id: string; n: number }>(sessionStorage, RESUMED_KEY);
    if (r?.id === a.attemptId) setResumedNote({ n: r.n });
    sessionStorage.removeItem(RESUMED_KEY);
    if (a.blocks?.length) {
      const savedBs = load<BlockState>(localStorage, blocksKey(a.attemptId));
      const st = savedBs || { index: 0, phase: "run", open: "", openedAt: a.startedAt, locks: [] };
      bsRef.current = st;
      setBs(st);
      const inB = (x: { section: string }) => a.blocks![st.index].sections.includes(x.section);
      // Оралғанда ағымдағы блоктың алғашқы жауапсыз сұрағынан жалғасады
      const open = a.questions.findIndex((x) => inB(x) && saved[x.id] === undefined);
      setIdx(Math.max(0, open >= 0 ? open : a.questions.findIndex(inB)));
    } else {
      const open = a.questions.findIndex((x) => saved[x.id] === undefined);
      setIdx(Math.max(0, open));
    }
  }, []);

  /**
   * Аралық жауаптарды серверге сақтау: компьютер өшіп қалса немесе оқушы басқа компьютерге ауысса,
   * бастау бетіне сол аты-жөні, сыныбы және кодымен кірсе, тест осы жерден жалғасады.
   * beacon=true — бет жабылып жатқанда (sendBeacon жауап күтпейді).
   */
  const pushProgress = useCallback(async (beacon = false) => {
    if (!att || submitted.current || (!beacon && pushing.current)) return;
    const body = JSON.stringify({
      token: att.token, answers: answersRef.current, checks: att.mode === "practice" ? checksRef.current : undefined,
      blocks: bsRef.current ?? undefined, save: saveTok.current ?? undefined,
    });
    dirty.current = false;
    if (beacon) {
      try {
        if (navigator.sendBeacon?.("/api/test/progress", new Blob([body], { type: "text/plain" }))) return;
      } catch {
        // жалғастырамыз
      }
    }
    pushing.current = true;
    try {
      const res = await fetch("/api/test/progress", { method: "POST", body, keepalive: body.length < 60_000, headers: { "Content-Type": "text/plain" } });
      const data = (await res.json().catch(() => ({}))) as { stored?: string };
      if (data.stored === "ok") setCloudAt(Date.now());
      else if (data.stored === "unsupported") setCloudAt(-1);
      else dirty.current = true;
    } catch {
      // Интернет жоқ: жауаптар құрылғыда сақталған, кейін қайта жіберіледі
      dirty.current = true;
    } finally {
      pushing.current = false;
    }
  }, [att]);

  // Өзгеріс болса, 40 секунд сайын серверге жібереміз (Google кестесіне артық жүктеме түспеуі үшін)
  useEffect(() => {
    if (!att) return;
    void pushProgress();
    const t = setInterval(() => {
      if (dirty.current) void pushProgress();
    }, 40_000);
    return () => clearInterval(t);
  }, [att, pushProgress]);

  // Бет жасырылғанда немесе жабылғанда — бірден
  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === "hidden" && dirty.current) void pushProgress(true);
    };
    const hide = () => {
      if (dirty.current) void pushProgress(true);
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", hide);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", hide);
    };
  }, [pushProgress]);

  const saveBs = useCallback((next: BlockState) => {
    bsRef.current = next;
    setBs(next);
    if (att) localStorage.setItem(blocksKey(att.attemptId), JSON.stringify(next));
    // Блок жабылды/ашылды — бұл маңызды күй, бірден сақтаймыз
    dirty.current = true;
    void pushProgress();
  }, [att, pushProgress]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset.current), 1000);
    return () => clearInterval(t);
  }, []);

  const submit = useCallback(async () => {
    if (!att || submitted.current) return;
    submitted.current = true;
    setSubmitting(true);
    setError("");
    try {
      const sv = bs && saveTok.current?.i === bs.index ? saveTok.current.token : undefined;
      const payload = bs ? { token: att.token, answers, locks: bs.locks, open: bs.open, save: sv } : { token: att.token, answers };
      let { ok, data } = await fetchJson<TestResult>("/api/test/submit", { json: payload, retries: 3 });
      if (!ok) throw new Error(data.error || t("Қате", "Ошибка"));
      // Нәтиже кестеге жазылмай қалса, тағы екі рет жібереміз (Әрекет ID бойынша екі рет жазылмайды)
      for (let i = 0; i < 2 && data.saved === "error"; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const again = await fetchJson<TestResult>("/api/test/submit", { json: payload, retries: 1 }).catch(() => null);
        if (again?.ok) ({ ok, data } = again);
      }
      sessionStorage.setItem(RESULT_KEY, JSON.stringify(data));
      clearAttempt(att.attemptId);
      router.push("/result");
    } catch (e) {
      submitted.current = false;
      setSubmitting(false);
      setError(`${(e as Error).message} ${t("Интернет байланысын тексеріп, «Аяқтау» батырмасын қайта басыңыз. Жауаптарыңыз сақталған.", "Проверьте интернет и снова нажмите «Завершить». Ваши ответы сохранены.")}`);
    }
  }, [att, answers, bs, router, t]);

  const blocks = att?.blocks?.length ? att.blocks : null;
  const curBlock = blocks && bs ? blocks[bs.index] : null;
  const lastBlock = !!blocks && !!bs && bs.index === blocks.length - 1;

  /** Ағымдағы блокты жабу: жауаптар серверде қолтаңбамен бекітіледі, оқушы бұл блокқа қайта орала алмайды. */
  const closeBlock = useCallback(async () => {
    if (!att || !bs || !curBlock || busyRef.current || Date.now() < retryAt.current) return;
    busyRef.current = true;
    setBlockBusy(true);
    setError("");
    try {
      const ids = att.questions.filter((x) => curBlock.sections.includes(x.section)).map((x) => x.id);
      const part = Object.fromEntries(ids.filter((id) => answers[id] !== undefined).map((id) => [id, answers[id]]));
      const { ok, data } = await fetchJson<{ lock: string; late: boolean; closedAt: number }>("/api/test/block", {
        json: { token: att.token, action: "close", index: bs.index, open: bs.open, answers: part, save: saveTok.current?.i === bs.index ? saveTok.current.token : undefined },
      });
      if (!ok) throw new Error(data.error || t("Қате", "Ошибка"));
      offset.current = data.closedAt - Date.now();
      setNow(data.closedAt);
      saveBs({ ...bs, phase: "break", closedAt: data.closedAt, locks: [...bs.locks, data.lock], late: !!data.late });
      setConfirm(false);
    } catch (e) {
      retryAt.current = Date.now() + 5000;
      setError(`${(e as Error).message} ${t("Интернет байланысын тексеріңіз. Жауаптарыңыз сақталған.", "Проверьте интернет. Ваши ответы сохранены.")}`);
    } finally {
      busyRef.current = false;
      setBlockBusy(false);
    }
  }, [att, bs, curBlock, answers, saveBs, t]);

  /** Үзілістен кейін келесі блокты ашу */
  const openNext = useCallback(async () => {
    if (!att || !bs || !blocks || busyRef.current || Date.now() < retryAt.current) return;
    busyRef.current = true;
    setBlockBusy(true);
    setError("");
    try {
      const { ok, data } = await fetchJson<{ open: string; openedAt: number }>("/api/test/block", {
        json: { token: att.token, action: "open", index: bs.index + 1, lock: bs.locks[bs.locks.length - 1] },
      });
      if (!ok) throw new Error(data.error || t("Қате", "Ошибка"));
      const index = bs.index + 1;
      saveBs({ index, phase: "run", open: data.open, openedAt: data.openedAt, locks: bs.locks });
      const first = att.questions.findIndex((x) => blocks[index].sections.includes(x.section));
      setIdx(Math.max(0, first));
      window.scrollTo({ top: 0 });
    } catch (e) {
      retryAt.current = Date.now() + 5000;
      setError(`${(e as Error).message} ${t("Интернет байланысын тексеріңіз.", "Проверьте интернет.")}`);
    } finally {
      busyRef.current = false;
      setBlockBusy(false);
    }
  }, [att, bs, blocks, saveBs, t]);

  /**
   * Жауап өзгергеннен кейін бірнеше секундтан соң ағымдағы блоктың жауаптары серверге жіберіліп, қолтаңбалы
   * көшірме алынады. Оқушы беттен шығып кетіп, блок уақыты өткен соң оралса да, уақытында берген жауаптары есептеледі.
   */
  const pushSave = useCallback(async () => {
    if (!att || !bs || bs.phase !== "run" || !curBlock || submitted.current) return;
    const index = bs.index;
    const ids = att.questions.filter((x) => curBlock.sections.includes(x.section)).map((x) => x.id);
    const cur = answersRef.current;
    const part = Object.fromEntries(ids.filter((id) => cur[id] !== undefined).map((id) => [id, cur[id]]));
    try {
      const { ok, data } = await fetchJson<{ save: string }>("/api/test/block", {
        json: { token: att.token, action: "save", index, open: bs.open, answers: part },
        retries: 1,
      });
      if (!ok || !data.save) return;
      saveTok.current = { i: index, token: data.save };
      localStorage.setItem(saveKey(att.attemptId), JSON.stringify(saveTok.current));
      dirty.current = true;
    } catch {
      // Интернет жоқ: жауаптар құрылғыда сақталған, келесі жауапта қайта жіберіледі
    }
  }, [att, bs, curBlock]);

  const scheduleSave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void pushSave(), 3000);
  }, [pushSave]);

  // Бет жасырылғанда (басқа қолданбаға ауысу, бетті жабу) көшірмені бірден жібереміз
  useEffect(() => {
    const h = () => {
      if (document.visibilityState === "hidden" && saveTimer.current) {
        clearTimeout(saveTimer.current);
        saveTimer.current = null;
        void pushSave();
      }
    };
    document.addEventListener("visibilitychange", h);
    return () => document.removeEventListener("visibilitychange", h);
  }, [pushSave]);

  const timed = att ? att.mode !== "practice" : false;
  const remaining = att ? Math.round((att.deadline - now) / 1000) : 0;
  const elapsed = att ? Math.round((now - att.startedAt) / 1000) : 0;

  const blockRemaining = curBlock && bs ? Math.round((bs.openedAt + curBlock.seconds * 1000 - now) / 1000) : 0;
  const breakRemaining = bs?.phase === "break" && bs.closedAt ? Math.round((bs.closedAt + (att?.breakSec ?? 300) * 1000 - now) / 1000) : 0;

  useEffect(() => {
    if (!att || !timed || submitted.current) return;
    if (remaining <= 0) {
      submit();
      return;
    }
    if (!bs || !curBlock) return;
    // Блок уақыты біткенде: соңғы блок болса — тест жіберіледі, әйтпесе блок жабылып, үзіліс басталады
    if (bs.phase === "run" && blockRemaining <= 0) {
      if (lastBlock) submit();
      else closeBlock();
    }
    if (bs.phase === "break" && breakRemaining <= 0) openNext();
  }, [att, timed, remaining, submit, bs, curBlock, blockRemaining, breakRemaining, lastBlock, closeBlock, openNext]);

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

  if (blocks && bs && bs.phase === "break") {
    const nextB = blocks[bs.index + 1];
    return (
      <div className="card mx-auto max-w-lg space-y-4 p-8 text-center">
        <div className="text-4xl">☕</div>
        <h1 className="text-xl font-bold">{t("Үзіліс", "Перерыв")}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {t(`«${blocks[bs.index].name}» бөлімі аяқталды және жауаптар бекітілді. Бұл бөлімге қайта оралу мүмкін емес.`, `Блок «${blocks[bs.index].name}» завершён, ответы зафиксированы. Вернуться к нему нельзя.`)}
        </p>
        {bs.late && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{t("Бөлім уақыты әбден өтіп кеткендіктен, оның жауаптары қабылданбады.", "Время блока истекло, поэтому ответы этого блока не приняты.")}</p>}
        <div className="font-mono text-4xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300" aria-live="polite">{fmtTime(Math.max(0, breakRemaining))}</div>
        <p className="text-sm text-slate-500">
          {t(`Келесі бөлім: «${nextB.name}» (${Math.round(nextB.seconds / 60)} мин). Үзіліс біткенде ол өздігінен басталады.`, `Следующий блок: «${nextB.name}» (${Math.round(nextB.seconds / 60)} мин). После перерыва он начнётся автоматически.`)}
        </p>
        {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
        <button className="btn-primary" onClick={() => { retryAt.current = 0; openNext(); }} disabled={blockBusy}>{t("Келесі бөлімді бастау", "Начать следующий блок")} →</button>
      </div>
    );
  }

  const inBlock = (x: { section: string }) => !curBlock || curBlock.sections.includes(x.section);
  const visible = att.questions.map((x, i) => ({ x, i })).filter(({ x }) => inBlock(x));
  const lastVisible = visible[visible.length - 1]?.i ?? att.questions.length - 1;
  const firstVisible = visible[0]?.i ?? 0;
  const q = att.questions[idx];
  const passage = q.passageId ? passages.get(q.passageId) : undefined;
  const answered = Object.keys(answers).filter((k) => att.questions.some((x) => x.id === k)).length;
  const progress = Math.round((answered / att.questions.length) * 100);
  const check = checks[q.id];
  const sectionName = att.sections.find((s) => s.id === q.section)?.name;

  function choose(i: number) {
    if (check) return;
    const next = { ...answers, [q.id]: i };
    answersRef.current = next;
    setAnswers(next);
    localStorage.setItem(answersKey(att!.attemptId), JSON.stringify(next));
    dirty.current = true;
    if (bs) scheduleSave();
  }

  async function doCheck() {
    if (answers[q.id] === undefined) return;
    let res;
    try {
      res = await fetchJson<Check>("/api/test/check", { json: { token: att!.token, id: q.id, answer: answers[q.id] } });
    } catch (e) {
      return setError((e as Error).message);
    }
    const data = res.data;
    if (!res.ok) return setError(data.error || t("Қате", "Ошибка"));
    const { error: _e, ...check } = data;
    void _e;
    const next = { ...checks, [q.id]: check as Check };
    checksRef.current = next;
    dirty.current = true;
    setChecks(next);
    localStorage.setItem(checksKey(att!.attemptId), JSON.stringify(next));
  }

  const shownRemaining = curBlock ? Math.min(blockRemaining, remaining) : remaining;
  const lowTime = timed && shownRemaining < 300;
  const blockAnswered = visible.filter(({ x }) => answers[x.id] !== undefined).length;
  const finishLabel = blocks && !lastBlock ? t("Бөлімді аяқтау", "Завершить блок") : t("Тестті аяқтау", "Завершить тест");

  return (
    <div className="space-y-4">
      <div className="card sticky top-[4.5rem] z-20 flex flex-wrap items-center gap-3 p-3 sm:p-4">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold">{att.testTitle}</div>
          <div className="truncate text-xs text-slate-500">{att.name} · {att.className} · {att.modeName} · {att.scopeName}</div>
        </div>
        <div className={`rounded-xl px-3 py-1.5 font-mono text-lg font-bold tabular-nums ${lowTime ? "animate-pulse bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" : "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"}`} aria-live="polite">
          ⏱ {timed ? fmtTime(shownRemaining) : fmtTime(elapsed)}
        </div>
        <button className="btn-ghost lg:hidden" onClick={() => setShowNav((s) => !s)}>№ {idx + 1}/{att.questions.length}</button>
        {blocks && bs && (
          <div className="flex w-full flex-wrap gap-1.5 text-xs">
            {blocks.map((b, i) => (
              <span key={b.id} className={`chip ${i < bs.index ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : i === bs.index ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"}`}>
                {i < bs.index ? "✓" : i === bs.index ? "▶" : "🔒"} {b.name} · {Math.round(b.seconds / 60)} {t("мин", "мин")}
              </span>
            ))}
          </div>
        )}
        <div className="w-full">
          <div className="flex justify-between gap-2 text-xs text-slate-500">
            <span>{t("Орындалуы", "Выполнено")}</span>
            <span className="ml-auto" title={t("Компьютер өшіп қалса, басқа компьютерден сол аты-жөні, сынып және кодпен кірсеңіз, тест осы жерден жалғасады", "Если компьютер выключится, войдите с другого компьютера с теми же ФИО, классом и кодом — тест продолжится")}>
              {cloudAt > 0 ? `☁ ${t("Серверге сақталды", "Сохранено на сервере")} ${new Date(cloudAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}` : cloudAt < 0 ? `💾 ${t("Осы құрылғыда сақталды", "Сохранено на этом устройстве")}` : ""}
            </span>
            <span>{answered}/{att.questions.length} · {progress}%</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>

      {resumedNote && (
        <div className="flex items-start gap-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
          <span>✅ {t(`Тест тоқтаған жерінен жалғасты. Сақталған жауаптар: ${resumedNote.n}.`, `Тест продолжен с места остановки. Сохранённых ответов: ${resumedNote.n}.`)}</span>
          <button className="ml-auto text-xs underline" onClick={() => setResumedNote(null)}>{t("Жабу", "Закрыть")}</button>
        </div>
      )}
      <ExamGuard strict={timed} mark={`${att.name} · ${att.className}`}>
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
            <QuestionImage src={q.image} alt={q.imageAlt} />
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
            <button className="btn-ghost" onClick={() => setIdx((i) => Math.max(firstVisible, i - 1))} disabled={idx <= firstVisible}>← {t("Алдыңғы", "Назад")}</button>
            {idx < lastVisible ? (
              <button className="btn-primary" onClick={() => setIdx((i) => i + 1)}>{t("Келесі", "Далее")} →</button>
            ) : (
              <button className="btn-primary" onClick={() => setConfirm(true)}>{finishLabel}</button>
            )}
          </div>
        </div>

        <aside className={`${showNav ? "block" : "hidden"} lg:block`}>
          <div className="card sticky top-48 max-h-[70vh] space-y-4 overflow-y-auto p-4">
            {att.sections.filter((s) => !curBlock || curBlock.sections.includes(s.id)).map((s) => (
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
            <button className="btn-primary w-full" onClick={() => setConfirm(true)}>{finishLabel}</button>
          </div>
        </aside>
      </div>
      </ExamGuard>

      {confirm && blocks && !lastBlock && curBlock && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="card w-full max-w-sm animate-pop p-6">
            <h2 className="text-lg font-bold">{t(`«${curBlock.name}» бөлімін аяқтайсыз ба?`, `Завершить блок «${curBlock.name}»?`)}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {t("Жауап берілді", "Отвечено")}: {blockAnswered}/{visible.length}.{" "}
              {blockAnswered < visible.length && <b className="text-rose-600">{t(`${visible.length - blockAnswered} сұрақ жауапсыз қалды.`, `Без ответа: ${visible.length - blockAnswered}.`)}</b>}
            </p>
            <p className="mt-2 text-sm font-semibold text-amber-700 dark:text-amber-300">{t("Бөлім жабылған соң оған қайта оралу мүмкін емес. Содан кейін 5 минут үзіліс болады.", "После завершения блока вернуться к нему нельзя. Затем будет перерыв 5 минут.")}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setConfirm(false)} disabled={blockBusy}>{t("Оралу", "Вернуться")}</button>
              <button className="btn-primary" onClick={() => { retryAt.current = 0; closeBlock(); }} disabled={blockBusy}>{blockBusy ? t("Жіберілуде…", "Отправка…") : t("Бөлімді аяқтау", "Завершить блок")}</button>
            </div>
          </div>
        </div>
      )}
      {confirm && (!blocks || lastBlock) && (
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
