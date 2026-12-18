"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type IconName = "overview" | "students" | "roster" | "results" | "questions" | "settings" | "schools" | "logout";

interface Me {
  school: { id: string; name: string };
  admin: boolean;
  schools?: { id: string; name: string; active: boolean }[];
}

// Inline SVG icons: emoji render differently on each OS (on Windows "🧑‍🎓" splits into two pictures).
function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...p}>
      {name === "overview" && (<><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>)}
      {name === "students" && (<><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>)}
      {name === "roster" && (<><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="11" r="2.5" /><path d="M5.5 17a3.5 3.5 0 0 1 7 0" /><path d="M15 9h3" /><path d="M15 13h3" /></>)}
      {name === "results" && (<><path d="M3 3v18h18" /><path d="M7 15l4-4 3 3 6-6" /></>)}
      {name === "questions" && (<><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z" /><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" /><path d="M10 8.5a2 2 0 1 1 2.5 1.94c-.3.08-.5.36-.5.67V12" /><path d="M12 14.5h.01" /></>)}
      {name === "settings" && (<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></>)}
      {name === "schools" && (<><path d="M3 21h18" /><path d="M5 21V10l7-5 7 5v11" /><path d="M9 21v-5h6v5" /><path d="M12 9v.01" /></>)}
      {name === "logout" && (<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></>)}
    </svg>
  );
}

const items: [string, IconName, string, string][] = [
  ["/teacher", "overview", "Шолу", "Жалпы көрсеткіштер"],
  ["/teacher/students", "students", "Оқушылар", "Әр оқушының дамуы"],
  ["/teacher/roster", "roster", "Тізім мен кодтар", "Оқушыларды тіркеу"],
  ["/teacher/results", "results", "Нәтижелер", "Әр тест бойынша"],
  ["/teacher/questions", "questions", "Сұрақтар базасы", "Нұсқалар мен сұрақтар"],
  ["/teacher/settings", "settings", "Баптаулар", "Жариялау, уақыт"],
];

export function studentLink(schoolId: string) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return schoolId === "main" ? `${origin}/start` : `${origin}/start?school=${schoolId}`;
}

export default function TeacherNav() {
  const path = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (path === "/teacher/login") return;
    fetch("/api/teacher/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(setMe)
      .catch(() => undefined);
  }, [path]);
  if (path === "/teacher/login") return null;
  const nav = me?.admin ? [...items, ["/teacher/schools", "schools", "Мектептер", "Логин, құпиясөз"] as (typeof items)[number]] : items;
  async function switchSchool(id: string) {
    const r = await fetch("/api/teacher/me", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ school: id }) });
    if (r.ok) window.location.reload();
  }
  async function copy() {
    if (!me) return;
    await navigator.clipboard?.writeText(studentLink(me.school.id)).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/teacher/login");
    router.refresh();
  }
  return (
    <nav aria-label="Мұғалім панелі" className="no-print card p-2 lg:sticky lg:top-24 lg:p-3">
      {me && (
        <div className="mb-2 rounded-xl bg-indigo-50 p-3 text-sm dark:bg-indigo-500/10">
          <div className="text-xs font-bold uppercase tracking-wider text-indigo-400">{me.admin ? "Бас әкімші · мектеп" : "Мектеп"}</div>
          {me.admin && me.schools && me.schools.length > 1 ? (
            <select
              aria-label="Мектепті таңдау"
              className="input mt-1 py-1.5 text-sm font-semibold"
              value={me.school.id}
              onChange={(e) => switchSchool(e.target.value)}
            >
              {me.schools.filter((x) => x.active || x.id === me.school.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          ) : (
            <div className="mt-0.5 font-bold text-indigo-900 dark:text-indigo-100">{me.school.name}</div>
          )}
          <button onClick={copy} className="mt-2 text-xs font-semibold text-indigo-600 underline dark:text-indigo-300" title={studentLink(me.school.id)}>
            {copied ? "✓ Көшірілді" : "Оқушыларға сілтемені көшіру"}
          </button>
        </div>
      )}
      <p className="hidden px-3 pb-2 pt-1 text-xs font-bold uppercase tracking-wider text-slate-400 lg:block">Мұғалім панелі</p>
      <div className="flex gap-1.5 overflow-x-auto lg:flex-col lg:gap-1">
        {nav.map(([href, icon, label, hint]) => {
          const active = href === "/teacher" ? path === href : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`group flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 transition lg:py-3 ${
                active
                  ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/25"
                  : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              }`}
            >
              <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition ${
                  active
                    ? "bg-white/20 text-white"
                    : "bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-300"
                }`}
              >
                <Icon name={icon} />
              </span>
              <span className="min-w-0">
                <span className="block whitespace-nowrap text-[15px] font-semibold leading-tight lg:text-base">{label}</span>
                <span className={`hidden truncate text-xs lg:block ${active ? "text-indigo-100" : "text-slate-400"}`}>{hint}</span>
              </span>
            </Link>
          );
        })}
        <div className="my-2 hidden border-t border-slate-200 dark:border-slate-800 lg:block" />
        <button
          onClick={logout}
          className="group flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10 lg:py-3"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-rose-50 dark:bg-rose-500/10">
            <Icon name="logout" />
          </span>
          <span className="whitespace-nowrap text-[15px] font-semibold lg:text-base">Шығу</span>
        </button>
      </div>
    </nav>
  );
}
