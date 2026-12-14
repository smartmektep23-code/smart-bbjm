import { NextResponse } from "next/server";
import { safeRoute } from "@/lib/http";
import { signBlockLock, signBlockOpen, signBlockSave, verifyAttempt, verifyBlockLock } from "@/lib/attempt";
import { getBank } from "@/lib/bank";
import { MAIN_SCHOOL } from "@/lib/schools";
import { blockExpired, blockOpenedAt, blockQuestionIds, cleanAnswers, nextOpenAt, openHash, pickAnswers, savedAnswers, tokenHash } from "@/lib/blocks";

export const dynamic = "force-dynamic";
// Google кестесіне баяу сұрауларды қайталауға уақыт жетуі үшін
export const maxDuration = 60;

/**
 * Блок бойынша тест:
 *  action "close": блоктың жауаптарын бекітеді → қолтаңбалы lock белгісі (кейін өзгертуге болмайды);
 *  action "save":  блок уақыты ішінде жауаптардың қолтаңбалы көшірмесін береді (оқушы шығып кетсе, жауаптары жоғалмайды);
 *  action "open":  алдыңғы блоктың lock белгісі бойынша келесі блокты ашады → open белгісі және басталу уақыты.
 */
export const POST = safeRoute(async (req: Request) => {
  let body: { token?: string; action?: string; index?: number; open?: string; lock?: string; answers?: unknown; save?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Сұрау пішімі қате. / Неверный формат запроса." }, { status: 400 });
  }
  const att = body.token ? await verifyAttempt(body.token) : null;
  if (!att || !att.bl?.length) return NextResponse.json({ error: "Тест сессиясы жарамсыз. / Сессия теста недействительна." }, { status: 401 });
  const ru = att.l === "ru";
  const T = (kk: string, ru2: string) => (ru ? ru2 : kk);
  const index = Number(body.index);
  if (!Number.isInteger(index) || index < 0 || index >= att.bl.length) return NextResponse.json({ error: T("Блок нөмірі қате.", "Неверный номер блока.") }, { status: 400 });
  const now = Date.now();

  if (body.action === "open") {
    if (index === 0) return NextResponse.json({ open: "", openedAt: att.st });
    const prev = await verifyBlockLock(body.lock);
    if (!prev || prev.aid !== att.aid || prev.i !== index - 1)
      return NextResponse.json({ error: T("Алдыңғы блок аяқталмаған.", "Предыдущий блок не завершён.") }, { status: 409 });
    if (now > att.dl + 60_000) return NextResponse.json({ error: T("Тест уақыты аяқталды.", "Время теста истекло.") }, { status: 409 });
    const openedAt = nextOpenAt(prev, now);
    const open = await signBlockOpen({ aid: att.aid, i: index, at: openedAt, p: tokenHash(body.lock as string) }, att);
    return NextResponse.json({ open, openedAt });
  }

  if (body.action === "save") {
    const opened = await blockOpenedAt(att, index, body.open);
    if (opened === null) return NextResponse.json({ error: T("Блок ашылмаған.", "Блок не открыт.") }, { status: 409 });
    if (blockExpired(opened.at, att.bl[index].t, now) || now > att.dl + 60_000)
      return NextResponse.json({ error: T("Блок уақыты аяқталды.", "Время блока истекло."), expired: true }, { status: 409 });
    const save = await signBlockSave({ aid: att.aid, i: index, o: openHash(index, body.open), a: cleanAnswers(body.answers, att.q), at: now }, att);
    return NextResponse.json({ save, savedAt: now });
  }

  if (body.action === "close") {
    const opened = await blockOpenedAt(att, index, body.open);
    if (opened === null) return NextResponse.json({ error: T("Блок ашылмаған.", "Блок не открыт.") }, { status: 409 });
    const seconds = att.bl[index].t;
    const bank = new Map((await getBank(att.s || MAIN_SCHOOL)).map((q) => [q.id, q]));
    const ids = blockQuestionIds(att, index, bank);
    // Уақыт әбден өтіп кеткен соң (оқушы беттен шығып кетіп, кеш оралса) браузердегі жауаптар қабылданбайды:
    // тек блок уақыты ішінде серверде қол қойылған соңғы көшірмедегі жауаптар есептеледі
    const openedAt = opened.at;
    const late = blockExpired(openedAt, seconds, now) || now > att.dl + 60_000;
    const answers = late ? await savedAnswers(att, index, body.open, body.save, ids, bank) : pickAnswers(body.answers, ids, bank);
    // Кеш жабылса, блок өз уақыты біткен сәтте жабылған деп саналады: үзіліс те сол сәттен бастап есептеледі
    const closedAt = late ? Math.min(now, openedAt + seconds * 1000) : now;
    const used = Math.max(0, Math.min(seconds, Math.round((closedAt - openedAt) / 1000)));
    const lock = await signBlockLock({ aid: att.aid, i: index, a: answers, u: used, at: closedAt, ...(opened.p ? { p: opened.p } : {}) }, att);
    return NextResponse.json({ lock, late, closedAt, saved: Object.keys(answers).length });
  }

  return NextResponse.json({ error: T("Әрекет түрі қате.", "Неверное действие.") }, { status: 400 });
});
