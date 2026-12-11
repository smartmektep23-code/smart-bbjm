import "server-only";
import { NextResponse } from "next/server";
import { isTeacher, sameOrigin } from "./auth";

/** Middleware-ден бөлек, әр API ішінде де мұғалім сессиясын тексереміз (қорғаныстың екінші қабаты) */
export async function guard(req: Request, mutate = false): Promise<NextResponse | null> {
  if (!(await isTeacher())) return NextResponse.json({ error: "Рұқсат жоқ. Қайта кіріңіз." }, { status: 401 });
  if (mutate && !sameOrigin(req)) return NextResponse.json({ error: "Рұқсат жоқ." }, { status: 403 });
  return null;
}
