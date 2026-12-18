import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { JWT } from "google-auth-library";

/**
 * Кесте (tab) деңгейіндегі қарапайым сақтау интерфейсі.
 * Google Sheets API, Google Apps Script және жергілікті файл — үшеуі де осыны іске асырады.
 */
export interface TabBackend {
  kind: "sheets" | "apps-script" | "redis" | "local";
  read(tab: string): Promise<string[][]>;
  /** dedup берілсе, сол бағанда key бар болса жазбайды */
  append(tab: string, headers: string[], row: string[], dedup?: { col: number; key: string }): Promise<"ok" | "duplicate">;
  overwrite(tab: string, rows: string[][]): Promise<void>;
  /** Кілт–мән қоймасы (оқушының аралық жауаптары): кілт бойынша бір жазба, null — жоқ */
  kvGet(key: string): Promise<string | null>;
  /** value = null — жазбаны өшіру */
  kvPut(key: string, value: string | null): Promise<void>;
}

/** Аралық жауаптар сақталатын парақ (Google кестесінде) */
export const KV_TAB = "Аралық жауаптар";
/** Apps Script коды ескі (kvGet/kvPut әрекеттері жоқ) — Code.gs жаңарту керек */
export class KvUnsupportedError extends Error {}

// ---------- процесс ішіндегі құлып (бір сервер данасы ішінде қатар жазуды реттейді) ----------
const locks = new Map<string, Promise<unknown>>();
async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((r) => (release = r));
  locks.set(key, prev.then(() => next));
  await prev.catch(() => undefined);
  try {
    return await fn();
  } finally {
    release();
  }
}

const toStr = (v: unknown) => (v === null || v === undefined ? "" : String(v));

// ---------- уақытша қателерде қайталау ----------
/** Бір сұрауға берілетін ең көп уақыт (Apps Script кейде 5–15 с «суық» іске қосылады) */
const CALL_TIMEOUT_MS = 20_000;
/** Барлық қайталауларға ортақ уақыт шегі (Vercel функциясы 60 с-та тоқтатылады) */
const TOTAL_BUDGET_MS = 45_000;
const ATTEMPTS = 3;

/** Қайталауға болатын (уақытша) қате */
export class TransientError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * fn-ді уақытша қатеде 3 ретке дейін қайталайды (0,6 с, 1,8 с кідіріспен).
 * Тек TransientError, желі қатесі және уақыт шегі қайталанады; «unauthorized» сияқты тұрақты қате бірден қайтарылады.
 */
async function withRetry<T>(label: string, fn: (attempt: number, signal: AbortSignal) => Promise<T>, attempts = ATTEMPTS): Promise<T> {
  const started = Date.now();
  let last: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const left = TOTAL_BUDGET_MS - (Date.now() - started);
    if (attempt > 0 && left < 3_000) break;
    try {
      return await fn(attempt, AbortSignal.timeout(Math.min(CALL_TIMEOUT_MS, Math.max(3_000, left))));
    } catch (e) {
      last = e;
      const err = e as Error;
      const transient =
        e instanceof TransientError ||
        err?.name === "TimeoutError" ||
        err?.name === "AbortError" ||
        (err instanceof TypeError && /fetch|network|socket|ECONN|terminated/i.test(err.message + String((err as { cause?: unknown }).cause ?? "")));
      if (!transient) throw e;
      console.warn(`[SMART ББЖМ] ${label}: уақытша қате (${attempt + 1}/${attempts}): ${err?.message}`);
      if (attempt < attempts - 1) await sleep(600 * 3 ** attempt);
    }
  }
  const err = last as Error;
  if (err?.name === "TimeoutError" || err?.name === "AbortError")
    throw new Error(`${label}: Google кестесі уақытында жауап бермеді. Сәлден соң қайталаңыз.`);
  throw last;
}

/** Apps Script/Google уақытша қателерінің мәтіні */
const TRANSIENT_TEXT = /timed? ?out|timeout|too many|rate|quota|unavailable|try again|internal error|server error|lock|backend error|service error|exceeded/i;
const TRANSIENT_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

