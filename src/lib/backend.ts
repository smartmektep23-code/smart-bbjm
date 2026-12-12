import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { JWT } from "google-auth-library";

/**
 * Кесте (tab) деңгейіндегі қарапайым сақтау интерфейсі.
 * Google Sheets API, Google Apps Script және жергілікті файл — үшеуі де осыны іске асырады.
 */
export interface TabBackend {
  kind: "sheets" | "apps-script" | "local";
  read(tab: string): Promise<string[][]>;
  /** dedup берілсе, сол бағанда key бар болса жазбайды */
  append(tab: string, headers: string[], row: string[], dedup?: { col: number; key: string }): Promise<"ok" | "duplicate">;
  overwrite(tab: string, rows: string[][]): Promise<void>;
}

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
  private async call(url: string, init?: RequestInit) {
    const { token } = await this.client.getAccessToken();
    const res = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers || {}) },
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Google Sheets API қатесі ${res.status}: ${body.slice(0, 300)}`);
    }
    return res.json();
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
      );
      return "ok" as const;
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
  private async call(payload: Record<string, unknown>) {
    const res = await fetch(this.url, {
      method: "POST",
      // text/plain: Apps Script CORS алдын ала сұрауын қажет етпейді
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ ...payload, secret: this.secret }),
      redirect: "follow",
      cache: "no-store",
    });
    const text = await res.text();
    let data: { ok?: boolean; error?: string; [k: string]: unknown };
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`Apps Script жауабы JSON емес (${res.status}). Веб-қолданба «Anyone» үшін ашық па? ${text.slice(0, 150)}`);
    }
    if (!data.ok) throw new Error(`Apps Script қатесі: ${data.error || "белгісіз"}`);
    return data;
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
}

let cached: TabBackend | null = null;
export function getBackend(): TabBackend {
  if (cached) return cached;
  const { GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY, APPS_SCRIPT_URL, APPS_SCRIPT_SECRET } = process.env;
  if (GOOGLE_SHEET_ID && GOOGLE_SERVICE_ACCOUNT_EMAIL && GOOGLE_PRIVATE_KEY) {
    cached = new SheetsApiBackend(GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n"));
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
