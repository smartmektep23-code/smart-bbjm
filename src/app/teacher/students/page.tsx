"use client";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useResults } from "@/components/teacher/useResults";
import { ProgressLine, SkillRadar, PercentBars } from "@/components/Charts";
import { avg, sectionAverages, topicStats } from "@/lib/analytics";

const MODE_LINES = [
  { key: "Дайындық", name: "Дайындық", color: "#10b981" },
  { key: "Бақылау", name: "Бақылау", color: "#6366f1" },
  { key: "Қорытынды сынақ", name: "Қорытынды сынақ", color: "#d946ef" },
];

function Students() {
  const sp = useSearchParams();
  const { data, error } = useResults();
  const [q, setQ] = useState("");
  const [cls, setCls] = useState("");
  const [sel, setSel] = useState<string | null>(sp.get("id"));

  const students = useMemo(() => {
    const m = new Map<string, { id: string; name: string; cls: string; n: number; xs: number[] }>();
    for (const r of data?.results || []) {
      const x = m.get(r.studentId) || { id: r.studentId, name: r.name, cls: r.className, n: 0, xs: [] };
      x.n++;
      x.xs.push(r.percent);
      m.set(r.studentId, x);
    }
    return [...m.values()]
      .filter((s) => (!cls || s.cls === cls) && (!q || s.name.toLowerCase().includes(q.toLowerCase()) || s.id.includes(q.toUpperCase())))
      .sort((a, b) => a.cls.localeCompare(b.cls) || a.name.localeCompare(b.name, "kk"));
  }, [data, q, cls]);

  const rows = useMemo(() => (data?.results || []).filter((r) => r.studentId === sel).sort((a, b) => a.date.localeCompare(b.date)), [data, sel]);
  const fullRows = rows.filter((r) => r.scope === "Толық тест");
  const progress = useMemo(() => {
    const pts = [];
    for (let v = 1; v <= 10; v++) {
      const p: Record<string, number | string | null> = { label: `${v}-н` };
      for (const m of MODE_LINES) {
        const last = fullRows.filter((r) => r.variant === v && r.mode === m.key).at(-1);
        p[m.key] = last ? last.percent : null;
      }
      pts.push(p);
    }
    return pts;
  }, [fullRows]);

  if (error) return <div className="card p-6 text-rose-600">{error}</div>;
  if (!data) return <div className="py-20 text-center text-slate-400">Жүктелуде…</div>;
  const st = students.find((s) => s.id === sel) || (sel && rows[0] ? { id: sel, name: rows[0].name, cls: rows[0].className } : null);

  return (
    <div className="grid gap-6 xl:grid-cols-[320px_1fr]">
      <div className="card space-y-3 p-4">
        <h1 className="text-xl font-black">Оқушылар</h1>
        <input className="input" placeholder="Аты-жөні немесе ID" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" value={cls} onChange={(e) => setCls(e.target.value)}>
          <option value="">Барлық сынып</option>
          {["4А", "4Ә", "4Б", "9А", "9Ә", "9Б"].map((c) => <option key={c}>{c}</option>)}
        </select>
        <div className="max-h-[60vh] space-y-1 overflow-y-auto">
          {students.length === 0 && <p className="text-sm text-slate-500">Оқушы табылмады.</p>}
          {students.map((s) => (
            <button key={s.id} onClick={() => setSel(s.id)} className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm ${sel === s.id ? "bg-indigo-600 text-white" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`}>
              <span><b>{s.name}</b><br /><span className="text-xs opacity-70">{s.cls} · {s.id}</span></span>
              <span className="text-xs font-bold">{avg(s.xs)}%</span>
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-6">
        {!st ? (
          <div className="card p-10 text-center text-slate-500">Сол жақтан оқушыны таңдаңыз.</div>
        ) : (
          <>
            <div className="card p-5">
              <h2 className="text-xl font-black">{st.name}</h2>
              <p className="text-sm text-slate-500">{st.cls} · {st.id} · {rows.length} әрекет · орташа {avg(rows.map((r) => r.percent))}%</p>
              <h3 className="mt-4 font-bold">1–10 нұсқадағы даму графигі (толық тест)</h3>
              <ProgressLine data={progress} lines={MODE_LINES} />
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="card p-5"><h3 className="font-bold">Пәндер бойынша</h3>
                {sectionAverages(rows).length >= 3 ? <SkillRadar data={sectionAverages(rows).map((s) => ({ name: s.name.replace("Оқу сауаттылығы ", "").replace(" сауаттылығы", ""), percent: s.percent }))} /> : <PercentBars data={sectionAverages(rows)} />}
              </div>
              <div className="card p-5"><h3 className="font-bold">Қиын тақырыптар</h3>
                <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto text-sm">
                  {topicStats(rows).filter((t) => t.percent < 100).slice(0, 15).map((t) => (
                    <li key={t.section + t.topic} className="flex justify-between gap-2"><span>{t.section} — {t.topic}</span><b className={t.percent < 50 ? "text-rose-600" : ""}>{t.c}/{t.t}</b></li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="card overflow-x-auto p-5">
              <h3 className="font-bold">Барлық әрекеттер</h3>
              <table className="mt-3 w-full min-w-[640px] text-sm">
                <thead className="text-left text-xs text-slate-500"><tr><th>Күні</th><th>Нұсқа</th><th>Режим</th><th>Бөлім</th><th>Балл</th><th>Пайыз</th><th>Уақыт</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.attemptId} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-1.5">{r.date}</td><td>{r.variant}</td><td>{r.mode}</td><td>{r.scope}</td><td>{r.score}/{r.maxScore}</td><td className="font-bold">{r.percent}%</td><td>{r.time}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense><Students /></Suspense>;
}
