/**
 * content/gradeX/vNN.txt авторлық файлдарын src/data/variants/gradeX_variantNN.json файлдарына айналдырады.
 * Іске қосу: npm run build:bank
 *
 * Пішім:
 *   #focus <нұсқаның басым тәсілі>
 *   @passage <код> | <атауы> | <тіл: kk/ru/en, міндетті емес>
 *   ...мәтін...
 *   @end
 *   @q <бөлім> | <тақырып> | <оқу мақсаты> | <e/m/h> | <мәтін коды, міндетті емес>
 *   Сұрақ мәтіні
 *   A) ...
 *   B) ...
 *   C) ...
 *   D) ...
 *   * B                 ← дұрыс жауап
 *   > түсіндірме
 *   = 250+175           ← (міндетті емес) математикалық тексеру өрнегі
 *   ! source: official | дереккөзі   ← (міндетті емес)
 *
 * Орыс сыныптарына арналған нұсқалар: content/gradeX/ru/vNN.txt (сол пішім, тек орысша).
 * 9-сыныптың орысша файлында «@reuse-reading» жолы оқу сауаттылығының үш тілдегі бөлімін
 * (қазақ/орыс/ағылшын мәтіндері — спецификация бойынша бәріне ортақ) сол нөмірлі қазақша нұсқадан алады.
 */
import { promises as fs } from "fs";
import path from "path";
import { sectionOf, VARIANT_TITLES } from "../src/lib/sections";
import type { Difficulty, Grade, Lang, Passage, Question, VariantFile } from "../src/lib/types";
import { optionNumber } from "../src/lib/validate";

/**
 * Дұрыс жауаптың орны (A–D) біркелкі таралуы үшін нұсқалар детерминделген түрде араластырылады.
 * Барлық нұсқасы сан болатын сұрақтарда нұсқалар өсу ретімен орналасады.
 * Сұрақ блогында «~fixed» жолы болса, нұсқалардың реті өзгермейді.
 */
function arrange(id: string, options: string[], correct: number): { options: string[]; correct: number } {
  const tagged = options.map((o, i) => ({ o, ok: i === correct }));
  const nums = options.map(optionNumber);
  const allNumeric = nums.every((n) => n !== null) && options.every((o) => /^[\s\d.,:\/−+-]*[^\d]{0,12}$/.test(o));
  if (allNumeric) {
    const sorted = tagged.map((t, i) => ({ ...t, n: nums[i]! })).sort((a, b) => a.n - b.n);
    return { options: sorted.map((t) => t.o), correct: sorted.findIndex((t) => t.ok) };
  }
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const target = (h >>> 0) % options.length;
  const others = tagged.filter((t) => !t.ok);
  const rot = ((h >>> 8) % others.length + others.length) % others.length;
  const rotated = [...others.slice(rot), ...others.slice(0, rot)];
  const res = [...rotated];
  res.splice(target, 0, tagged[correct]);
  return { options: res.map((t) => t.o), correct: target };
}

const ROOT = path.join(__dirname, "..");
const DIFF: Record<string, Difficulty> = { e: "easy", m: "medium", h: "hard", easy: "easy", medium: "medium", hard: "hard" };

