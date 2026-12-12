"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { applyFilters, BACKEND_NAMES, Filters, Stat, useResults } from "@/components/teacher/useResults";
import { PercentBars, SkillRadar } from "@/components/Charts";
import { avg, groupAvg, sectionAverages, topicStats } from "@/lib/analytics";
import { fmtTime } from "@/lib/client";

export default function Overview() {
  const { data, error, reload } = useResults();
  const [f, setF] = useState<Record<string, string>>({});
  const rows = useMemo(() => applyFilters(data?.results || [], f), [data, f]);

  const stats = useMemo(() => {
    const students = new Set(rows.map((r) => r.studentId));
    const byClass = groupAvg(rows, (r) => r.className);
    const byVariant = groupAvg(rows, (r) => `${r.variant}-н`).sort((a, b) => parseInt(a.name) - parseInt(b.name));
    const sections = sectionAverages(rows);
    const topics = topicStats(rows).filter((t) => t.t >= 1);
    // Қате сұрақтар: қате жауап саны / осы сұрақ кірген әрекеттер саны (жуық)
    const wrong = new Map<string, number>();
    for (const r of rows) for (const id of r.wrongIds) wrong.set(id, (wrong.get(id) || 0) + 1);
    const hardest = [...wrong.entries()]
      .map(([id, n]) => {
        const m = data?.meta[id];
        const covering = rows.filter((r) => r.variant === m?.v && r.className.startsWith(String(m?.g))).length || 1;
        return { id, n, rate: Math.round((n / covering) * 100), m };
      })
      .filter((x) => x.m)
      .sort((a, b) => b.rate - a.rate || b.n - a.n)
      .slice(0, 10);
    const byStudent = new Map<string, { name: string; cls: string; xs: number[] }>();
    for (const r of rows) {
      const x = byStudent.get(r.studentId) || { name: r.name, cls: r.className, xs: [] };
      x.xs.push(r.percent);
      byStudent.set(r.studentId, x);
    }
    const ranking = [...byStudent.entries()].map(([id, x]) => ({ id, ...x, avg: avg(x.xs) })).sort((a, b) => b.avg - a.avg);
    return { students: students.size, byClass, byVariant, sections, topics, hardest, ranking };
  }, [rows, data]);

  if (error) return <div className="card p-6 text-rose-600">{error} <button className="btn-ghost ml-2" onClick={reload}>Қайталау</button></div>;
  if (!data) return <div className="py-20 text-center text-slate-400">Жүктелуде…</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">Шолу</h1>
          <p className="text-sm text-slate-500">Дереккөз: {BACKEND_NAMES[data.backend]}</p>
        </div>
        <div className="flex gap-2"><Filters value={f} onChange={setF} /><button className="btn-ghost" onClick={reload} title="Жаңарту">↻</button></div>
      </div>
      {data.backend === "local" && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">Google Sheets байланысы бапталмаған: нәтижелер тек сервердің уақытша жадына жазылады. Vercel-де олар бірнеше минуттан кейін немесе жаңа жариялаудан соң жоғалады. Vercel → Settings → Environment Variables бөліміне APPS_SCRIPT_URL және APPS_SCRIPT_SECRET қосыңыз (README-дегі нұсқаулық бойынша), содан кейін Redeploy жасаңыз.</p>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Тапсырылған тест" value={rows.length} />
        <Stat label="Оқушы саны" value={stats.students} />
        <Stat label="Орташа нәтиже" value={`${avg(rows.map((r) => r.percent))}%`} />
        <Stat label="Орташа уақыт" value={fmtTime(avg(rows.map((r) => r.timeSec)))} />
      </div>
      {rows.length === 0 ? (
        <div className="card p-10 text-center text-slate-500">Әзірге нәтиже жоқ. Оқушылар тест тапсырғаннан кейін мұнда аналитика пайда болады.</div>
      ) : (
        <>
          <div className="grid gap-6 xl:grid-cols-2">
            <div className="card p-5"><h2 className="font-bold">Сыныптардың орташа көрсеткіші</h2><PercentBars data={stats.byClass} /></div>
            <div className="card p-5"><h2 className="font-bold">Нұсқалар бойынша орташа нәтиже</h2><PercentBars data={stats.byVariant} /></div>
            <div className="card p-5"><h2 className="font-bold">Пәндер бойынша білім деңгейі</h2>
              {stats.sections.length >= 3 ? <SkillRadar data={stats.sections.map((s) => ({ name: s.name.replace("Оқу сауаттылығы ", "").replace(" сауаттылығы", ""), percent: s.percent }))} /> : <PercentBars data={stats.sections} />}
            </div>
            <div className="card p-5">
              <h2 className="font-bold">Қиын тақырыптар</h2>
              <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
                {stats.topics.slice(0, 12).map((t) => (
                  <div key={t.section + t.topic}>
                    <div className="flex justify-between text-sm"><span>{t.section} — {t.topic}</span><b>{t.percent}%</b></div>
                    <div className="mt-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400" style={{ width: `${t.percent}%` }} /></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="grid gap-6 xl:grid-cols-2">
            <div className="card p-5">
              <h2 className="font-bold">Ең көп қате жіберілген сұрақтар</h2>
              <ol className="mt-3 space-y-2 text-sm">
                {stats.hardest.map((h) => (
                  <li key={h.id} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                    <div className="flex justify-between gap-2"><code className="text-xs text-indigo-600">{h.id}</code><span className="chip bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">{h.n} қате · ~{h.rate}%</span></div>
                    <div className="mt-1 line-clamp-2 text-slate-600 dark:text-slate-300">{h.m!.x}</div>
                  </li>
                ))}
              </ol>
              <Link href="/teacher/questions" className="mt-3 inline-block text-sm font-semibold text-indigo-600">Сұрақтар базасына өту →</Link>
            </div>
            <div className="card p-5">
              <h2 className="font-bold">Рейтинг</h2>
              <table className="mt-3 w-full text-sm">
                <thead className="text-left text-xs text-slate-500"><tr><th className="py-1">#</th><th>Оқушы</th><th>Сынып</th><th>Тест</th><th className="text-right">Орташа</th></tr></thead>
                <tbody>
                  {stats.ranking.slice(0, 15).map((s, i) => (
                    <tr key={s.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-1.5">{i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</td>
                      <td><Link className="hover:text-indigo-600" href={`/teacher/students?id=${encodeURIComponent(s.id)}`}>{s.name}</Link></td>
                      <td>{s.cls}</td><td>{s.xs.length}</td><td className="text-right font-bold">{s.avg}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
