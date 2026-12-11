"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const items = [
  ["/teacher", "📊", "Шолу"],
  ["/teacher/students", "🧑‍🎓", "Оқушылар"],
  ["/teacher/results", "📋", "Нәтижелер"],
  ["/teacher/questions", "🗂️", "Сұрақтар базасы"],
  ["/teacher/settings", "⚙️", "Баптаулар"],
];

export default function TeacherNav() {
  const path = usePathname();
  const router = useRouter();
  if (path === "/teacher/login") return null;
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/teacher/login");
    router.refresh();
  }
  return (
    <nav className="no-print card flex gap-1 overflow-x-auto p-2 lg:sticky lg:top-24 lg:flex-col">
      {items.map(([href, icon, label]) => {
        const active = href === "/teacher" ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`}>
            <span>{icon}</span>
            {label}
          </Link>
        );
      })}
      <button onClick={logout} className="flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10">↩ Шығу</button>
    </nav>
  );
}
