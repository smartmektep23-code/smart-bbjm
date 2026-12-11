"use client";
import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { applyFilters, useResults } from "@/components/teacher/useResults";
import { avg, groupAvg, sectionAverages, topicStats } from "@/lib/analytics";

function Report() {
  const sp = useSearchParams();
  const f = Object.fromEntries(sp.entries());
  const { data, error } = useResults();
  const rows = useMemo(() => applyFilters(data?.results || [], f), [data, sp]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <div className="text-rose-600">{error}</div>;
  if (!data) return <div className="py-20 text-center text-slate-400">Жүктелуде…</div>;
  const filt = [f.grade && `${f.grade}-сынып`, f.cls, f.variant && `${f.variant}-нұсқа`, f.mode].filter(Boolean).join(", ") || "барлық нәтиже";
  return (
    <div className="space-y-5 bg-white p-2 text-black">
      <div className="no-print flex justify-end"><button className="btn-primary" onClick={() => window.print()}>🖨 Басып шығару / PDF ретінде сақтау</button></div>
      <h1 className="text-2xl font-black">SMART ББЖМ — нәтижелер есебі</h1>
      <p className="text-sm">Сүзгі: {filt} · Әрекет саны: {rows.length} · Орташа нәтиже: {avg(rows.map((r) => r.percent))}% · Жасалған күні: {new Date().toLocaleDateString("kk-KZ")}</p>
      <div className="grid grid-cols-2 gap-4">
        <table className="w-full text-sm"><thead><tr className="border-b"><th className="text-left">Сынып</th><th>Әрекет</th><th>Орташа %</th></tr></thead>
          <tbody>{groupAvg(rows, (r) => r.className).map((x) => <tr key={x.name} className="border-b"><td>{x.name}</td><td className="text-center">{x.count}</td><td className="text-center">{x.percent}</td></tr>)}</tbody></table>
        <table className="w-full text-sm"><thead><tr className="border-b"><th className="text-left">Пән</th><th>Орташа %</th></tr></thead>
          <tbody>{sectionAverages(rows).map((x) => <tr key={x.name} className="border-b"><td>{x.name}</td><td className="text-center">{x.percent}</td></tr>)}</tbody></table>
      </div>
      <h2 className="font-bold">Қиын тақырыптар (ең төмен 10)</h2>
      <table className="w-full text-sm"><tbody>{topicStats(rows).slice(0, 10).map((t) => <tr key={t.section + t.topic} className="border-b"><td>{t.section}</td><td>{t.topic}</td><td className="text-right">{t.c}/{t.t} ({t.percent}%)</td></tr>)}</tbody></table>
      <h2 className="font-bold">Нәтижелер</h2>
      <table className="w-full text-xs">
        <thead><tr className="border-b text-left">{["Күні", "Аты-жөні", "Сынып", "Нұсқа", "Режим", "Бөлім", "Балл", "%", "Уақыт"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.attemptId} className="border-b"><td>{r.date}</td><td>{r.name}</td><td>{r.className}</td><td>{r.variant}</td><td>{r.mode}</td><td>{r.scope}</td><td>{r.score}/{r.maxScore}</td><td>{r.percent}</td><td>{r.time}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

export default function Page() {
  return <Suspense><Report /></Suspense>;
}
