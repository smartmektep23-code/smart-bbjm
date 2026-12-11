"use client";
import Link from "next/link";
import { useLang } from "@/components/LangProvider";

export default function Home() {
  const { t } = useLang();
  const features = [
    { icon: "📝", title: t("10 толық нұсқа", "10 полных вариантов"), text: t("4-сынып: 30 тапсырма / 75 минут. 9-сынып: 75 тапсырма / 150 минут — спецификация құрылымымен.", "4 класс: 30 заданий / 75 минут. 9 класс: 75 заданий / 150 минут — по структуре спецификации.") },
    { icon: "🌐", title: t("Қазақша және орысша", "На казахском и русском"), text: t("Қазақ және орыс сыныптарына арналған тест. Тілді жоғарыдағы ҚАЗ / РУС батырмасымен ауыстырыңыз.", "Тесты для казахских и русских классов. Язык переключается кнопкой ҚАЗ / РУС вверху.") },
    { icon: "⏱️", title: t("3 режим", "3 режима"), text: t("Дайындық (жауапты бірден тексеру), бақылау және қорытынды сынақ.", "Подготовка (мгновенная проверка ответа), контроль и итоговый тест.") },
    { icon: "🔒", title: t("Серверлік бағалау", "Проверка на сервере"), text: t("Дұрыс жауаптар тест аяқталғанға дейін браузерге жіберілмейді.", "Правильные ответы не передаются в браузер до окончания теста.") },
    { icon: "📊", title: t("Терең талдау", "Подробный анализ"), text: t("Пәндер мен тақырыптар бойынша нәтиже, қателерге түсіндірме және ұсыныстар.", "Результаты по предметам и темам, объяснения ошибок и рекомендации.") },
    { icon: "👩‍🏫", title: t("Мұғалім панелі", "Панель учителя"), text: t("Сынып статистикасы, оқушының даму графигі, қиын тақырыптар, Excel/PDF.", "Статистика классов, график прогресса ученика, трудные темы, Excel/PDF.") },
  ];
  return (
    <div className="space-y-14">
      <section className="grid items-center gap-10 lg:grid-cols-2">
        <div className="animate-fade-up space-y-6">
          <span className="chip bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">{t("4 және 9-сынып · ББЖМ", "4 и 9 классы · МОДО")}</span>
          <h1 className="text-4xl font-black leading-tight tracking-tight sm:text-5xl">
            {t("ББЖМ-ға", "Платформа")} <span className="gradient-text">{t("ақылды дайындық", "умной подготовки")}</span> {t("платформасы", "к МОДО")}
          </h1>
          <p className="max-w-xl text-lg text-slate-600 dark:text-slate-300">
            {t(
              "Аты-жөніңді жаз, сыныбыңды және тест нұсқасын таңда — тест тапсырып, нәтижеңді әр пән мен тақырып бойынша бірден көр.",
              "Введи фамилию и имя, выбери класс и вариант — пройди тест и сразу увидь результат по каждому предмету и теме.",
            )}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/start" className="btn-primary px-6 py-3 text-base">{t("Тестті бастау", "Начать тест")} →</Link>
            <Link href="/teacher" className="btn-ghost px-6 py-3 text-base">{t("Мұғалім панелі", "Панель учителя")}</Link>
          </div>
        </div>
        <div className="animate-fade-up card relative overflow-hidden p-6 [animation-delay:120ms]">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-violet-500/20 blur-3xl" />
          <div className="grid grid-cols-2 gap-4">
            {[
              [t("4-сынып", "4 класс"), t("30 тапсырма", "30 заданий"), t("75 мин", "75 мин")],
              [t("9-сынып", "9 класс"), t("75 тапсырма", "75 заданий"), t("150 мин", "150 мин")],
            ].map(([g, n, tm]) => (
              <div key={g} className="rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 p-5 text-white shadow-lg">
                <div className="text-sm opacity-80">{g}</div>
                <div className="mt-2 text-2xl font-extrabold">{n}</div>
                <div className="text-sm opacity-90">{tm} · {t("10 нұсқа", "10 вариантов")}</div>
              </div>
            ))}
            <div className="col-span-2 rounded-xl border border-dashed border-indigo-300 p-4 text-sm text-slate-600 dark:border-indigo-500/40 dark:text-slate-300">
              {t(
                "Оқу сауаттылығы · Математикалық сауаттылық · Жаратылыстану (физика, химия, биология, география)",
                "Читательская грамотность · Математическая грамотность · Естествознание (физика, химия, биология, география)",
              )}
            </div>
          </div>
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((f, i) => (
          <div key={f.icon} className="card animate-fade-up p-5" style={{ animationDelay: `${i * 60}ms` }}>
            <div className="text-2xl">{f.icon}</div>
            <h3 className="mt-2 font-bold">{f.title}</h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{f.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
