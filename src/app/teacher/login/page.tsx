"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

function LoginForm() {
  const sp = useSearchParams();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Қате");
      setBusy(false);
      return;
    }
    const next = sp.get("next");
    window.location.assign(next && next.startsWith("/teacher") && !next.startsWith("/teacher/login") ? next : "/teacher");
  }

  return (
    <form onSubmit={submit} className="card mx-auto mt-10 max-w-sm animate-fade-up space-y-4 p-6">
      <div className="text-center">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-xl text-white">🔐</div>
        <h1 className="mt-3 text-xl font-black">Мұғалім панелі</h1>
        <p className="text-sm text-slate-500">Кіру үшін құпиясөзді енгізіңіз</p>
      </div>
      <input type="password" className="input" placeholder="Құпиясөз" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="current-password" />
      {error && <p className="text-sm text-rose-600">{error}</p>}
      <button className="btn-primary w-full" disabled={busy || !password}>{busy ? "Тексерілуде…" : "Кіру"}</button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
