import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { safeRoute } from "@/lib/http";
import { guard } from "@/lib/teacherApi";

export const dynamic = "force-dynamic";

/** Excel (.xlsx) файлының бірінші парағын мәтін кестесі ретінде қайтарады. Ештеңе сақталмайды. */
export const POST = safeRoute(async (req: Request) => {
  const g = await guard(req, true);
  if (g instanceof NextResponse) return g;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") return NextResponse.json({ error: "Файл таңдалмаған." }, { status: 400 });
  if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "Файл тым үлкен (5 МБ-тан аспауы керек)." }, { status: 400 });
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(Buffer.from(await file.arrayBuffer()) as unknown as ArrayBuffer);
  } catch {
    return NextResponse.json({ error: "Файлды оқу мүмкін болмады. Excel (.xlsx) пішімінде сақтаңыз." }, { status: 400 });
  }
  const ws = wb.worksheets[0];
  if (!ws) return NextResponse.json({ rows: [] });
  const rows: string[][] = [];
  ws.eachRow((row) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (c) => cells.push(String(c.text ?? "").trim()));
    if (cells.some(Boolean)) rows.push(cells);
  });
  return NextResponse.json({ rows: rows.slice(0, 5000) });
}, { detail: true });
