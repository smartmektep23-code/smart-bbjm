"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchJson } from "@/lib/fetchJson";
import { studentLink } from "@/components/teacher/TeacherNav";

interface Row {
  name: string;
  className: string;
  code: string;
}
interface Me {
  school: { id: string; name: string };
}

const RU_SUFFIX = " (орыс)";
const CODE_RE = /^[A-Za-z0-9]{3,12}$/;

/** «4а», «4 А», «4A», «4А рус», «4А (орыс)» → тізімдегі сынып атауы */
function matchClass(cell: string, classes: string[]): string | null {
  const ru = /(орыс|рус)/i.test(cell);
  const base = cell
    .replace(/\((орыс|рус)[^)]*\)|орыс|рус\S*/gi, "")
    .replace(/\s+/g, "")
    .toUpperCase()
    .replace(/A/g, "А");
  if (!/^(4|9)[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ]{1,2}$/.test(base)) return null;
  const want = ru ? base + RU_SUFFIX : base;
  if (classes.includes(want)) return want;
  // «орыс» жазылмаса да, сынып тек орыс сыныптарында болса
  if (!ru && classes.includes(base + RU_SUFFIX) && !classes.includes(base)) return base + RU_SUFFIX;
  return null;
}

/** Бір жол: аты-жөні (бос орыны бар ең ұзын ұяшық), сынып, код (міндетті емес) — бағандардың реті маңызды емес */
function parseRows(table: string[][], classes: string[]) {
  const ok: Row[] = [];
  const skipped: string[] = [];
  for (const cells0 of table) {
    const cells = cells0.map((c) => c.trim()).filter(Boolean);
    if (!cells.length) continue;
    let className: string | null = null;
    let classIdx = -1;
    cells.forEach((c, i) => {
      if (className) return;
      const m = matchClass(c, classes);
      if (m) {
        className = m;
        classIdx = i;
      }
    });
    const rest = cells.filter((_, i) => i !== classIdx);
    const name = rest.filter((c) => /\s/.test(c) && !/\d/.test(c)).sort((a, b) => b.length - a.length)[0] || "";
    const code = rest.find((c) => c !== name && CODE_RE.test(c) && /\d/.test(c)) || rest.find((c) => c !== name && CODE_RE.test(c)) || "";
    if (!className || !name) {
      // Тақырып жолын («Аты-жөні», «Сыныбы») үнсіз өткіземіз
      if (!/аты|сынып|фио|класс|код/i.test(cells.join(" "))) skipped.push(cells.join(" | "));
      continue;
    }
    ok.push({ name: name.replace(/\s+/g, " "), className, code: code.toUpperCase() });
  }
  return { ok, skipped };
}

function parseText(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .map((l) => (l.includes("\t") ? l.split("\t") : l.includes(";") ? l.split(";") : l.split(",")));
}

