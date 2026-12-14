import { NextResponse } from "next/server";
import { safeRoute } from "@/lib/http";
import { checkPassword, createTeacherSession, loginRateLimited, registerFailedLogin, resetLogin, sameOrigin } from "@/lib/auth";
import { MAIN_SCHOOL, listSchools, passwordVersion, verifyPassword } from "@/lib/schools";

/**
 * Кіру: логин бос немесе «admin» болса — бас әкімші (TEACHER_PASSWORD, негізгі мектеп),
 * әйтпесе «Мектептер» парағындағы мектептің логині мен құпиясөзі.
 */
export const maxDuration = 60;

export const POST = safeRoute(async (req: Request) => {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Рұқсат жоқ." }, { status: 403 });
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  if (loginRateLimited(ip)) return NextResponse.json({ error: "Тым көп сәтсіз әрекет. 10 минуттан кейін қайталаңыз." }, { status: 429 });
  let login = "";
  let password = "";
  try {
    const b = await req.json();
    login = String(b.login ?? "").trim();
    password = String(b.password ?? "");
  } catch {
    /* бос */
  }
  const fail = async (msg = "Логин немесе құпиясөз қате.") => {
    registerFailedLogin(ip);
    await new Promise((r) => setTimeout(r, 400));
    return NextResponse.json({ error: msg }, { status: 401 });
  };

  if (!login || login.toLowerCase() === "admin") {
    if (!process.env.TEACHER_PASSWORD) return NextResponse.json({ error: "Серверде TEACHER_PASSWORD орнатылмаған." }, { status: 500 });
    if (!checkPassword(password)) return fail();
    resetLogin(ip);
    await createTeacherSession({ school: MAIN_SCHOOL, admin: true });
    return NextResponse.json({ ok: true });
  }

  let schools;
  try {
    schools = await listSchools(true);
  } catch (e) {
    return NextResponse.json({ error: `Мектептер тізімін оқу мүмкін болмады: ${(e as Error).message}` }, { status: 502 });
  }
  const s = schools.find((x) => x.login.toLowerCase() === login.toLowerCase());
  if (!s || !s.hash || !verifyPassword(password, s.hash)) return fail();
  if (!s.active) return fail("Бұл мектептің кіруі уақытша өшірілген. Әкімшіге хабарласыңыз.");
  resetLogin(ip);
  await createTeacherSession({ school: s.id, admin: false, pv: passwordVersion(s.hash) });
  return NextResponse.json({ ok: true });
});
