import type { ResultRow } from "./types";

export function parseSections(text: string) {
  const out: { name: string; correct: number; total: number; percent: number }[] = [];
  const re = /\s*([^;]+?): (\d+)\/(\d+) \((\d+(?:\.\d+)?)%\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ name: m[1].trim(), correct: +m[2], total: +m[3], percent: +m[4] });
  return out;
}

export function parseTopics(text: string) {
  const out: { section: string; topic: string; correct: number; total: number }[] = [];
  const re = /\s*([^;]+?) — ([^;]+?): (\d+)\/(\d+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ section: m[1].trim(), topic: m[2].trim(), correct: +m[3], total: +m[4] });
  return out;
}

export const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0);

export function groupAvg(rows: ResultRow[], key: (r: ResultRow) => string) {
  const m = new Map<string, number[]>();
  for (const r of rows) {
    const k = key(r);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(r.percent);
  }
  return [...m.entries()].map(([name, xs]) => ({ name, percent: avg(xs), count: xs.length })).sort((a, b) => a.name.localeCompare(b.name, "kk"));
}

export function sectionAverages(rows: ResultRow[]) {
  const m = new Map<string, { c: number; t: number }>();
  for (const r of rows)
    for (const s of parseSections(r.sectionsText)) {
      const x = m.get(s.name) || { c: 0, t: 0 };
      x.c += s.correct;
      x.t += s.total;
      m.set(s.name, x);
    }
  return [...m.entries()].map(([name, x]) => ({ name, percent: x.t ? Math.round((x.c / x.t) * 100) : 0, correct: x.c, total: x.t }));
}

export function topicStats(rows: ResultRow[]) {
  const m = new Map<string, { section: string; topic: string; c: number; t: number }>();
  for (const r of rows)
    for (const s of parseTopics(r.topicsText)) {
      const k = `${s.section}|${s.topic}`;
      const x = m.get(k) || { section: s.section, topic: s.topic, c: 0, t: 0 };
      x.c += s.correct;
      x.t += s.total;
      m.set(k, x);
    }
  return [...m.values()].map((x) => ({ ...x, percent: x.t ? Math.round((x.c / x.t) * 100) : 0 })).sort((a, b) => a.percent - b.percent);
}

export function gradeOfRow(r: ResultRow) {
  return r.className.startsWith("4") ? 4 : 9;
}
