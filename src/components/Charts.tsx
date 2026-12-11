"use client";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, PolarAngleAxis, PolarGrid, Radar, RadarChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis, PolarRadiusAxis,
} from "recharts";

const tip = {
  contentStyle: { borderRadius: 12, border: "1px solid rgba(148,163,184,.3)", background: "rgba(15,23,42,.92)", color: "#fff", fontSize: 12 },
  itemStyle: { color: "#fff" },
  labelStyle: { color: "#c7d2fe", fontWeight: 600 },
};
const axis = { fontSize: 11, fill: "currentColor" };
export const colorFor = (p: number) => (p >= 80 ? "#10b981" : p >= 60 ? "#6366f1" : p >= 40 ? "#f59e0b" : "#f43f5e");

export function PercentBars({ data, height = 260 }: { data: { name: string; percent: number; extra?: string }[]; height?: number }) {
  return (
    <div className="text-slate-500" style={{ height }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,.25)" vertical={false} />
          <XAxis dataKey="name" tick={axis} interval={0} tickLine={false} />
          <YAxis domain={[0, 100]} tick={axis} tickLine={false} unit="%" />
          <Tooltip {...tip} formatter={(v) => [`${v}%`, "Нәтиже"]} cursor={{ fill: "rgba(99,102,241,.08)" }} />
          <Bar dataKey="percent" radius={[8, 8, 0, 0]} maxBarSize={56} animationDuration={700}>
            {data.map((d, i) => <Cell key={i} fill={colorFor(d.percent)} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SkillRadar({ data, height = 280 }: { data: { name: string; percent: number }[]; height?: number }) {
  return (
    <div className="text-slate-500" style={{ height }}>
      <ResponsiveContainer>
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid stroke="rgba(148,163,184,.35)" />
          <PolarAngleAxis dataKey="name" tick={{ fontSize: 11, fill: "currentColor" }} />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Radar dataKey="percent" stroke="#7c3aed" fill="#8b5cf6" fillOpacity={0.35} animationDuration={700} />
          <Tooltip {...tip} formatter={(v) => [`${v}%`, "Нәтиже"]} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ProgressLine({ data, lines, height = 280 }: { data: Record<string, number | string | null>[]; lines: { key: string; name: string; color: string }[]; height?: number }) {
  return (
    <div className="text-slate-500" style={{ height }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 16, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,.25)" />
          <XAxis dataKey="label" tick={axis} tickLine={false} />
          <YAxis domain={[0, 100]} tick={axis} unit="%" tickLine={false} />
          <Tooltip {...tip} formatter={(v) => `${v}%`} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {lines.map((l) => (
            <Line key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.color} strokeWidth={2.5} dot={{ r: 4 }} connectNulls animationDuration={700} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Donut({ percent }: { percent: number }) {
  const r = 52, c = 2 * Math.PI * r;
  return (
    <div className="relative h-36 w-36">
      <svg viewBox="0 0 120 120" className="h-36 w-36 -rotate-90">
        <circle cx="60" cy="60" r={r} strokeWidth="12" className="fill-none stroke-slate-200 dark:stroke-slate-800" />
        <circle cx="60" cy="60" r={r} strokeWidth="12" fill="none" stroke="url(#donut-g)" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - percent / 100)} style={{ transition: "stroke-dashoffset 1s ease" }} />
        <defs>
          <linearGradient id="donut-g" x1="0" x2="1"><stop offset="0" stopColor="#6366f1" /><stop offset="1" stopColor="#a855f7" /></linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 grid place-items-center text-3xl font-black tabular-nums">{percent}%</div>
    </div>
  );
}
