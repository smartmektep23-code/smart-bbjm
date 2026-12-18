"use client";
import { fetchJson } from "@/lib/fetchJson";
import RichText from "@/components/RichText";
import QuestionImage from "@/components/QuestionImage";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LETTERS, publishKey, type Lang, type Passage, type Question } from "@/lib/types";
import { SECTIONS, VARIANT_TITLES } from "@/lib/sections";

type Q = Question & { builtin: boolean };
interface Data {
  questions: Q[];
  passages: Passage[];
  issues: { id: string; level: string; message: string }[];
  totals: { all: number; issues: number; duplicates: number };
  counts: Record<string, number>;
  published: Record<string, boolean>;
}
const DIFF: Record<string, string> = { easy: "жеңіл", medium: "орташа", hard: "күрделі" };

export default function QuestionsPage() {
  const [grade, setGrade] = useState<4 | 9>(4);
  const [variant, setVariant] = useState(1);
  const [lang, setLang] = useState<Lang>("kk");
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<Partial<Q> | null>(null);
  const [sec, setSec] = useState("");
  const [showAnswers, setShowAnswers] = useState(true);

  const load = useCallback(() => {
    setErr("");
    fetchJson<NonNullable<typeof data>>(`/api/teacher/questions?grade=${grade}&variant=${variant}&lang=${lang}`)
      .then(async ({ ok, data: d }) => {
        if (!ok) throw new Error(d.error);
        setData(d);
      })
      .catch((e) => setErr(e.message));
  }, [grade, variant, lang]);
  useEffect(load, [load]);

  const key = publishKey(grade, variant, lang);
  const published = Boolean(data?.published[key]);
  const pmap = useMemo(() => new Map(data?.passages.map((p) => [p.id, p]) || []), [data]);
  const list = (data?.questions || []).filter((q) => !sec || q.section === sec);

  async function togglePublish() {
    const r = await fetch("/api/teacher/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, published: !published }) });
    if (!r.ok) setErr((await r.json()).error);
    load();
  }
  async function save(q: Partial<Q>) {
    const r = await fetch("/api/teacher/questions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(q) });
    const d = await r.json();
    if (!r.ok) return d.error as string;
    setEdit(null);
    load();
    return "";
  }
  async function reset(id: string) {
    await fetch(`/api/teacher/questions?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">Сұрақтар базасы</h1>
          {data && <p className="text-sm text-slate-500">Барлығы {data.totals.all} сұрақ · тексеру қатесі: {data.totals.issues} · қайталану: {data.totals.duplicates}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <select className="input w-auto" value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label="Тест тілі">
            <option value="kk">Қазақ сыныптары</option><option value="ru">Орыс сыныптары</option>
          </select>
          <select className="input w-auto" value={grade} onChange={(e) => setGrade(Number(e.target.value) as 4 | 9)}>
            <option value={4}>4-сынып</option><option value={9}>9-сынып</option>
          </select>
          <select className="input w-auto" value={variant} onChange={(e) => setVariant(Number(e.target.value))}>
            {Array.from({ length: 10 }, (_, i) => (
              <option key={i} value={i + 1}>{i + 1}-нұсқа ({data?.counts[publishKey(grade, i + 1, lang)] || 0} сұрақ){data?.published[publishKey(grade, i + 1, lang)] ? " ✓" : ""}</option>
            ))}
          </select>
          <select className="input w-auto" value={sec} onChange={(e) => setSec(e.target.value)}>
            <option value="">Барлық бөлім</option>
            {SECTIONS.filter((s) => s.grade === grade).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <div className="font-bold">{grade}-сынып, {variant}-нұсқа: {VARIANT_TITLES[variant]}{lang === "ru" ? " (орыс тілінде)" : ""}</div>
          <div className="text-sm text-slate-500">{published ? "Оқушыларға жарияланған" : "Жасырын — оқушылар көрмейді"}. Жарияламас бұрын барлық сұрақты қарап шығыңыз.</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showAnswers} onChange={(e) => setShowAnswers(e.target.checked)} /> Дұрыс жауаптарды көрсету</label>
          <button className="btn-ghost" onClick={() => setEdit({ grade, variant, lang, section: sec || SECTIONS.find((s) => s.grade === grade)!.id, options: ["", "", "", ""], correctAnswer: 0, difficulty: "medium", points: 1, source: "authored" })}>+ Жаңа сұрақ</button>
          <button className={published ? "btn-danger" : "btn-primary"} onClick={togglePublish} disabled={!data || data.questions.length === 0}>{published ? "Жасыру" : "Жариялау"}</button>
        </div>
      </div>

      {err && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{err}</p>}
      {data && data.issues.length > 0 && (
        <div className="card border-amber-300 p-4 text-sm">
          <b>Тексеру нәтижесі ({data.issues.length}):</b>
          <ul className="mt-2 list-disc pl-5">{data.issues.slice(0, 30).map((i, k) => <li key={k} className={i.level === "error" ? "text-rose-600" : "text-amber-600"}><code>{i.id}</code> — {i.message}</li>)}</ul>
        </div>
      )}
      {data && data.questions.length === 0 && <div className="card p-10 text-center text-slate-500">Бұл нұсқада әзірге сұрақ жоқ.</div>}

      <div className="space-y-3">
        {list.map((q, n) => {
          const p = q.passageId ? pmap.get(q.passageId) : undefined;
          const prevP = n > 0 ? list[n - 1].passageId : undefined;
          return (
            <div key={q.id}>
              {p && p.id !== prevP && (
                <details className="card mb-3 bg-indigo-50/50 p-4 dark:bg-indigo-500/5">
                  <summary className="cursor-pointer font-semibold text-indigo-700 dark:text-indigo-300">📄 {p.title}</summary>
                  <RichText className="mt-2 text-sm" text={p.text} />
                </details>
              )}
              <div className={`card p-4 ${q.disabled ? "opacity-50" : ""}`}>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <code className="font-bold text-indigo-600">{q.id}</code>
                  <span className="chip bg-slate-100 dark:bg-slate-800">{q.subject}</span>
                  <span className="chip bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{q.topic}</span>
                  <span className="chip bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">ОМ {q.objective}</span>
                  <span className="chip bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">{DIFF[q.difficulty]}</span>
                  <span className="chip bg-slate-100 dark:bg-slate-800">{q.source === "official" ? `ресми: ${q.sourceRef}` : "авторлық"}</span>
                  {q.custom && <span className="chip bg-fuchsia-100 text-fuchsia-700">мұғалім өзгерткен</span>}
                  {q.disabled && <span className="chip bg-rose-100 text-rose-700">өшірілген</span>}
                  {q.calc && <span className="chip bg-emerald-100 text-emerald-700" title={q.calc}>бағдарламалық тексерілген</span>}
                </div>
                <RichText className="mt-2 font-medium" text={q.question} />
                <QuestionImage src={q.image} alt={q.imageAlt} />
                <div className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                  {q.options.map((o, i) => (
                    <div key={i} className={`rounded-lg px-2 py-1 ${showAnswers && i === q.correctAnswer ? "bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300" : ""}`}>{LETTERS[i]}) {o}</div>
                  ))}
                </div>
                {showAnswers && <p className="mt-2 text-sm text-slate-500"><b>Негіздеме:</b> {q.explanation}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="btn-ghost py-1.5" onClick={() => setEdit(q)}>✎ Өңдеу</button>
                  <button className="btn-ghost py-1.5" onClick={() => save({ ...q, disabled: !q.disabled })}>{q.disabled ? "Қосу" : "Өшіру"}</button>
                  {q.custom && <button className="btn-ghost py-1.5" onClick={() => reset(q.id)}>{q.builtin ? "Бастапқы күйге қайтару" : "Жою"}</button>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {edit && <Editor q={edit} passages={data?.passages || []} onClose={() => setEdit(null)} onSave={save} />}
    </div>
  );
}

function Editor({ q, passages, onClose, onSave }: { q: Partial<Q>; passages: Passage[]; onClose: () => void; onSave: (q: Partial<Q>) => Promise<string> }) {
  const [f, setF] = useState<Partial<Q>>({ ...q, options: [...(q.options || ["", "", "", ""])] });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Q, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const secs = SECTIONS.filter((s) => s.grade === f.grade);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
      <form
        className="card my-8 w-full max-w-2xl space-y-3 p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const s = secs.find((x) => x.id === f.section);
          const msg = await onSave({ ...f, subject: s?.name });
          setBusy(false);
          setErr(msg);
        }}
      >
        <h2 className="text-lg font-bold">{f.id ? `Өңдеу: ${f.id}` : "Жаңа сұрақ"}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className="label">Бөлім</label><select className="input" value={f.section} onChange={(e) => set("section", e.target.value)} disabled={Boolean(f.id)}>{secs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          <div><label className="label">Оқу мақсатының коды</label><input className="input" value={f.objective || ""} onChange={(e) => set("objective", e.target.value)} placeholder="4.1.2.8" /></div>
          <div><label className="label">Күрделілік</label><select className="input" value={f.difficulty} onChange={(e) => set("difficulty", e.target.value)}><option value="easy">жеңіл</option><option value="medium">орташа</option><option value="hard">күрделі</option></select></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label">Тақырып</label><input className="input" value={f.topic || ""} onChange={(e) => set("topic", e.target.value)} /></div>
          <div><label className="label">Мәтін / контекст</label><select className="input" value={f.passageId || ""} onChange={(e) => set("passageId", e.target.value)}><option value="">Жоқ</option>{passages.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></div>
        </div>
        <div><label className="label">Сұрақ</label><textarea className="input min-h-24" value={f.question || ""} onChange={(e) => set("question", e.target.value)} /></div>
        {f.options!.map((o, i) => (
          <div key={i} className="flex items-center gap-2">
            <input type="radio" name="correct" checked={f.correctAnswer === i} onChange={() => set("correctAnswer", i)} aria-label={`Дұрыс жауап ${LETTERS[i]}`} />
            <span className="w-5 font-bold">{LETTERS[i]}</span>
            <input className="input" value={o} onChange={(e) => { const opts = [...f.options!]; opts[i] = e.target.value; set("options", opts); }} />
          </div>
        ))}
        <ImageField image={f.image} alt={f.imageAlt} onChange={(image, alt) => setF((x) => ({ ...x, image, imageAlt: alt }))} />
        <div><label className="label">Дұрыс жауаптың негіздемесі</label><textarea className="input min-h-20" value={f.explanation || ""} onChange={(e) => set("explanation", e.target.value)} /></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className="label">Ұпай</label><input type="number" min={1} className="input" value={f.points || 1} onChange={(e) => set("points", Number(e.target.value))} /></div>
          <div className="sm:col-span-2"><label className="label">Тексеру өрнегі (міндетті емес)</label><input className="input font-mono" value={f.calc || ""} onChange={(e) => set("calc", e.target.value)} placeholder="250+175" /></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label">Дереккөз</label><select className="input" value={f.source} onChange={(e) => set("source", e.target.value)}><option value="authored">авторлық</option><option value="official">ресми / жинақ</option></select></div>
          {f.source === "official" && <div><label className="label">Дереккөз сілтемесі</label><input className="input" value={f.sourceRef || ""} onChange={(e) => set("sourceRef", e.target.value)} /></div>}
        </div>
        {err && <p className="text-sm text-rose-600">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Болдырмау</button><button className="btn-primary" disabled={busy}>{busy ? "Сақталуда…" : "Сақтау"}</button></div>
      </form>
    </div>
  );
}

/** Суретті браузерде кішірейтіп, WebP/JPEG пішімінде сығады: Google кестесінің бір ұяшығына сыюы керек (≈40 мың таңба). */
async function compressImage(file: File, limit = 38_000): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("Суретті ашу мүмкін болмады."));
      i.src = url;
    });
    const webp = document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp");
    for (const width of [900, 760, 640, 520, 420, 340]) {
      const scale = Math.min(1, width / (img.naturalWidth || width));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round((img.naturalWidth || width) * scale));
      c.height = Math.max(1, Math.round((img.naturalHeight || width * 0.75) * scale));
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#fff"; // мөлдір фон ақ болады
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      for (const quality of [0.85, 0.7, 0.55, 0.4]) {
        const data = c.toDataURL(webp ? "image/webp" : "image/jpeg", quality);
        if (data.length <= limit) return data;
      }
    }
    throw new Error("Сурет тым күрделі: кішірек немесе қарапайым сурет таңдаңыз.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function ImageField({ image, alt, onChange }: { image?: string; alt?: string; onChange: (image: string, alt: string) => void }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="rounded-xl border border-dashed border-slate-300 p-3 dark:border-slate-700">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="label mb-0">Сурет / сызба (міндетті емес)</span>
        <div className="flex gap-2">
          <label className="btn-ghost cursor-pointer py-1.5">
            {busy ? "Өңделуде…" : image ? "Ауыстыру" : "Сурет жүктеу"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setErr("");
                setBusy(true);
                try {
                  onChange(await compressImage(file), alt || "");
                } catch (x) {
                  setErr((x as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            />
          </label>
          {image && <button type="button" className="btn-ghost py-1.5 text-rose-600" onClick={() => onChange("", "")}>Алып тастау</button>}
        </div>
      </div>
      {image && (
        <>
          <QuestionImage src={image} alt={alt} />
          <input className="input" placeholder="Суреттің қысқа сипаттамасы (мысалы: ABCD тіктөртбұрышы, AB = 6 см)" value={alt || ""} onChange={(e) => onChange(image, e.target.value)} />
        </>
      )}
      {!image && <p className="mt-1 text-xs text-slate-500">Сурет автоматты түрде кішірейтіледі. Сызба, график, карта, фигура суреттерін қосуға болады.</p>}
      {err && <p className="mt-1 text-sm text-rose-600">{err}</p>}
    </div>
  );
}
