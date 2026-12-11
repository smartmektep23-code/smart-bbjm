import { NextResponse } from "next/server";
import { checkPassword, createTeacherSession, loginRateLimited, registerFailedLogin, resetLogin, sameOrigin } from "@/lib/auth";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Рұқсат жоқ." }, { status: 403 });
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  if (loginRateLimited(ip)) return NextResponse.json({ error: "Тым көп сәтсіз әрекет. 10 минуттан кейін қайталаңыз." }, { status: 429 });
  if (!process.env.TEACHER_PASSWORD) {
    return NextResponse.json({ error: "Серверде TEACHER_PASSWORD орнатылмаған." }, { status: 500 });
  }
  let password = "";
  try {
    password = String((await req.json()).password ?? "");
  } catch {
    /* бос */
  }
  if (!checkPassword(password)) {
    registerFailedLogin(ip);
    await new Promise((r) => setTimeout(r, 400));
    return NextResponse.json({ error: "Құпиясөз қате." }, { status: 401 });
  }
  resetLogin(ip);
  await createTeacherSession();
  return NextResponse.json({ ok: true });
}