// ====================== Google Sheets API ======================
class SheetsApiBackend implements TabBackend {
  kind = "sheets" as const;
  private client: JWT;
  private knownTabs = new Set<string>();
  constructor(private sheetId: string, email: string, key: string) {
    this.client = new JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  }
  private base() {
    return `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(this.sheetId)}`;
  }
  /** retry=false: жолды қосу (append) қайталанбайды, әйтпесе жауабы жоғалған сұрау екі жол жазып қоюы мүмкін */
  private async call(url: string, init?: RequestInit, retry = true) {
    return withRetry("Google Sheets API", async (_attempt, signal) => {
      const { token } = await this.client.getAccessToken();
      const res = await fetch(url, {
        ...init,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers || {}) },
        cache: "no-store",
        signal,
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        const msg = `Google Sheets API қатесі ${res.status}: ${body.slice(0, 300)}`;
        throw TRANSIENT_STATUS.has(res.status) ? new TransientError(msg) : new Error(msg);
      }
      return res.json();
    }, retry ? ATTEMPTS : 1);
  }
  private range(tab: string, a1 = "A:Z") {
    return encodeURIComponent(`'${tab.replace(/'/g, "''")}'!${a1}`);
  }
  private async ensureTab(tab: string) {
    if (this.knownTabs.has(tab)) return;
    const meta = await this.call(`${this.base()}?fields=sheets.properties.title`);
    const titles: string[] = (meta.sheets || []).map((s: { properties: { title: string } }) => s.properties.title);
    titles.forEach((t) => this.knownTabs.add(t));
    if (!titles.includes(tab)) {
      await this.call(`${this.base()}:batchUpdate`, {
        method: "POST",
        body: JSON.stringify({ requests: [{ addSheet: { properties: { title: tab } } }] }),
      });
      this.knownTabs.add(tab);
    }
  }
  async read(tab: string) {
    await this.ensureTab(tab);
    const data = await this.call(`${this.base()}/values/${this.range(tab)}?valueRenderOption=UNFORMATTED_VALUE`);
    return ((data.values as unknown[][]) || []).map((r) => r.map(toStr));
  }
  async append(tab: string, headers: string[], row: string[], dedup?: { col: number; key: string }) {
    return withLock(`sheets:${tab}`, async () => {
      const rows = await this.read(tab);
      if (rows.length === 0) {
        await this.call(`${this.base()}/values/${this.range(tab, "A1")}?valueInputOption=RAW`, {
          method: "PUT",
          body: JSON.stringify({ values: [headers] }),
        });
      } else if (dedup && rows.slice(1).some((r) => r[dedup.col] === dedup.key)) {
        return "duplicate" as const;
      }
      await this.call(
        `${this.base()}/values/${this.range(tab, "A1")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
        { method: "POST", body: JSON.stringify({ values: [row] }) },
        false,
      );
      return "ok" as const;
    });
  }
  private async kvRows() {
    await this.ensureTab(KV_TAB);
    const data = await this.call(`${this.base()}/values/${this.range(KV_TAB, "A:A")}`);
    return ((data.values as unknown[][]) || []).map((r) => toStr(r[0]));
  }
  async kvGet(key: string) {
    const keys = await this.kvRows();
    const i = keys.indexOf(key);
    if (i < 0) return null;
    const data = await this.call(`${this.base()}/values/${this.range(KV_TAB, `C${i + 1}`)}`);
    const v = toStr((data.values as unknown[][])?.[0]?.[0]);
    return v || null;
  }
  async kvPut(key: string, value: string | null) {
    return withLock(`sheets:${KV_TAB}`, async () => {
      const keys = await this.kvRows();
      const i = keys.indexOf(key);
      const row = [key, new Date().toISOString(), value ?? ""];
      if (i >= 0) {
        await this.call(`${this.base()}/values/${this.range(KV_TAB, `A${i + 1}:C${i + 1}`)}?valueInputOption=RAW`, {
          method: "PUT",
          body: JSON.stringify({ values: [row] }),
        });
      } else if (value !== null) {
        await this.call(
          `${this.base()}/values/${this.range(KV_TAB, "A1")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
          { method: "POST", body: JSON.stringify({ values: [row] }) },
          false,
        );
      }
    });
  }
  async overwrite(tab: string, rows: string[][]) {
    return withLock(`sheets:${tab}`, async () => {
      await this.ensureTab(tab);
      await this.call(`${this.base()}/values/${this.range(tab)}:clear`, { method: "POST", body: "{}" });
      if (rows.length) {
        await this.call(`${this.base()}/values/${this.range(tab, "A1")}?valueInputOption=RAW`, {
          method: "PUT",
          body: JSON.stringify({ values: rows }),
        });
      }
    });
  }
}

