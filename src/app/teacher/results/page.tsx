"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { applyFilters, Filters, useResults } from "@/components/teacher/useResults";

export default function ResultsPage() {
  const { data, error, reload } = useResults();
  const [f, setF] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"date" | "percent" | "name">("date");
  const rows = useMemo(() => {
    const r = applyFilters(data?.results || [], f).filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase()) || x.studentId.includes(q.toUpperCase()));
    return [...r].sort((a, b) => (sort === "percent" ? b.percent - a.percent : sort === "name" ? a.name.localeCompare(b.name, "kk") : b.date.localeCompare(a.date)));
  }, [data, f, q, sort]);
  if (error) return <div className="card p-6 text-rose-600">{error}</div>;
  if (!data) return <div className="py-20 text-center text-slate-400">Жүктелуде…</div>;
  const qs = new URLSearchParams({ ...(f.cls ? { class: f.cls } : {}), ...(f.variant ? { variant: f.variant } : {}) }).toString();
  const reportQs = new URLSearchParams(f).toString();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-black">Барлық нәтижелер <span className="text-base font-medium text-slate-400">({rows.length})</span></h1>
        <div className="flex flex-wrap gap-2">
          <a className="btn-primary" href={`/api/teacher/export${qs ? `?${qs}` : ""}`}>⬇ Excel</a>
          <Link className="btn-ghost" href={`/teacher/report${reportQs ? `?${reportQs}` : ""}`} target="_blank">🖨 PDF есеп</Link>
          <button className="btn-ghost" onClick={reload}>↻</button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <input className="input w-60" placeholder="Іздеу: аты-жөні немесе ID" value={q} onChange={(e) => setQ(e.target.value)} />
        <Filters value={f} onChange={setF} />
        <select className="input w-auto" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
          <option value="date">Күні бойынша</option><option value="percent">Нәтиже бойынша</option><option value="name">Аты бойынша</option>
        </select>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[960px] text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500 dark:bg-slate-800/50">
            <tr>{["Күні", "ID", "Аты-жөні", "Сынып", "Нұсқа", "Режим", "Бөлім", "Дұрыс", "Қате", "Балл", "%", "Уақыт"].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.attemptId || r.date + r.studentId} className="border-t border-slate-100 align-top dark:border-slate-800">
                <td className="whitespace-nowrap px-3 py-2">{r.date}</td>
                <td className="px-3 py-2 font-mono text-xs">{r.studentId}</td>
                <td className="px-3 py-2"><Link className="font-medium hover:text-indigo-600" href={`/teacher/students?id=${encodeURIComponent(r.studentId)}`}>{r.name}</Link></td>
                <td className="px-3 py-2">{r.className}</td><td className="px-3 py-2">{r.variant}</td><td className="px-3 py-2">{r.mode}</td>
                <td className="px-3 py-2" title={r.sectionsText}>{r.scope}</td>
                <td className="px-3 py-2">{r.correct}</td><td className="px-3 py-2">{r.wrong}</td><td className="px-3 py-2">{r.score}/{r.maxScore}</td>
                <td className={`px-3 py-2 font-bold ${r.percent >= 80 ? "text-emerald-600" : r.percent < 40 ? "text-rose-600" : ""}`}>{r.percent}</td>
                <td className="px-3 py-2">{r.time}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={12} className="p-8 text-center text-slate-500">Нәтиже жоқ</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
