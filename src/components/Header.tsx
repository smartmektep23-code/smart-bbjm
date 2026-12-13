"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import ThemeToggle from "./ThemeToggle";
import { LangToggle, useLang } from "./LangProvider";

export default function Header() {
  const { t } = useLang();
  const path = usePathname() || "";
  const link = (active: boolean) =>
    `rounded-xl px-2.5 py-2 text-sm sm:px-3.5 sm:py-2.5 sm:text-[15px] font-semibold transition ${
      active
        ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
        : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
    }`;
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200/60 bg-white/70 backdrop-blur-xl dark:border-slate-800/60 dark:bg-slate-950/70">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-base font-black text-white shadow-lg shadow-indigo-500/30">
            S
          </span>
          <span className="hidden whitespace-nowrap text-lg font-extrabold min-[440px]:inline tracking-tight sm:text-xl">
            SMART <span className="gradient-text">{t("ББЖМ", "МОДО")}</span>
          </span>
        </Link>
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link href="/start" className={`hidden sm:block ${link(path.startsWith("/start"))}`}>
            {t("Тест нұсқалары", "Варианты теста")}
          </Link>
          <Link href="/teacher" className={link(path.startsWith("/teacher"))}>
            {t("Мұғалім", "Учитель")}
          </Link>
          <LangToggle />
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
