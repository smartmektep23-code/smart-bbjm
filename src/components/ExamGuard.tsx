"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useLang } from "./LangProvider";

/**
 * Тапсырмаларды көшіруден қорғау (тест беті):
 *  - мәтінді белгілеу, көшіру/қию, оң жақ батырма мәзірі, сүйреп апару өшірілген;
 *  - Ctrl/⌘ + C, X, A, S, P, U және әзірлеуші құралдарының пернелері бұғатталған; басып шығаруда бет жасырылады;
 *  - PrintScreen басылса, алмасу буферінен суретті өшіруге тырысамыз;
 *  - бетте оқушының аты-жөні мен сыныбы бар жартылай мөлдір су белгісі (скриншот кімнен шыққаны көрінеді);
 *  - strict (бақылау/қорытынды): терезе фокусын жоғалтқанда (басқа бағдарлама, скриншот құралы, басқа бет)
 *    тапсырмалар жасырылады, шығу саны оқушыға көрсетіледі.
 * Браузерде толық қорғау мүмкін емес (телефонмен суретке түсіру, т.б.), бұл — көшіруді барынша қиындату.
 */
export default function ExamGuard({ strict, mark, children }: { strict: boolean; mark: string; children: ReactNode }) {
  const { t } = useLang();
  const [hidden, setHidden] = useState(false);
  const [leaves, setLeaves] = useState(0);

  useEffect(() => {
    const block = (e: Event) => {
      e.preventDefault();
    };
    // e.code — пернетақта тіліне тәуелсіз (қазақ/орыс раскладкасында да жұмыс істейді)
    const keys = (e: KeyboardEvent) => {
      const c = e.code;
      const mod = e.ctrlKey || e.metaKey;
      if (
        (mod && ["KeyC", "KeyX", "KeyA", "KeyS", "KeyP", "KeyU", "Insert"].includes(c)) ||
        c === "F12" ||
        (mod && e.shiftKey && ["KeyI", "KeyJ", "KeyC", "KeyS"].includes(c))
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (c === "PrintScreen") clearClipboard();
    };
    const keyUp = (e: KeyboardEvent) => {
      if (e.code === "PrintScreen") clearClipboard();
    };
    const opts = { capture: true } as const;
    document.addEventListener("copy", block, opts);
    document.addEventListener("cut", block, opts);
    document.addEventListener("contextmenu", block, opts);
    document.addEventListener("selectstart", block, opts);
    document.addEventListener("dragstart", block, opts);
    document.addEventListener("keydown", keys, opts);
    document.addEventListener("keyup", keyUp, opts);
    document.body.classList.add("exam-guard");
    return () => {
      document.removeEventListener("copy", block, opts);
      document.removeEventListener("cut", block, opts);
      document.removeEventListener("contextmenu", block, opts);
      document.removeEventListener("selectstart", block, opts);
      document.removeEventListener("dragstart", block, opts);
      document.removeEventListener("keydown", keys, opts);
      document.removeEventListener("keyup", keyUp, opts);
      document.body.classList.remove("exam-guard");
    };
  }, []);

  useEffect(() => {
    if (!strict) return;
    const away = () => {
      setHidden((h) => {
        if (!h) setLeaves((n) => n + 1);
        return true;
      });
    };
    const back = () => {
      if (document.visibilityState === "visible" && document.hasFocus()) setHidden(false);
    };
    const vis = () => (document.visibilityState === "hidden" ? away() : back());
    window.addEventListener("blur", away);
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("blur", away);
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [strict]);

  return (
    <div className="exam-guard-area relative">
      <div className={hidden ? "pointer-events-none select-none blur-xl" : undefined} aria-hidden={hidden}>
        {children}
      </div>
      <div className="exam-watermark pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden="true">
        <div className="absolute -inset-1/2 flex rotate-[-24deg] flex-wrap content-start gap-x-24 gap-y-20 text-sm font-semibold text-slate-900/[0.06] dark:text-white/[0.06]">
          {Array.from({ length: 120 }, (_, i) => (
            <span key={i} className="whitespace-nowrap">{mark}</span>
          ))}
        </div>
      </div>
      {hidden && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/80 p-4 text-center text-white backdrop-blur-xl">
          <div className="max-w-sm space-y-3">
            <div className="text-4xl">🔒</div>
            <p className="text-lg font-bold">{t("Тапсырмалар жасырылды", "Задания скрыты")}</p>
            <p className="text-sm text-slate-200">
              {t("Тест кезінде басқа бетке, бағдарламаға өтуге немесе скриншот жасауға болмайды. Таймер тоқтамайды.", "Во время теста нельзя переходить на другие вкладки, программы или делать скриншоты. Таймер не останавливается.")}
            </p>
            <p className="text-xs text-amber-300">{t(`Тест бетінен шығу саны: ${leaves}`, `Выходов со страницы теста: ${leaves}`)}</p>
            <button className="btn-primary" onClick={() => setHidden(false)}>{t("Тестке оралу", "Вернуться к тесту")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function clearClipboard() {
  try {
    void navigator.clipboard?.writeText(" ").catch(() => undefined);
  } catch {
    // рұқсат жоқ болса — елемейміз
  }
}
