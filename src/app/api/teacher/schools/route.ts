import { NextResponse } from "next/server";
import { safeRoute } from "@/lib/http";
import { guard } from "@/lib/teacherApi";
import { formatDate } from "@/lib/attempt";
import { getBackend } from "@/lib/backend";
import { LOGIN_RE, MAIN_SCHOOL, SCHOOL_ID_RE, hashPassword, listSchools, saveSchools, toPublicSchool } from "@/lib/schools";

export const dynamic = "force-dynamic";
// Google кестесіне баяу сұрауларды қайталауға уақыт жетуі үшін
export const maxDuration = 60;

const err = (error: string, status = 400) => NextResponse.json({ error }, { status });
const PW_MIN = 8;
/** Vercel-де Google байланысысыз мектептер тізімі уақытша жадта ғана тұрады және сервер даналары арасында ортақ емес */
const NO_STORAGE =
  "Деректер қоймасы қосылмаған: мектептер тізімі мен нәтижелер сақталмайды (сервердің уақытша жадында тұрады да, жоғалады). Vercel → Storage → Create Database → Upstash (Redis) қосып, Redeploy жасаңыз.";
const noStorage = () => getBackend().kind === "local" && Boolean(process.env.VERCEL);

/** Мектептер тізімі (тек бас әкімші) */
export const GET = safeRoute(async (req: Request) => {
  const g = await guard(req, false, true);
  if (g instanceof NextResponse) return g;
  try {
    return NextResponse.json({ schools: (await listSchools(true)).map(toPublicSchool), warning: noStorage() ? NO_STORAGE : undefined });
  } catch (e) {
    return err(`Мектептер тізімін оқу мүмкін болмады: ${(e as Error).message}`, 502);
  }
}, { detail: true });

/** Жаңа мектеп: ID, атауы, логин, құпиясөз */
export const POST = safeRoute(async (req: Request) => {
  const g = await guard(req, true, true);
  if (g instanceof NextResponse) return g;
  if (noStorage()) return err(NO_STORAGE, 503);
  const b = await req.json().catch(() => ({}));
  const id = String(b.id ?? "").trim().toLowerCase();
  const name = String(b.name ?? "").trim().slice(0, 120);
  const login = String(b.login ?? "").trim();
  const password = String(b.password ?? "");
  if (!SCHOOL_ID_RE.test(id) || id === MAIN_SCHOOL)
    return err("Мектеп ID: 2–24 таңба, тек кіші латын әріптері, цифр және сызықша (мысалы, sch12 немесе aktobe-5).");
  if (name.length < 3) return err("Мектептің атауын жазыңыз.");
  if (!LOGIN_RE.test(login) || login.toLowerCase() === "admin") return err("Логин: 3–32 латын әрпі, цифр, нүкте, сызықша («admin» болмайды).");
  if (password.length < PW_MIN) return err(`Құпиясөз кемінде ${PW_MIN} таңба болуы керек.`);
  try {
    const list = await listSchools(true);
    if (list.some((s) => s.id === id)) return err("Бұл ID-мен мектеп бар.");
    if (list.some((s) => s.login.toLowerCase() === login.toLowerCase())) return err("Бұл логин бос емес.");
    list.push({ id, name, login, hash: hashPassword(password), active: true, created: formatDate() });
    await saveSchools(list);
    return NextResponse.json({ schools: list.map(toPublicSchool) });
  } catch (e) {
    return err(`Сақтау мүмкін болмады: ${(e as Error).message}`, 502);
  }
}, { detail: true });

/** Мектепті өзгерту: атауы, логин, жаңа құпиясөз, белсенді/өшірулі */
export const PATCH = safeRoute(async (req: Request) => {
  const g = await guard(req, true, true);
  if (g instanceof NextResponse) return g;
  const b = await req.json().catch(() => ({}));
  try {
    const list = await listSchools(true);
    const s = list.find((x) => x.id === String(b.id ?? ""));
    if (!s) return err("Мектеп табылмады.", 404);
    if (b.name !== undefined) {
      const name = String(b.name).trim().slice(0, 120);
      if (name.length < 3) return err("Мектептің атауын жазыңыз.");
      s.name = name;
    }
    if (b.login !== undefined) {
      const login = String(b.login).trim();
      if (!LOGIN_RE.test(login) || login.toLowerCase() === "admin") return err("Логин: 3–32 латын әрпі, цифр, нүкте, сызықша («admin» болмайды).");
      if (list.some((x) => x !== s && x.login.toLowerCase() === login.toLowerCase())) return err("Бұл логин бос емес.");
      s.login = login;
    }
    if (b.password !== undefined && b.password !== "") {
      if (String(b.password).length < PW_MIN) return err(`Құпиясөз кемінде ${PW_MIN} таңба болуы керек.`);
      s.hash = hashPassword(String(b.password));
    }
    if (b.active !== undefined) s.active = Boolean(b.active);
    await saveSchools(list);
    return NextResponse.json({ schools: list.map(toPublicSchool) });
  } catch (e) {
    return err(`Сақтау мүмкін болмады: ${(e as Error).message}`, 502);
  }
}, { detail: true });
