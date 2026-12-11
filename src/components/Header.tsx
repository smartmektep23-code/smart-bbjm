import Link from "next/link";
import ThemeToggle from "./ThemeToggle";

export default function Header() {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200/60 bg-white/70 backdrop-blur-xl dark:border-slate-800/60 dark:bg-slate-950/70">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-sm font-black text-white shadow-lg shadow-indigo-500/30">
            S
          </span>
          <span className="text-lg font-extrabold tracking-tight">
            SMART <span className="gradient-text">ББЖМ</span>
          </span>
        </Link>
        <nav className="flex items-center gap-2 text-sm font-medium">
          <Link href="/start" className="hidden rounded-lg px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 sm:block">
            Тест нұсқалары
          </Link>
          <Link href="/teacher" className="rounded-lg px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800">
            Мұғалім
          </Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
