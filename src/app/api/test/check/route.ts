import { NextResponse } from "next/server";
import { verifyAttempt } from "@/lib/attempt";
import { getBank } from "@/lib/bank";

export const dynamic = "force-dynamic";

/** Тек «Дайындық» режимінде: оқушы жауап бергеннен кейін бір сұрақтың дұрыс жауабын қайтарады */
export async function POST(req: Request) {
  let body: { token?: string; id?: string; answer?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Сұрау пішімі қате." }, { status: 400 });
  }
  const att = body.token ? await verifyAttempt(body.token) : null;
  if (!att) return NextResponse.json({ error: "Тест сессиясы жарамсыз." }, { status: 401 });
  if (att.m !== "practice") return NextResponse.json({ error: "Жауапты тексеру тек дайындық режимінде қолжетімді." }, { status: 403 });
  if (!body.id || !att.q.includes(body.id)) return NextResponse.json({ error: "Сұрақ бұл тестке жатпайды." }, { status: 400 });
  if (typeof body.answer !== "number") return NextResponse.json({ error: "Алдымен жауапты таңдаңыз." }, { status: 400 });
  const q = (await getBank()).find((x) => x.id === body.id);
  if (!q) return NextResponse.json({ error: "Сұрақ табылмады." }, { status: 404 });
  return NextResponse.json({ correct: body.answer === q.correctAnswer, correctAnswer: q.correctAnswer, explanation: q.explanation });
}
