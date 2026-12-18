import { NextResponse } from "next/server";
import { safeRoute } from "@/lib/http";
import { verifyAttempt } from "@/lib/attempt";
import { putProgress } from "@/lib/progress";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Оқушының аралық жауаптарын серверге сақтау (тест барысында жарты минут сайын және бет жасырылғанда).
 * Компьютер өшіп қалса, оқушы кез келген компьютерден сол деректермен кіріп, тестті жалғастырады.
 */
export const POST = safeRoute(async (req: Request) => {
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ error: "Сұрау пішімі қате." }, { status: 400 });
  }
  const token = typeof body.token === "string" ? body.token : "";
  const att = token ? await verifyAttempt(token) : null;
  if (!att) return NextResponse.json({ error: "Тест сессиясы жарамсыз.", stored: "invalid" }, { status: 401 });
  const stored = await putProgress(att, token, body);
  return NextResponse.json({ stored }, { status: stored === "error" ? 503 : 200 });
});
