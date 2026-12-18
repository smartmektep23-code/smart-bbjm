import TeacherNav from "@/components/teacher/TeacherNav";

export const metadata = { title: "Мұғалім панелі — SMART ББЖМ", robots: { index: false } };

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-8 print:block">
      <aside className="no-print min-w-0"><TeacherNav /></aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
