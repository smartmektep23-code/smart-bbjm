"use client";
import { fetchJson } from "@/lib/fetchJson";
import { useEffect, useState } from "react";
import type { ResultRow } from "@/lib/types";

export type Meta = Record<string, { s: string; t: string; x: string; g: number; v: number }>;

export function useResults() {
  const [data, setData] = useState<{ results: ResultRow[]; meta: Meta; backend: string } | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    fetchJson<NonNullable<typeof data>>("/api/teacher/results")
      .then(async ({ ok, status, data: d }) => {
        if (status === 401) window.location.href = "/teacher/login";
        if (!ok) throw new Error(d.error);
        if (alive) setData(d);
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [tick]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}

export function Filters({
  value, onChange, show = ["grade", "class", "variant", "mode"],
}: {
  value: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
  show?: string[];
}) {
  const set = (k: string, v: string) => onChange({ ...value, [k]: v });
  return (
    <div className="flex flex-wrap gap-2">
      {show.includes("grade") && (
        <select className="input w-auto" value={value.grade || ""} onChange={(e) => set("grade", e.target.value)}>
          <option value="">Барлық сынып деңгейі</option>
          <option value="4">4-сынып</option>
          <option value="9">9-сынып</option>
        </select>
      )}
      {show.includes("class") && (
        <select className="input w-auto" value={value.cls || ""} onChange={(e) => set("cls", e.target.value)}>
          <option value="">Барлық сынып</option>
          {["4А", "4Ә", "4Б", "9А", "9Ә", "9Б"].map((c) => <option key={c}>{c}</option>)}
        </select>
      )}
      {show.includes("variant") && (
        <select className="input w-auto" value={value.variant || ""} onChange={(e) => set("variant", e.target.value)}>
          <option value="">Барлық нұсқа</option>
          {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1}-нұсқа</option>)}
        </select>
      )}
      {show.includes("mode") && (
        <select className="input w-auto" value={value.mode || ""} onChange={(e) => set("mode", e.target.value)}>
          <option value="">Барлық режим</option>
          {["Дайындық", "Бақылау", "Қорытынды сынақ"].map((m) => <option key={m}>{m}</option>)}
        </select>
      )}
    </div>
  );
}

export function applyFilters(rows: ResultRow[], f: Record<string, string>) {
  return rows.filter(
    (r) =>
      (!f.grade || r.className.startsWith(f.grade)) &&
      (!f.cls || r.className === f.cls) &&
      (!f.variant || String(r.variant) === f.variant) &&
      (!f.mode || r.mode === f.mode),
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="card animate-fade-up p-4">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-black tabular-nums">{value}</div>
      {hint && <div className="text-xs text-slate-400">{hint}</div>}
    </div>
  );
}

export const BACKEND_NAMES: Record<string, string> = {
  sheets: "Google Sheets API",
  "apps-script": "Google Apps Script",
  redis: "Vercel Redis (Upstash)",
  local: "Жергілікті файл (тек әзірлеу)",
};
