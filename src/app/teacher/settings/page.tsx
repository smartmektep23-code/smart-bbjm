"use client";
import { fetchJson } from "@/lib/fetchJson";
import { useEffect, useState } from "react";
import { CLASSES, CLASSES_RU, type Section, type Settings } from "@/lib/types";
import { BACKEND_NAMES } from "@/components/teacher/useResults";
import { FORMAT_NAME, FORMAT_VERSION } from "@/lib/sections";

export default function SettingsPage() {
  const [s, setS] = useState<Settings | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [backend, setBackend] = useState("");
  const [msg, setMsg] = useState("");
  const [cls, setCls] = useState({ kk: "", ru: "" });
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    fetchJson<any>("/api/teacher/settings").then(async ({ ok, data: d }) => {
      if (!ok) return setMsg(d.error);
      setS(d.settings);
      setCls({ kk: (d.settings.classes?.kk ?? CLASSES).join(", "), ru: (d.settings.classes?.ru ?? CLASSES_RU).join(", ") });
      setSections(d.sections);
      setBackend(d.backend);
    }).catch((e) => setMsg((e as Error).message));
  }, []);
  if (!s) return <div className="py-20 text-center text-slate-400">{msg || "Жүктелуде…"}</div>;

  const upd = (g: "4" | "9", id: string, k: "enabled" | "count" | "minutes", v: boolean | number) =>
    setS({ ...s, grades: { ...s.grades, [g]: { ...s.grades[g], sections: { ...s.grades[g].sections, [id]: { ...s.grades[g].sections[id], [k]: v } } } } });
  const updG = (g: "4" | "9", k: "finalOneAttempt" | "finalShowAnswers", v: boolean) => setS({ ...s, grades: { ...s.grades, [g]: { ...s.grades[g], [k]: v } } });

  function resetSpec() {
    const next = structuredClone(s!);
    for (const sec of sections) next.grades[String(sec.grade) as "4" | "9"].sections[sec.id] = { enabled: true, count: sec.count, minutes: sec.minutes };
    next.format = FORMAT_NAME;
    next.formatVersion = FORMAT_VERSION;
    setS(next);
  }
  async function save() {
    setMsg("Сақталуда…");
    const r = await fetch("/api/teacher/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...s, classes: { kk: split(cls.kk), ru: split(cls.ru) } }) });
    const d = await r.json();
    if (!r.ok) return setMsg(d.error);
    setS(d.settings);
    setCls({ kk: (d.settings.classes?.kk ?? CLASSES).join(", "), ru: (d.settings.classes?.ru ?? CLASSES_RU).join(", ") });
    setMsg("✓ Сақталды");
  }

  const split = (x: string) => x.split(/[\s,;]+/).map((c) => c.trim().toUpperCase()).filter(Boolean);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-black">Баптаулар</h1>
      <div className="card space-y-3 p-5 text-sm">
        <div className="font-bold">Мектептің сыныптары</div>
        <p className="text-slate-500">Оқушы тест бастағанда осы тізімнен сыныбын таңдайды. Үтірмен бөліп жазыңыз; сынып 4 немесе 9 санынан басталуы керек (4А, 4Ә, 9В ...).</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="ckk">Қазақ сыныптары</label>
            <input id="ckk" className="input" value={cls.kk} onChange={(e) => setCls({ ...cls, kk: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="cru">Орыс сыныптары (бос болса — жоқ)</label>
            <input id="cru" className="input" value={cls.ru} onChange={(e) => setCls({ ...cls, ru: e.target.value })} />
          </div>
        </div>
      </div>
      <div className="card space-y-2 p-5 text-sm">
        <div><b>Деректер қоймасы:</b> {BACKEND_NAMES[backend] || backend}</div>
        <label className="label mt-3">Тест форматының атауы</label>
        <input className="input" value={s.format} onChange={(e) => setS({ ...s, format: e.target.value })} />
        <p className="text-slate-500">Әдепкі мәндер ББЖМ-нің 2025 жылғы жарияланған форматына сәйкес (4-сынып: 50 тапсырма / 105 мин; 9-сынып: 65 тапсырма / 135 мин). 2026–2027 оқу жылының жеке спецификациясы жарияланса, қайта тексеріңіз. <b>Бақылау</b> мен <b>Қорытынды сынақ</b> әрқашан ББЖМ стандарты бойынша өтеді: әр бөлімнің сұрақ саны мен уақыты тұрақты, нұсқада сұрақ көп болса да оқушыға дәл стандарт саны (мәтін топтары бүтін, қиындық үлесі сақталып) кездейсоқ іріктеледі. Төмендегі кесте тек <b>Дайындық</b> режиміне қолданылады (онда уақыт шектелмейді).</p>
        <button className="btn-ghost" onClick={resetSpec}>Стандарт мәндерге қайтару</button>
      </div>
      {(["4", "9"] as const).map((g) => {
        const secs = sections.filter((x) => String(x.grade) === g);
        const total = secs.reduce((a, x) => a + (s.grades[g].sections[x.id].enabled ? s.grades[g].sections[x.id].count : 0), 0);
        return (
          <div key={g} className="card overflow-x-auto p-5">
            <h2 className="font-bold">{g}-сынып · Дайындық режимі: {total} тапсырма</h2>
            <table className="mt-3 w-full min-w-[520px] text-sm">
              <thead className="text-left text-xs text-slate-500"><tr><th>Бөлім</th><th>Қосулы</th><th>Сұрақ саны</th></tr></thead>
              <tbody>
                {secs.map((x) => {
                  const v = s.grades[g].sections[x.id];
                  return (
                    <tr key={x.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-2">{x.name}</td>
                      <td><input type="checkbox" checked={v.enabled} onChange={(e) => upd(g, x.id, "enabled", e.target.checked)} /></td>
                      <td><input type="number" min={1} max={100} className="input w-24" value={v.count} onChange={(e) => upd(g, x.id, "count", Number(e.target.value))} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="mt-3 flex flex-wrap gap-5 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={s.grades[g].finalOneAttempt} onChange={(e) => updG(g, "finalOneAttempt", e.target.checked)} /> Қорытынды сынақты әр нұсқа бойынша бір рет қана тапсыруға рұқсат</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={s.grades[g].finalShowAnswers} onChange={(e) => updG(g, "finalShowAnswers", e.target.checked)} /> Қорытынды сынақтан кейін дұрыс жауаптарды көрсету</label>
            </div>
          </div>
        );
      })}
      <div className="flex items-center gap-3"><button className="btn-primary" onClick={save}>Сақтау</button><span className="text-sm">{msg}</span></div>
    </div>
  );
}