// ====================== Google Apps Script веб-қолданбасы ======================
class AppsScriptBackend implements TabBackend {
  kind = "apps-script" as const;
  constructor(private url: string, private secret: string) {}
  /**
   * Барлық әрекет қайталауға қауіпсіз: read — тек оқу, overwrite — бірдей нәтиже береді,
   * append — Әрекет ID бойынша қайталанбайды (Code.gs dedup), сондықтан қайта жіберу екі жол жазбайды.
   */
  private async call(payload: Record<string, unknown>) {
    return withRetry("Apps Script", async (attempt, signal) => {
      const res = await fetch(this.url, {
        method: "POST",
        // text/plain: Apps Script CORS алдын ала сұрауын қажет етпейді
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ ...payload, secret: this.secret }),
        redirect: "follow",
        cache: "no-store",
        signal,
      });
      const text = await res.text();
      let data: { ok?: boolean; error?: string; [k: string]: unknown };
      try {
        data = JSON.parse(text);
      } catch {
        // Google кейде уақытша HTML қате бетін қайтарады (503, «Service unavailable», т.б.)
        const msg = `Apps Script жауабы JSON емес (${res.status}). Веб-қолданба «Anyone» үшін ашық па? ${text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 150)}`;
        throw TRANSIENT_STATUS.has(res.status) || TRANSIENT_TEXT.test(text.slice(0, 2000)) ? new TransientError(msg) : new Error(msg);
      }
      if (!data.ok) {
        const msg = `Apps Script қатесі: ${data.error || "белгісіз"}`;
        throw !/unauthorized/i.test(msg) && TRANSIENT_TEXT.test(msg) ? new TransientError(msg) : new Error(msg);
      }
      // Алдыңғы әрекет жазылып үлгеріп, жауабы жетпей қалса — қайталағанда «duplicate» келеді: бұл да сәтті жазба
      if (attempt > 0 && data.duplicate) data.duplicate = false;
      return data;
    });
  }
  async read(tab: string) {
    const d = await this.call({ action: "read", tab });
    return ((d.rows as unknown[][]) || []).map((r) => r.map(toStr));
  }
  async append(tab: string, headers: string[], row: string[], dedup?: { col: number; key: string }) {
    const d = await this.call({ action: "append", tab, headers, row, dedupCol: dedup?.col ?? -1, key: dedup?.key ?? "" });
    return d.duplicate ? ("duplicate" as const) : ("ok" as const);
  }
  async overwrite(tab: string, rows: string[][]) {
    await this.call({ action: "overwrite", tab, rows });
  }
  /** Ескі Code.gs-те kv әрекеттері жоқ: «unknown action» келсе, біраз уақыт қайта сұрамаймыз */
  private kvOffUntil = 0;
  private async kvCall(payload: Record<string, unknown>) {
    if (Date.now() < this.kvOffUntil) throw new KvUnsupportedError("Code.gs ескі: аралық сақтау қолжетімсіз");
    try {
      return await this.call({ ...payload, tab: KV_TAB });
    } catch (e) {
      if (/unknown action/i.test((e as Error).message)) {
        this.kvOffUntil = Date.now() + 5 * 60_000;
        throw new KvUnsupportedError("Code.gs ескі нұсқа: «Аралық жауаптар» үшін Code.gs-ті жаңартып, қайта жариялаңыз");
      }
      throw e;
    }
  }
  async kvGet(key: string) {
    const d = await this.kvCall({ action: "kvGet", key });
    return typeof d.value === "string" && d.value ? d.value : null;
  }
  async kvPut(key: string, value: string | null) {
    await this.kvCall({ action: "kvPut", key, value: value ?? "" });
  }
}

// ====================== Redis (Vercel Storage → Upstash, REST API) ======================
/**
 * Әр парақ — Redis тізімі (list): бір элемент = бір жол (JSON массив). Бірінші элемент — тақырып жолы.
 * Жаңа жол RPUSH арқылы атомды түрде қосылады, сондықтан бірнеше сервер данасы қатар жазса да жоғалмайды.
 * Қайталанбау (dedup) «<кілт>:dedup» жиынында SADD арқылы тексеріледі.
 */