function parse(grade: Grade, variant: number, src: string, file: string, lang: Lang = "kk", base?: VariantFile): VariantFile {
  const pfx = `G${grade}-V${String(variant).padStart(2, "0")}${lang === "ru" ? "-RU" : ""}`;
  const lines = src.replace(/\r/g, "").split("\n");
  const passages: Passage[] = [];
  const questions: Question[] = [];
  let focus = "";
  let i = 0;
  const fail = (msg: string) => {
    throw new Error(`${file}:${i + 1}: ${msg}`);
  };
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.startsWith("//")) {
      i++;
      continue;
    }
    if (line.trim() === "@reuse-reading") {
      if (!base) fail("@reuse-reading: сол нөмірлі қазақша нұсқа табылмады");
      const readIds = new Set(["read-kk", "read-ru", "read-en"]);
      const qs = base!.questions.filter((q) => readIds.has(q.section));
      const pids = new Set(qs.map((q) => q.passageId));
      const remap = (id?: string) => (id ? id.replace(/^G\d-V\d{2}/, pfx) : id);
      for (const p of base!.passages) if (pids.has(p.id)) passages.push({ ...p, id: remap(p.id)! });
      for (const q of qs) {
        const qid = `${pfx}-Q${String(questions.length + 1).padStart(3, "0")}`;
        questions.push({ ...q, id: qid, passageId: remap(q.passageId), lang: "ru", sourceRef: q.sourceRef });
      }
      i++;
      continue;
    }
    if (line.startsWith("#focus")) {
      focus = line.slice(6).trim();
      i++;
      continue;
    }
    if (line.startsWith("@passage")) {
      const [code, title, lang] = line.slice(8).split("|").map((s) => s.trim());
      const body: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== "@end") body.push(lines[i++]);
      if (i >= lines.length) fail("@end жоқ");
      i++;
      passages.push({ id: `${pfx}-P-${code}`, title, text: body.join("\n").trim(), ...(lang ? { lang: lang as Passage["lang"] } : {}) });
      continue;
    }
    if (line.startsWith("@q")) {
      const [section, topic, objective, diff, pcode] = line.slice(2).split("|").map((s) => s.trim());
      const sec = sectionOf(grade, section);
      if (!sec) fail(`белгісіз бөлім «${section}»`);
      if (!DIFF[diff]) fail(`күрделілік «${diff}»`);
      i++;
      const text: string[] = [];
      const options: string[] = [];
      let correct = -1;
      let explanation = "";
      let calc: string | undefined;
      let source: Question["source"] = "authored";
      let sourceRef: string | undefined;
      let fixed = false;
      while (i < lines.length && !lines[i].startsWith("@q") && !lines[i].startsWith("@passage")) {
        const l = lines[i];
        const opt = /^([A-E])\)\s*(.*)$/.exec(l);
        if (opt) options.push(opt[2].trim());
        else if (/^\*\s*[A-E]\s*$/.test(l)) correct = "ABCDE".indexOf(l.replace("*", "").trim());
        else if (l.startsWith(">")) explanation += (explanation ? " " : "") + l.slice(1).trim();
        else if (l.startsWith("=")) calc = l.slice(1).trim();
        else if (l.trim() === "~fixed") fixed = true;
        else if (l.startsWith("! source:")) {
          const [s, ref] = l.slice(9).split("|").map((x) => x.trim());
          source = s === "official" ? "official" : "authored";
          sourceRef = ref;
        } else if (options.length === 0 && l.trim()) text.push(l);
        else if (l.trim()) fail(`түсініксіз жол: ${l}`);
        i++;
      }
      const n = questions.length + 1;
      const qid = `${pfx}-Q${String(n).padStart(3, "0")}`;
      if ((options.length !== 4 && options.length !== 5) || correct < 0) fail(`${qid}: 4 немесе 5 нұсқа және дұрыс жауап (* X) қажет`);
      const arr = fixed ? { options, correct } : arrange(qid, options, correct);
      questions.push({
        id: qid,
        grade, variant, section, subject: sec!.name, topic, objective, difficulty: DIFF[diff],
        question: text.join("\n").trim(), options: arr.options, correctAnswer: arr.correct, explanation, points: 1,
        ...(pcode ? { passageId: `${pfx}-P-${pcode}` } : {}),
        source, ...(sourceRef ? { sourceRef } : {}), ...(calc ? { calc } : {}),
        ...(lang === "ru" ? { lang } : {}),
      });
      continue;
    }
    fail(`түсініксіз жол: ${line}`);
  }
  return { grade, variant, title: VARIANT_TITLES[variant], ...(lang === "ru" ? { lang } : {}), focus, passages, questions };
}

async function main() {
  const outDir = path.join(ROOT, "src/data/variants");
  await fs.mkdir(outDir, { recursive: true });
  const built: string[] = [];
  for (const grade of [4, 9] as Grade[]) {
    const dir = path.join(ROOT, "content", `grade${grade}`);
    const files = (await fs.readdir(dir).catch(() => [])).filter((f) => /^v\d{2}\.txt$/.test(f)).sort();
    const kk = new Map<number, VariantFile>();
    for (const f of files) {
      const variant = Number(f.slice(1, 3));
      const vf = parse(grade, variant, await fs.readFile(path.join(dir, f), "utf8"), `content/grade${grade}/${f}`);
      kk.set(variant, vf);
      const name = `grade${grade}_variant${String(variant).padStart(2, "0")}`;
      await fs.writeFile(path.join(outDir, `${name}.json`), JSON.stringify(vf, null, 2) + "\n");
      built.push(name);
      console.log(`${name}.json — ${vf.questions.length} сұрақ, ${vf.passages.length} мәтін/контекст`);
    }
    const ruDir = path.join(dir, "ru");
    const ruFiles = (await fs.readdir(ruDir).catch(() => [])).filter((f) => /^v\d{2}\.txt$/.test(f)).sort();
    for (const f of ruFiles) {
      const variant = Number(f.slice(1, 3));
      const vf = parse(grade, variant, await fs.readFile(path.join(ruDir, f), "utf8"), `content/grade${grade}/ru/${f}`, "ru", kk.get(variant));
      const name = `grade${grade}_variant${String(variant).padStart(2, "0")}_ru`;
      await fs.writeFile(path.join(outDir, `${name}.json`), JSON.stringify(vf, null, 2) + "\n");
      built.push(name);
      console.log(`${name}.json — ${vf.questions.length} сұрақ (орыс), ${vf.passages.length} мәтін/контекст`);
    }
  }
  const idx =
    `// Бұл файлды scripts/build-bank.ts автоматты түрде жасайды. Қолмен өзгертпеңіз.\n` +
    `import type { VariantFile } from "@/lib/types";\n` +
    built.map((n) => `import ${n} from "./${n}.json";\n`).join("") +
    `\nexport const VARIANTS: VariantFile[] = [${built.join(", ")}] as unknown as VariantFile[];\n`;
  await fs.writeFile(path.join(outDir, "index.ts"), idx);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
