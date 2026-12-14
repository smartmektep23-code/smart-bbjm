import { NextResponse } from "next/server";
import { safeRoute } from "@/lib/http";
import ExcelJS from "exceljs";
import { guard } from "@/lib/teacherApi";
import { listResults, RESULT_HEADERS } from "@/lib/store";
import { groupAvg, sectionAverages, topicStats } from "@/lib/analytics";

export const dynamic = "force-dynamic";
// Google кестесіне баяу сұрауларды қайталауға уақыт жетуі үшін
export const maxDuration = 60;
export const runtime = "nodejs";

export const GET = safeRoute(async (req: Request) => {
  const g = await guard(req);
  if (g instanceof NextResponse) return g;
  const school = g.school;
  const url = new URL(req.url);
  const cls = url.searchParams.get("class") || "";
  const variant = url.searchParams.get("variant") || "";
  let rows = await listResults(school);
  if (cls) rows = rows.filter((r) => r.className === cls);
  if (variant) rows = rows.filter((r) => String(r.variant) === variant);

  const wb = new ExcelJS.Workbook();
  wb.creator = "SMART ББЖМ";
  const head = (ws: ExcelJS.Worksheet) => {
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };

  const ws = wb.addWorksheet("Нәтижелер");
  ws.addRow(RESULT_HEADERS);
  for (const r of rows)
    ws.addRow([r.date, r.studentId, r.name, r.className, r.variant, r.testTitle, r.mode, r.scope, r.total, r.correct, r.wrong, r.score, r.maxScore, r.percent, r.time, r.sectionsText, r.topicsText, r.wrongIds.join(","), r.attemptId]);
  ws.columns.forEach((c, i) => (c.width = [17, 12, 26, 8, 8, 40, 14, 22, 10, 10, 10, 10, 10, 10, 10, 60, 60, 40, 38][i] || 12));
  head(ws);

  const ws2 = wb.addWorksheet("Сыныптар");
  ws2.addRow(["Сынып", "Әрекет саны", "Орташа пайыз"]);
  for (const x of groupAvg(rows, (r) => r.className)) ws2.addRow([x.name, x.count, x.percent]);
  ws2.columns.forEach((c) => (c.width = 18));
  head(ws2);

  const ws3 = wb.addWorksheet("Пәндер");
  ws3.addRow(["Пән/бөлім", "Дұрыс", "Барлығы", "Пайыз"]);
  for (const x of sectionAverages(rows)) ws3.addRow([x.name, x.correct, x.total, x.percent]);
  ws3.columns.forEach((c, i) => (c.width = i === 0 ? 36 : 12));
  head(ws3);

  const ws4 = wb.addWorksheet("Қиын тақырыптар");
  ws4.addRow(["Пән", "Тақырып", "Дұрыс", "Барлығы", "Пайыз"]);
  for (const x of topicStats(rows)) ws4.addRow([x.section, x.topic, x.c, x.t, x.percent]);
  ws4.columns.forEach((c, i) => (c.width = i < 2 ? 32 : 12));
  head(ws4);

  const ws5 = wb.addWorksheet("Рейтинг");
  ws5.addRow(["Орын", "Оқушы ID", "Аты-жөні", "Сынып", "Әрекет саны", "Орташа пайыз", "Ең жоғары"]);
  const by = new Map<string, { name: string; cls: string; xs: number[] }>();
  for (const r of rows) {
    const x = by.get(r.studentId) || { name: r.name, cls: r.className, xs: [] };
    x.xs.push(r.percent);
    by.set(r.studentId, x);
  }
  [...by.entries()]
    .map(([id, x]) => ({ id, ...x, avg: Math.round((x.xs.reduce((a, b) => a + b, 0) / x.xs.length) * 10) / 10, max: Math.max(...x.xs) }))
    .sort((a, b) => b.avg - a.avg)
    .forEach((x, i) => ws5.addRow([i + 1, x.id, x.name, x.cls, x.xs.length, x.avg, x.max]));
  ws5.columns.forEach((c, i) => (c.width = i === 2 ? 28 : 13));
  head(ws5);

  const buf = await wb.xlsx.writeBuffer();
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="SMART_BBJM_${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}, { detail: true });
