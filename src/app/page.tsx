import Link from "next/link";

const features = [
  { icon: "📝", title: "10 толық нұсқа", text: "4-сынып: 30 тапсырма / 75 минут. 9-сынып: 75 тапсырма / 150 минут — спецификация құрылымымен." },
  { icon: "⏱️", title: "3 режим", text: "Дайындық (жауапты бірден тексеру), бақылау және қорытынды сынақ." },
  { icon: "🔒", title: "Серверлік бағалау", text: "Дұрыс жауаптар тест аяқталғанға дейін браузерге жіберілмейді." },
  { icon: "📊", title: "Терең талдау", text: "Пәндер мен тақырыптар бойынша нәтиже, қателерге түсіндірме және ұсыныстар." },
  { icon: "📗", title: "Google Sheets", text: "Әр нәтиже SMART_BBJM_RESULTS кестесіне автоматты, қайталанбай жазылады." },
  { icon: "👩‍🏫", title: "Мұғалім панелі", text: "Сынып статистикасы, оқушының даму графигі, қиын тақырыптар, Excel/PDF." },
];

export default function Home() {
  return (
    <div className="space-y-14">
      <section className="grid items-center gap-10 lg:grid-cols-2">
        <div className="animate-fade-up space-y-6">
          <span className="chip bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">4 және 9-сынып · ББЖМ</span>
          <h1 className="text-4xl font-black leading-tight tracking-tight sm:text-5xl">
            ББЖМ-ға <span className="gradient-text">ақылды дайындық</span> платформасы
          </h1>
          <p className="max-w-xl text-lg text-slate-600 dark:text-slate-300">
            Аты-жөніңді жаз, сыныбыңды және тест нұсқасын таңда — тест тапсырып, нәтижеңді әр пән мен тақырып бойынша бірден көр.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/start" className="btn-primary px-6 py-3 text-base">Тестті бастау →</Link>
            <Link href="/teacher" className="btn-ghost px-6 py-3 text-base">Мұғалім панелі</Link>
          </div>
        </div>
        <div className="animate-fade-up card relative overflow-hidden p-6 [animation-delay:120ms]">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-violet-500/20 blur-3xl" />
          <div className="grid grid-cols-2 gap-4">
            {[
              ["4-сынып", "30 тапсырма", "75 мин"],
              ["9-сынып", "75 тапсырма", "150 мин"],
            ].map(([g, n, t]) => (
              <div key={g} className="rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 p-5 text-white shadow-lg">
                <div className="text-sm opacity-80">{g}</div>
                <div className="mt-2 text-2xl font-extrabold">{n}</div>
                <div className="text-sm opacity-90">{t} · 10 нұсқа</div>
              </div>
            ))}
            <div className="col-span-2 rounded-xl border border-dashed border-indigo-300 p-4 text-sm text-slate-600 dark:border-indigo-500/40 dark:text-slate-300">
              Оқу сауаттылығы · Математикалық сауаттылық · Жаратылыстану (физика, химия, биология, география)
            </div>
          </div>
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((f, i) => (
          <div key={f.title} className="card animate-fade-up p-5" style={{ animationDelay: `${i * 60}ms` }}>
            <div className="text-2xl">{f.icon}</div>
            <h3 className="mt-2 font-bold">{f.title}</h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{f.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