export default function RosterPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [classes, setClasses] = useState<string[]>([]);
  const [me, setMe] = useState<Me | null>(null);
  const [msg, setMsg] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [paste, setPaste] = useState("");
  const [skipped, setSkipped] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const [add, setAdd] = useState<Row>({ name: "", className: "", code: "" });
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchJson<{ roster: Row[]; classes: string[] }>("/api/teacher/roster").then(({ ok, data }) => {
      if (!ok) return setMsg(data.error || "Қате");
      setRows(data.roster);
      setClasses(data.classes);
    }).catch((e) => setMsg((e as Error).message));
    fetchJson<Me>("/api/teacher/me").then(({ ok, data }) => ok && setMe(data)).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const shown = useMemo(
    () =>
      (rows || [])
        .map((r, i) => ({ r, i }))
        .filter(({ r }) => (!filter || r.className === filter) && (!q || r.name.toLowerCase().includes(q.toLowerCase()) || r.code.includes(q.toUpperCase()))),
    [rows, filter, q],
  );
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows || []) m.set(r.className, (m.get(r.className) || 0) + 1);
    return m;
  }, [rows]);

  if (!rows) return <div className="py-20 text-center text-slate-400">{msg || "Жүктелуде…"}</div>;

  const change = (next: Row[]) => {
    setRows(next);
    setDirty(true);
    setMsg("");
  };
  const upd = (i: number, k: keyof Row, v: string) => change(rows.map((r, j) => (j === i ? { ...r, [k]: k === "code" ? v.toUpperCase() : v } : r)));

  function importTable(table: string[][]) {
    const { ok, skipped } = parseRows(table, classes);
    const known = new Set(rows!.map((r) => `${r.name.toLowerCase()}|${r.className}`));
    const fresh = ok.filter((r) => !known.has(`${r.name.toLowerCase()}|${r.className}`));
    change([...rows!, ...fresh]);
    setSkipped(skipped);
    setMsg(`${fresh.length} оқушы қосылды${ok.length - fresh.length ? `, ${ok.length - fresh.length} оқушы тізімде бұрыннан бар` : ""}${skipped.length ? `, ${skipped.length} жол танылмады (төменде)` : ""}. Енді «Сақтау» батырмасын басыңыз.`);
  }

  async function onFile(f: File) {
    setMsg("Файл оқылуда…");
    if (/\.(csv|txt|tsv)$/i.test(f.name)) return importTable(parseText(await f.text()));
    const fd = new FormData();
    fd.append("file", f);
    const r = await fetch("/api/teacher/roster/parse", { method: "POST", body: fd });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setMsg(d.error || "Файлды оқу мүмкін болмады.");
    importTable(d.rows);
  }

  async function save() {
    setBusy(true);
    setErrors([]);
    setMsg("Сақталуда…");
    const { ok, data } = await fetchJson<{ roster: Row[]; errors?: string[] }>("/api/teacher/roster", { method: "PUT", json: { roster: rows }, retries: 1 });
    setBusy(false);
    if (!ok) {
      setMsg(data.error || "Сақтау мүмкін болмады.");
      setErrors(data.errors || []);
      return;
    }
    setRows(data.roster);
    setDirty(false);
    setMsg("✓ Сақталды. Коды жоқ оқушыларға код автоматты берілді.");
  }

  function printCards() {
    if (dirty) return setMsg("Алдымен тізімді сақтаңыз: жаңа оқушылардың коды сақтағанда беріледі.");
    window.print();
  }

  const link = me ? studentLink(me.school.id) : "";
  const cards = shown.map(({ r }) => r).filter((r) => r.code);

  return (
    <>
      <div className="no-print space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black">Оқушылар тізімі мен кодтар</h1>
            <p className="text-sm text-slate-500">Барлығы: {rows.length} оқушы{[...counts].length ? ` · ${[...counts].sort().map(([c, n]) => `${c}: ${n}`).join(" · ")}` : ""}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={printCards} disabled={!cards.length}>Код карточкаларын басып шығару{filter ? ` (${filter})` : ""}</button>
            <button className="btn-primary" onClick={save} disabled={busy || !dirty}>{busy ? "Сақталуда…" : "Сақтау"}</button>
          </div>
        </div>

        <div className="card border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <b>Маңызды:</b> тізімде кемінде бір оқушы болса, тестті <b>тек тізімдегі оқушылар</b> бастай алады: аты-жөні, сыныбы және коды тізіммен дәл сәйкес келуі керек.
          Бұл басқа біреудің атынан тест тапсыруға жол бермейді. Тізімді толық толтырған соң ғана сақтаңыз. Тізімді толық өшірсеңіз, тексеру өшеді.
        </div>

        <div className="card space-y-3 p-5 text-sm">
          <div className="font-bold">Excel-ден қосу</div>
          <p className="text-slate-500">
            Excel файлын (.xlsx немесе .csv) жүктеңіз, не болмаса Excel-ден бағандарды көшіріп, төмендегі өріске қойыңыз. Әр жолда: <b>Аты-жөні</b>, <b>Сыныбы</b> және қаласаңыз <b>Коды</b>
            (бағандардың реті маңызды емес). Орыс сыныбын «4А (орыс)» немесе «4А рус» деп жазыңыз. Коды жоқ оқушыларға код сақтағанда автоматты беріледі.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileRef} type="file" accept=".xlsx,.csv,.txt,.tsv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
            <button className="btn-ghost" onClick={() => fileRef.current?.click()}>Файл таңдау</button>
            <span className="text-slate-400">немесе</span>
          </div>
          <textarea className="input min-h-[110px] font-mono text-xs" placeholder={"Ахметов Әли\t4А\nСерікова Аружан\t4Ә\nИванов Пётр\t4Б (орыс)"} value={paste} onChange={(e) => setPaste(e.target.value)} />
          <button className="btn-ghost" disabled={!paste.trim()} onClick={() => { importTable(parseText(paste)); setPaste(""); }}>Тізімге қосу</button>
          {skipped.length > 0 && (
            <div className="rounded-xl bg-rose-50 p-3 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">
              <div className="font-semibold">Танылмаған жолдар (сынып немесе аты-жөні табылмады):</div>
              <ul className="mt-1 list-disc pl-5">{skipped.slice(0, 15).map((s, i) => <li key={i}>{s}</li>)}</ul>
              {skipped.length > 15 && <div>… тағы {skipped.length - 15}</div>}
              <div className="mt-1 text-xs">Мектеп сыныптары: {classes.join(", ")}. Сыныптарды «Баптаулар» бетінде өзгертуге болады.</div>
            </div>
          )}
        </div>

        <div className="card space-y-3 p-5 text-sm">
          <div className="font-bold">Бір оқушы қосу</div>
          <div className="grid gap-2 sm:grid-cols-[1fr_160px_150px_auto]">
            <input className="input" placeholder="Аты-жөні" value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} />
            <select className="input" value={add.className} onChange={(e) => setAdd({ ...add, className: e.target.value })}>
              <option value="">Сынып</option>
              {classes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input className="input font-mono" placeholder="Код (міндетті емес)" value={add.code} onChange={(e) => setAdd({ ...add, code: e.target.value.toUpperCase() })} />
            <button className="btn-ghost" disabled={!add.name.trim() || !add.className} onClick={() => { change([...rows, { ...add, name: add.name.trim() }]); setAdd({ name: "", className: add.className, code: "" }); }}>Қосу</button>
          </div>
        </div>

        {msg && <div className="card p-3 text-sm font-semibold">{msg}</div>}
        {errors.length > 0 && (
          <div className="card bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">
            <ul className="list-disc pl-5">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
          </div>
        )}

        <div className="card p-5">
          <div className="mb-3 flex flex-wrap gap-2">
            <select aria-label="Сынып бойынша сүзу" className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">Барлық сынып</option>
              {classes.map((c) => <option key={c} value={c}>{c} ({counts.get(c) || 0})</option>)}
            </select>
            <input className="input w-auto flex-1" placeholder="Аты-жөні немесе код бойынша іздеу" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {rows.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">Тізім бос. Қазір кез келген оқушы өз аты-жөні мен өзі ойлап тапқан кодымен тест бастай алады.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-slate-400">
                  <tr><th className="py-2">№</th><th>Аты-жөні</th><th>Сыныбы</th><th>Коды</th><th /></tr>
                </thead>
                <tbody>
                  {shown.map(({ r, i }, n) => (
                    <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-1.5 pr-2 text-slate-400">{n + 1}</td>
                      <td className="pr-2"><input aria-label="Аты-жөні" className="input py-1.5" value={r.name} onChange={(e) => upd(i, "name", e.target.value)} /></td>
                      <td className="pr-2">
                        <select aria-label="Сыныбы" className="input py-1.5" value={r.className} onChange={(e) => upd(i, "className", e.target.value)}>
                          {!classes.includes(r.className) && <option value={r.className}>{r.className || "—"}</option>}
                          {classes.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </td>
                      <td className="pr-2"><input aria-label="Коды" className="input py-1.5 font-mono" placeholder="авто" value={r.code} onChange={(e) => upd(i, "code", e.target.value)} /></td>
                      <td><button className="rounded-lg px-2 py-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10" onClick={() => change(rows.filter((_, j) => j !== i))} aria-label={`${r.name} өшіру`}>Өшіру</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Басып шығаруға арналған код карточкалары (экранда көрінбейді) */}
      <div className="print-only">
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
          {cards.map((r) => (
            <div key={r.code} style={{ border: "1px dashed #999", borderRadius: 8, padding: "10px 12px", breakInside: "avoid", fontSize: 13 }}>
              <div style={{ fontSize: 11, color: "#666" }}>SMART ББЖМ{me ? ` · ${me.school.name}` : ""}</div>
              <div style={{ fontWeight: 800, fontSize: 15, marginTop: 2 }}>{r.name}</div>
              <div>Сыныбы: <b>{r.className}</b></div>
              <div>Оқушы коды: <b style={{ fontFamily: "monospace", fontSize: 17, letterSpacing: 2 }}>{r.code}</b></div>
              <div style={{ fontSize: 11, color: "#444", marginTop: 4, wordBreak: "break-all" }}>Тест: {link}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