class RedisBackend implements TabBackend {
  kind = "redis" as const;
  constructor(private url: string, private token: string) {}
  private key(tab: string) {
    return `sbjm:tab:${tab}`;
  }
  private async pipeline(cmds: (string | number)[][]): Promise<unknown[]> {
    const res = await fetch(`${this.url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(cmds),
      cache: "no-store",
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Redis қатесі ${res.status}: ${text.slice(0, 200)}`);
    const data = JSON.parse(text) as { result?: unknown; error?: string }[];
    const err = data.find((d) => d.error);
    if (err) throw new Error(`Redis қатесі: ${err.error}`);
    return data.map((d) => d.result);
  }
  async read(tab: string) {
    const [rows] = await this.pipeline([["LRANGE", this.key(tab), 0, -1]]);
    return ((rows as string[]) || []).map((r) => {
      try {
        return (JSON.parse(r) as unknown[]).map(toStr);
      } catch {
        return [];
      }
    });
  }
  async append(tab: string, headers: string[], row: string[], dedup?: { col: number; key: string }) {
    const k = this.key(tab);
    if (dedup && dedup.key) {
      const [added] = await this.pipeline([["SADD", `${k}:dedup`, dedup.key]]);
      if (Number(added) === 0) return "duplicate" as const;
    }
    // Тақырып жолын бір рет қана қосамыз (SET NX — атомды)
    const [first] = await this.pipeline([["SET", `${k}:init`, "1", "NX"]]);
    const cmds: (string | number)[][] = [];
    if (first === "OK") {
      const [len] = await this.pipeline([["LLEN", k]]);
      if (Number(len) === 0) cmds.push(["LPUSH", k, JSON.stringify(headers)]);
    }
    cmds.push(["RPUSH", k, JSON.stringify(row)]);
    await this.pipeline(cmds);
    return "ok" as const;
  }
  async overwrite(tab: string, rows: string[][]) {
    const k = this.key(tab);
    const cmds: (string | number)[][] = [["DEL", k]];
    if (rows.length) cmds.push(["RPUSH", k, ...rows.map((r) => JSON.stringify(r))]);
    cmds.push(["SET", `${k}:init`, "1"]);
    await this.pipeline(cmds);
  }
  async kvGet(key: string) {
    const [v] = await this.pipeline([["GET", `sbjm:kv:${key}`]]);
    return typeof v === "string" && v ? v : null;
  }
  async kvPut(key: string, value: string | null) {
    // Аралық жауаптар 2 тәулік сақталады
    await this.pipeline([value === null ? ["DEL", `sbjm:kv:${key}`] : ["SET", `sbjm:kv:${key}`, value, "EX", 2 * 86400]]);
  }
}

// ====================== Жергілікті JSON файлдар (тек әзірлеу) ======================
class LocalBackend implements TabBackend {
  kind = "local" as const;
  // Vercel-де жобаның қалтасы тек оқуға арналған, сондықтан уақытша /tmp қолданылады (деректер ұзақ сақталмайды).
  private dir = process.env.VERCEL ? "/tmp/smart-bbjm-data" : path.join(process.cwd(), "data");
  private file(tab: string) {
    const safe = Buffer.from(tab).toString("hex");
    return path.join(this.dir, `tab-${safe}.json`);
  }
  async read(tab: string) {
    try {
      return JSON.parse(await fs.readFile(this.file(tab), "utf8")) as string[][];
    } catch {
      return [];
    }
  }
  private async write(tab: string, rows: string[][]) {
    await fs.mkdir(this.dir, { recursive: true });
    await fs.writeFile(this.file(tab), JSON.stringify(rows), "utf8");
  }
  async append(tab: string, headers: string[], row: string[], dedup?: { col: number; key: string }) {
    return withLock(`local:${tab}`, async () => {
      const rows = await this.read(tab);
      if (rows.length === 0) rows.push(headers);
      else if (dedup && rows.slice(1).some((r) => r[dedup.col] === dedup.key)) return "duplicate" as const;
      rows.push(row);
      await this.write(tab, rows);
      return "ok" as const;
    });
  }
  async overwrite(tab: string, rows: string[][]) {
    return withLock(`local:${tab}`, () => this.write(tab, rows));
  }
  private kvFile(key: string) {
    return path.join(this.dir, `kv-${Buffer.from(key).toString("hex")}.json`);
  }
  async kvGet(key: string) {
    try {
      return (await fs.readFile(this.kvFile(key), "utf8")) || null;
    } catch {
      return null;
    }
  }
  async kvPut(key: string, value: string | null) {
    await fs.mkdir(this.dir, { recursive: true });
    if (value === null) await fs.rm(this.kvFile(key), { force: true });
    else await fs.writeFile(this.kvFile(key), value, "utf8");
  }
}

let cached: TabBackend | null = null;
export function getBackend(): TabBackend {
  if (cached) return cached;
  const { GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY, APPS_SCRIPT_URL, APPS_SCRIPT_SECRET } = process.env;
  // Vercel → Storage → Upstash Redis қосылғанда осы айнымалылар автоматты түрде жазылады
  const redisUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (GOOGLE_SHEET_ID && GOOGLE_SERVICE_ACCOUNT_EMAIL && GOOGLE_PRIVATE_KEY) {
    cached = new SheetsApiBackend(GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n"));
  } else if (redisUrl && redisToken) {
    cached = new RedisBackend(redisUrl.trim(), redisToken.trim());
  } else if (APPS_SCRIPT_URL && APPS_SCRIPT_SECRET) {
    cached = new AppsScriptBackend(APPS_SCRIPT_URL.trim(), APPS_SCRIPT_SECRET.trim());
  } else {
    if (process.env.VERCEL) {
      console.warn("[SMART ББЖМ] Google байланысы бапталмаған: Vercel-де жергілікті файлға жазу сақталмайды.");
    }
    cached = new LocalBackend();
  }
  return cached;
}
