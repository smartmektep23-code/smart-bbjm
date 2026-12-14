import { NextResponse } from "next/server";
import { safeRoute } from "@/lib/http";
import { guard } from "@/lib/teacherApi";
import { createTeacherSession } from "@/lib/auth";
import { MAIN_SCHOOL, listSchools, mainSchoolName, resolveSchool, schoolName } from "@/lib/schools";

export const dynamic = "force-dynamic";
// Google кестесіне баяу сұрауларды қайталауға уақыт жетуі үшін
export const maxDuration = 60;

/** Ағымдағы мұғалім: қай мектеп, бас әкімші ме; әкімшіге — ауыса алатын мектептер тізімі */
export const GET = safeRoute(async (req: Request) => {
  const g = await guard(req);
  if (g instanceof NextResponse) return g;
  let schools: { id: string; name: string; active: boolean }[] | undefined;
  if (g.admin) {
    schools = [{ id: MAIN_SCHOOL, name: mainSchoolName(), active: true }];
    try {
      schools.push(...(await listSchools()).map((s) => ({ id: s.id, name: s.name, active: s.active })));
    } catch {
      /* кесте қолжетімсіз болса, тек негізгі мектеп */
    }
  }
  return NextResponse.json({ school: { id: g.school, name: await schoolName(g.school) }, admin: g.admin, schools });
}, { detail: true });

/** Бас әкімші басқа мектептің панелін ашады (сол мектептің нәтижелері, баптаулары, сұрақтары) */
export const POST = safeRoute(async (req: Request) => {
  const g = await guard(req, true, true);
  if (g instanceof NextResponse) return g;
  const body = await req.json().catch(() => ({}));
  const s = await resolveSchool(body.school);
  if (!s) return NextResponse.json({ error: "Мектеп табылмады немесе өшірілген." }, { status: 404 });
  await createTeacherSession({ school: s.id, admin: true });
  return NextResponse.json({ ok: true, school: s });
}, { detail: true });
