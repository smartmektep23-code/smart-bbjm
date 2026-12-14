"use client";
import { useEffect, useState } from "react";
import { studentLink } from "@/components/teacher/TeacherNav";

interface School {
  id: string;
  name: string;
  login: string;
  active: boolean;
  created: string;
}

function genPassword() {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const a = new Uint32Array(10);
  crypto.getRandomValues(a);
  return Array.from(a, (x) => abc[x % abc.length]).join("");
}

export default function SchoolsPage() {
  const [list, setList] = useState<School[] | null>(null);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ id: "", name: "", login: "", password: "" });
  const [created, setCreated] = useState<{ name: string; login: string; password: string; link: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState("");

  async function call(method: string, body?: unknown) {
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/teacher/schools", {
      method,
      cache: "no-store",
      ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) {
      setMsg(d.error || "Қате");
      return false;
    }
    setList(d.schools);
    if (d.warning !== undefined || method === "GET") setWarning(d.warning || "");
    return true;
  }
  useEffect(() => {
    call("GET");
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const f = { ...form, id: form.id.trim().toLowerCase(), login: form.login.trim() || form.id.trim().toLowerCase() };
    if (await call("POST", f)) {
      setCreated({ name: f.name, login: f.login, password: f.password, link: studentLink(f.id) });
      setForm({ id: "", name: "", login: "", password: "" });
    }
  }
  async function resetPassword(s: School) {
    const pw = window.prompt(`«${s.name}» үшін жаңа құпиясөз (кемінде 8 таңба):`, genPassword());
    if (!pw) return;
    if (await call("PATCH", { id: s.id, password: pw })) setCreated({ name: s.name, login: s.login, password: pw, link: studentLink(s.id) });
  }
  async function rename(s: School) {
    const name = window.prompt("Мектептің жаңа атауы:", s.name);
    if (name && name !== s.name) await call("PATCH", { id: s.id, name });
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black">Мектептер</h1>
        <p className="mt-1 text-sm text-slate-500">
          Әр мектеп өз логинімен кіреді және тек өз оқушыларының нәтижелерін, есептерін, баптаулары мен сұрақтарын көреді.
          Оқушылар тестті мектептің жеке сілтемесі арқылы бастайды. Бас әкімші (сіз) жоғарғы сол жақтағы тізімнен кез келген мектептің панелін аша аласыз.
        </p>
      </div>

      {warning && <p className="rounded-xl bg-rose-50 p-4 text-sm font-semibold text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">⚠ {warning}</p>}
      {created && (
        <div className="card space-y-1 border-emerald-300 bg-emerald-50 p-5 text-sm dark:border-emerald-500/40 dark:bg-emerald-500/10">
          <div className="font-bold">✓ {created.name}: кіру мәліметтері</div>
          <div>Логин: <code className="font-mono font-bold">{created.login}</code></div>
          <div>Құпиясөз: <code className="font-mono font-bold">{created.password}</code></div>
          <div>Оқушыларға сілтеме: <code className="break-all font-mono">{created.link}</code></div>
          <p className="pt-1 text-xs text-slate-500">Құпиясөзді қазір көшіріп алыңыз: ол кестеде тек шифрланған түрде сақталады, кейін көрсетілмейді.</p>
          <button className="btn-ghost mt-2" onClick={() => setCreated(null)}>Жабу</button>
        </div>
      )}

      <form onSubmit={create} className="card grid gap-3 p-5 sm:grid-cols-2">
        <div className="font-bold sm:col-span-2">Жаңа мектеп қосу</div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="sname">Мектептің атауы</label>
          <input id="sname" className="input" placeholder="мысалы: №12 жалпы білім беретін мектеп" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="sid">Мектеп ID (сілтемеде көрінеді)</label>
          <input id="sid" className="input font-mono" placeholder="sch12" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} maxLength={24} />
          <p className="mt-1 text-xs text-slate-400">Кіші латын әріптері, цифр, сызықша. Кейін өзгертілмейді.</p>
        </div>
        <div>
          <label className="label" htmlFor="slogin">Логин</label>
          <input id="slogin" className="input font-mono" placeholder={form.id || "sch12"} value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value.replace(/\s/g, "") })} maxLength={32} />
          <p className="mt-1 text-xs text-slate-400">Бос қалса, ID логин болады.</p>
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="spw">Құпиясөз</label>
          <div className="flex gap-2">
            <input id="spw" className="input font-mono" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="кемінде 8 таңба" />
            <button type="button" className="btn-ghost shrink-0" onClick={() => setForm({ ...form, password: genPassword() })}>Жасау</button>
          </div>
        </div>
        <div className="flex items-center gap-3 sm:col-span-2">
          <button className="btn-primary" disabled={busy || !form.id || !form.name || form.password.length < 8}>Қосу</button>
          {msg && <span className="text-sm text-rose-600">{msg}</span>}
        </div>
      </form>

      <div className="card overflow-x-auto p-5">
        <div className="mb-3 font-bold">Қосылған мектептер</div>
        {!list ? (
          <p className="text-sm text-slate-400">{msg || "Жүктелуде…"}</p>
        ) : list.length === 0 ? (
          <p className="text-sm text-slate-400">Әзірге басқа мектеп жоқ. Бұрынғы деректер «негізгі мектепке» тиесілі және өзгеріссіз қалады.</p>
        ) : (
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr><th className="py-2">Мектеп</th><th>Логин</th><th>Оқушыларға сілтеме</th><th>Күйі</th><th /></tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id} className="border-t border-slate-100 align-top dark:border-slate-800">
                  <td className="py-2 pr-2"><div className="font-semibold">{s.name}</div><div className="font-mono text-xs text-slate-400">{s.id}</div></td>
                  <td className="py-2 pr-2 font-mono">{s.login}</td>
                  <td className="py-2 pr-2"><code className="break-all font-mono text-xs">{studentLink(s.id)}</code></td>
                  <td className="py-2 pr-2">{s.active ? <span className="chip bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">Белсенді</span> : <span className="chip bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300">Өшірулі</span>}</td>
                  <td className="whitespace-nowrap py-2 text-right">
                    <button className="btn-ghost px-2 py-1 text-xs" disabled={busy} onClick={() => rename(s)}>Атауы</button>{" "}
                    <button className="btn-ghost px-2 py-1 text-xs" disabled={busy} onClick={() => resetPassword(s)}>Құпиясөз</button>{" "}
                    <button className="btn-ghost px-2 py-1 text-xs" disabled={busy} onClick={() => call("PATCH", { id: s.id, active: !s.active })}>{s.active ? "Өшіру" : "Қосу"}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-3 text-xs text-slate-400">Өшірілген мектептің мұғалімдері кіре алмайды, оқушылары тест бастай алмайды; деректері кестеде сақталады.</p>
      </div>
    </div>
  );
}
