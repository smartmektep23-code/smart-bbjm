import { NextResponse } from "next/server";
import { safeRoute } from "@/lib/http";
import { verifyAttempt } from "@/lib/attempt";
import { getBank } from "@/lib/bank";
import { MAIN_SCHOOL } from "@/lib/schools";

export const dynamic = "force-dynamic";
// Google кестесіне баяу сұрауларды қайталауға уақыт жетуі үшін
export const maxDuration = 60;

/** Тек «Дайындық» режимінде: оқушы жауап бергеннен кейін бір сұрақтың дұрыс жауабын қайтарады */
export const POST = safeRoute(async (req: Request) => {
  let body: { token?: string; id?: string; answer?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Сұрау пішімі қате." }, { status: 400 });
  }
  const att = body.token ? await verifyAttempt(body.token) : null;
  if (!att) return NextResponse.json({ error: "Тест сессиясы жарамсыз." }, { status: 401 });
  const T = (kk: string, ru: string) => (att.l === "ru" ? ru : kk);
  if (att.m !== "practice") return NextResponse.json({ error: T("Жауапты тексеру тек дайындық режимінде қолжетімді.", "Проверка ответа доступна только в режиме подготовки.") }, { status: 403 });
  if (!body.id || !att.q.includes(body.id)) return NextResponse.json({ error: T("Сұрақ бұл тестке жатпайды.", "Вопрос не относится к этому тесту.") }, { status: 400 });
  if (typeof body.answer !== "number") return NextResponse.json({ error: T("Алдымен жауапты таңдаңыз.", "Сначала выберите ответ.") }, { status: 400 });
  const q = (await getBank(att.s || MAIN_SCHOOL)).find((x) => x.id === body.id);
  if (!q) return NextResponse.json({ error: T("Сұрақ табылмады.", "Вопрос не найден.") }, { status: 404 });
  return NextResponse.json({ correct: body.answer === q.correctAnswer, correctAnswer: q.correctAnswer, explanation: q.explanation });
});
