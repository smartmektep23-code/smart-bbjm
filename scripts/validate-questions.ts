/**
 * Сұрақтар базасын тексеру: npm run validate:questions
 * - жауап кілті, 4 нұсқа, түсіндірме, тақырып, күрделілік, ұпай;
 * - оқу мақсатының коды спецификацияда бар ма;
 * - математикалық өрнек (calc) бойынша дұрыс жауапты бағдарламалық тексеру;
 * - қайталанған/өте ұқсас сұрақтар;
 * - әр нұсқадағы бөлімдер бойынша сұрақ саны және күрделілік үлесі (30/50/20).
 * Қателер табылса, процесс 1 кодымен аяқталады. Есеп VALIDATION_REPORT.md файлына жазылады.
 */
import { promises as fs } from "fs";
import path from "path";
import { VARIANTS } from "../src/data/variants";
import { validateBank } from "../src/lib/validate";
import { sectionsOf } from "../src/lib/sections";

async function main() {
  const questions = VARIANTS.flatMap((v) => v.questions);
  const passages = VARIANTS.flatMap((v) => v.passages);
  const rep = validateBank(questions, passages);
  // Авторлық банктегі суреттер public/img ішінде болуы керек
  for (const q of questions) {
    if (!q.image?.startsWith("/img/")) continue;
    try {
      await fs.access(path.join(__dirname, "..", "public", q.image));
    } catch {
      rep.issues.push({ id: q.id, level: "error", message: `Сурет файлы табылмады: public${q.image}` });
    }
  }
  const ruCount = questions.filter((q) => q.lang === "ru").length;
  const lines: string[] = [
    "# Сұрақтар базасын тексеру есебі", "",
    `Барлық сұрақ: **${rep.stats.total}** (қазақ сыныптары: ${rep.stats.total - ruCount}, орыс сыныптары: ${ruCount})`, "",
  ];

  lines.push("| Нұсқа | Сұрақ | Жеңіл | Орташа | Күрделі | Бөлімдер (нақты/спецификация) |", "|---|---|---|---|---|---|");
  for (const v of VARIANTS) {
    const ru = v.lang === "ru";
    const k = `${v.grade}-${v.variant}${ru ? "-ru" : ""}`;
    const label = `${v.grade}-сынып ${v.variant}-нұсқа${ru ? " (орыс)" : ""}`;
    const s = rep.stats.byVariant[k];
    if (!s) continue;
    const secs = sectionsOf(v.grade).map((sec) => {
      const n = s.sections[sec.id] || 0;
      if (n !== sec.count) rep.issues.push({ id: label, level: "error", message: `${sec.name}: ${n} сұрақ, спецификация бойынша ${sec.count}.` });
      return `${sec.short} ${n}/${sec.count}`;
    });
    const pct = (x: number) => Math.round((x / s.total) * 100);
    const off = Math.abs(pct(s.easy) - 30) > 7 || Math.abs(pct(s.medium) - 50) > 7 || Math.abs(pct(s.hard) - 20) > 7;
    const letters = [0, 0, 0, 0];
    v.questions.forEach((q) => letters[q.correctAnswer]++);
    if (Math.max(...letters) > s.total * 0.4) rep.issues.push({ id: label, level: "warning", message: `Дұрыс жауаптар орны біркелкі емес: A${letters[0]} B${letters[1]} C${letters[2]} D${letters[3]}.` });
    if (off) rep.issues.push({ id: label, level: "warning", message: `Күрделілік үлесі ${pct(s.easy)}/${pct(s.medium)}/${pct(s.hard)} (мақсат 30/50/20).` });
    lines.push(`| ${v.grade}-сынып, ${v.variant}${ru ? " (орыс)" : ""} | ${s.total} | ${s.easy} (${pct(s.easy)}%) | ${s.medium} (${pct(s.medium)}%) | ${s.hard} (${pct(s.hard)}%) | ${secs.join(", ")} |`);
  }
  const errors = rep.issues.filter((i) => i.level === "error");
  const warnings = rep.issues.filter((i) => i.level === "warning");
  const withCalc = questions.filter((q) => q.calc).length;
  lines.push("", `Бағдарламалық есептеумен тексерілген сұрақтар: **${withCalc}**`, `Қате: **${errors.length}**, ескерту: **${warnings.length}**, қайталану: **${rep.duplicates.length}**`, "");
  for (const i of rep.issues) lines.push(`- ${i.level === "error" ? "❌" : "⚠️"} \`${i.id}\` — ${i.message}`);
  await fs.writeFile(path.join(__dirname, "..", "VALIDATION_REPORT.md"), lines.join("\n") + "\n");
  console.log(lines.slice(0, 4 + VARIANTS.length + 6).join("\n"));
  for (const i of rep.issues.slice(0, 60)) console.log(`${i.level === "error" ? "ҚАТЕ" : "ЕСКЕРТУ"} ${i.id}: ${i.message}`);
  if (errors.length) process.exit(1);
}
main();
