import type { Metadata, Viewport } from "next";
import "./globals.css";
import ThemeProvider from "@/components/ThemeProvider";
import Header from "@/components/Header";
import LangProvider, { T } from "@/components/LangProvider";

export const metadata: Metadata = {
  title: "SMART ББЖМ — 4 және 9-сыныпқа дайындық",
  description: "Білім алушылардың білім жетістіктерінің мониторингіне (ББЖМ) дайындалуға арналған онлайн тест платформасы.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="kk" suppressHydrationWarning>
      <body className="min-h-screen">
        <ThemeProvider>
          <LangProvider>
          <Header />
          <main className="mx-auto max-w-7xl px-4 py-6 sm:py-10">{children}</main>
          <footer className="no-print mx-auto max-w-7xl px-4 pb-8 text-center text-xs text-slate-400">
            <T kk="SMART ББЖМ · Тапсырмалар авторлық, ББЖМ-нің 2025 жылғы жарияланған форматы мен 2021 жылғы спецификациядағы оқу мақсаттары негізінде құрастырылған." ru="SMART МОДО · Задания авторские, составлены по опубликованному формату МОДО 2025 и целям обучения из спецификации 2021 года." />
          </footer>
          </LangProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
