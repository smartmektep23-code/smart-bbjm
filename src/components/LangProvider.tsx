"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Lang } from "@/lib/types";

const KEY = "sbjm_lang";
interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** Мәтінді тілге қарай таңдау: t("қазақша", "по-русски") */
  t: (kk: string, ru: string) => string;
}
const LangCtx = createContext<Ctx>({ lang: "kk", setLang: () => {}, t: (kk) => kk });

export default function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("kk");
  useEffect(() => {
    const saved = localStorage.getItem(KEY);
    if (saved === "ru" || saved === "kk") setLangState(saved);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((l: Lang) => {
    localStorage.setItem(KEY, l);
    setLangState(l);
  }, []);
  const t = useCallback((kk: string, ru: string) => (lang === "ru" ? ru : kk), [lang]);
  return <LangCtx.Provider value={{ lang, setLang, t }}>{children}</LangCtx.Provider>;
}

export function useLang() {
  return useContext(LangCtx);
}

export function LangToggle() {
  const { lang, setLang } = useLang();
  return (
    <div className="flex overflow-hidden rounded-xl border border-slate-200 text-sm font-bold dark:border-slate-700" role="group" aria-label="Тіл / Язык">
      {(["kk", "ru"] as Lang[]).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={`px-2.5 py-1.5 transition sm:px-3 sm:py-2 ${lang === l ? "bg-indigo-600 text-white" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`}
        >
          {l === "kk" ? "ҚАЗ" : "РУС"}
        </button>
      ))}
    </div>
  );
}

/** Сервер (layout) ішінде қолдануға арналған екі тілді мәтін */
export function T({ kk, ru }: { kk: string; ru: string }) {
  const { t } = useLang();
  return <>{t(kk, ru)}</>;
}
