"use client";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export default function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";
  return (
    <button
      type="button"
      aria-label={dark ? "Жарық режим" : "Қараңғы режим"}
      title={dark ? "Жарық режим" : "Қараңғы режим"}
      onClick={() => setTheme(dark ? "light" : "dark")}
      className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-lg transition hover:scale-105 dark:border-slate-700 dark:bg-slate-900"
    >
      {mounted ? (dark ? "☀️" : "🌙") : ""}
    </button>
  );
}
