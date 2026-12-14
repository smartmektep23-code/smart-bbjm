import "server-only";
import { NextResponse } from "next/server";
import { getTeacherSession, sameOrigin, type TeacherSession } from "./auth";

/**
 * Middleware-ден бөлек, әр API ішінде де мұғалім сессиясын тексереміз (қорғаныстың екінші қабаты).
 * Сәтті болса — сессия (мектеп ID), әйтпесе дайын қате жауабы.
 */
export async function guard(req: Request, mutate = false, adminOnly = false): Promise<NextResponse | TeacherSession> {
  const s = await getTeacherSession();
  if (!s) return NextResponse.json({ error: "Рұқсат жоқ. Қайта кіріңіз." }, { status: 401 });
  if (mutate && !sameOrigin(req)) return NextResponse.json({ error: "Рұқсат жоқ." }, { status: 403 });
  if (adminOnly && !s.admin) return NextResponse.json({ error: "Бұл бөлім тек бас әкімшіге арналған." }, { status: 403 });
  return s;
}
