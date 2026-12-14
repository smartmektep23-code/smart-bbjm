/**
 * Браузерден API-ге сұрау: желі үзілсе немесе сервер уақытша қате берсе (502/503/504, HTML қате беті),
 * сұрау бірнеше рет өздігінен қайталанады. Жауап әрқашан JSON ретінде оқылады — «Unexpected token <» сияқты
 * түсініксіз қате оқушыға көрсетілмейді.
 * Тек қайталауға қауіпсіз сұрауларда қолданылады (тест нәтижесі Әрекет ID бойынша екі рет жазылмайды).
 */
export interface JsonResult<T> {
  ok: boolean;
  status: number;
  data: T & { error?: string };
}

const RETRY_STATUS = new Set([408, 429, 500, 502, 503, 504]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchJson<T = Record<string, unknown>>(
  url: string,
  init: RequestInit & { json?: unknown; retries?: number } = {},
): Promise<JsonResult<T>> {
  const { json, retries = 2, ...rest } = init;
  const req: RequestInit = json === undefined
    ? { cache: "no-store", ...rest }
    : { method: "POST", cache: "no-store", ...rest, headers: { "Content-Type": "application/json", ...(rest.headers || {}) }, body: JSON.stringify(json) };
  let lastErr: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(1500 * attempt);
    let res: Response;
    try {
      res = await fetch(url, req);
    } catch {
      lastErr = new Error("Интернет байланысы үзілді. / Нет соединения с интернетом.");
      continue;
    }
    const text = await res.text().catch(() => "");
    let data: (T & { error?: string }) | null = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
    if (data && !RETRY_STATUS.has(res.status)) return { ok: res.ok, status: res.status, data };
    lastErr = new Error(
      data?.error || `Сервер уақытша жауап бермеді (${res.status}). / Сервер временно не ответил (${res.status}).`,
    );
    if (!RETRY_STATUS.has(res.status) && data === null && res.ok) break;
  }
  throw lastErr ?? new Error("Қате / Ошибка");
}
