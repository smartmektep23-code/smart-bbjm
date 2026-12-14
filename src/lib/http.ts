import "server-only";
import { NextResponse } from "next/server";

/**
 * API өңдегішін орайды: күтпеген қате (мысалы, Google кестесі уақытша жауап бермесе) HTML 500 бетінің орнына
 * түсінікті JSON қайтарады. 503 мәртебесі — браузер сұрауды өзі қайталай алады (src/lib/fetchJson.ts).
 * detail=true — мұғалім панелі: себебін (мысалы, «Apps Script қатесі: unauthorized») көрсетеміз.
 */
export function safeRoute<A extends unknown[]>(fn: (...args: A) => Promise<Response>, opts: { detail?: boolean } = {}) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      const msg = (e as Error)?.message || String(e);
      console.error("[SMART ББЖМ] API қатесі:", msg);
      const base = "Сервер уақытша жауап бермеді, бірнеше секундтан кейін қайталаңыз. / Сервер временно не ответил, повторите через несколько секунд.";
      return NextResponse.json({ error: opts.detail ? `${base} (${msg.slice(0, 300)})` : base, retry: true }, { status: 503 });
    }
  };
}
