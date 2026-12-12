import type { Grade, GradeSettings, Section, Settings } from "./types";

const READ = "Оқу сауаттылығы";
const MATH = "Математикалық сауаттылық";
const SCI = "Жаратылыстану сауаттылығы";

export const SECTIONS: Section[] = [
  { id: "reading", grade: 4, block: "reading", nameRu: "Читательская грамотность", name: "Оқу сауаттылығы", short: "Оқу", group: READ, count: 10, minutes: 25,
    tip: "Мәтінді екі рет оқыңыз: алдымен жалпы мазмұнын, сосын сұрақтарға қажет деректерді іздеп. Кейіпкердің әрекетін «неге?» деген сұрақпен талдаңыз.", tipRu: "Прочитайте текст дважды: сначала для общего смысла, затем ищите нужные для ответа сведения. Анализируйте поступки героев вопросом «почему?»." },
  { id: "math", grade: 4, block: "math", nameRu: "Математическая грамотность", name: "Математикалық сауаттылық", short: "Математика", group: MATH, count: 20, minutes: 40,
    tip: "Есептің шартын қысқаша жазып, сызба салыңыз. Өлшем бірліктерін бірдей етіп алыңыз, жауапты кері амалмен тексеріңіз.", tipRu: "Кратко запишите условие и сделайте рисунок. Приводите величины к одинаковым единицам, проверяйте ответ обратным действием." },
  { id: "science", grade: 4, block: "science", nameRu: "Естественнонаучная грамотность", name: "Жаратылыстану сауаттылығы", short: "Жаратылыстану", group: SCI, count: 20, minutes: 40,
    tip: "Өсімдіктер, жануарлар, адам ағзасы, су мен ауа тақырыптарын қайталаңыз. Қарапайым тәжірибелерді үйде жасап көріңіз.", tipRu: "Повторите темы о растениях, животных, организме человека, воде и воздухе. Проводите простые опыты дома." },

  { id: "reading", grade: 9, block: "reading", nameRu: "Читательская грамотность", name: "Оқу сауаттылығы", short: "Оқу", group: READ, count: 15, minutes: 35,
    tip: "Мәтінді мұқият оқып, кейіпкерлердің іс-әрекетінің себебін, автордың негізгі ойын және мақал-мәтелдердің мағынасын түсінуге жаттығыңыз. Әр жауапты мәтіндегі сөйлеммен дәлелдеңіз.", tipRu: "Читайте текст внимательно, учитесь понимать причины поступков героев, главную мысль автора и смысл пословиц. Подтверждайте каждый ответ предложением из текста." },
  { id: "math", grade: 9, block: "math", nameRu: "Математическая грамотность", name: "Математикалық сауаттылық", short: "Математика", group: MATH, count: 20, minutes: 40,
    tip: "Пайыз, пропорция, теңдеулер мен функциялар тақырыптарын өмірлік есептер арқылы қайталаңыз. Шешімді тексеруді әдетке айналдырыңыз.", tipRu: "Повторите проценты, пропорции, уравнения и функции на жизненных задачах. Возьмите за привычку проверять решение." },
  { id: "physics", grade: 9, block: "pg", nameRu: "Физика", name: "Физика", short: "Физика", group: SCI, count: 8, minutes: 15,
    tip: "Формулаларды бірліктерімен бірге жазыңыз, кесте мен графиктен шамаларды оқуға жаттығыңыз.", tipRu: "Записывайте формулы вместе с единицами измерения, тренируйтесь считывать величины из таблиц и графиков." },
  { id: "geography", grade: 9, block: "pg", nameRu: "География", name: "География", short: "География", group: SCI, count: 7, minutes: 15,
    tip: "Қазақстан картасын, климат пен табиғат зоналарын, халық көрсеткіштерін есептеуді қайталаңыз.", tipRu: "Повторите карту Казахстана, климат и природные зоны, расчёт демографических показателей." },
  { id: "chemistry", grade: 9, block: "cb", nameRu: "Химия", name: "Химия", short: "Химия", group: SCI, count: 8, minutes: 15,
    tip: "Зат мөлшері, массалық үлес, реакция теңдеулері бойынша есептерді алгоритммен шығарыңыз.", tipRu: "Решайте задачи на количество вещества, массовую долю и уравнения реакций по алгоритму." },
  { id: "biology", grade: 9, block: "cb", nameRu: "Биология", name: "Биология", short: "Биология", group: SCI, count: 7, minutes: 15,
    tip: "Адам ағзасы жүйелерін, жасуша мен генетиканы сызба-кесте арқылы қайталаңыз.", tipRu: "Повторяйте системы органов человека, клетку и генетику с помощью схем и таблиц." },
];

export function sectionsOf(grade: Grade) {
  return SECTIONS.filter((s) => s.grade === grade);
}
export function sectionOf(grade: Grade, id: string) {
  return SECTIONS.find((s) => s.grade === grade && s.id === id);
}

export const VARIANT_TITLES: Record<number, string> = {
  1: "Диагностикалық тест",
  2: "Базалық білімді тексеру",
  3: "Функционалдық сауаттылық",
  4: "Мәтіндер мен кестелерді талдау",
  5: "Математикалық логика",
  6: "Жаратылыстану сауаттылығы",
  7: "Күрделендірілген тапсырмалар",
  8: "Тәжірибелік жағдаяттар",
  9: "Аралас сынақ",
  10: "Қорытынды ББЖМ сынағы",
};
export const VARIANT_TITLES_RU: Record<number, string> = {
  1: "Диагностический тест",
  2: "Проверка базовых знаний",
  3: "Функциональная грамотность",
  4: "Анализ текстов и таблиц",
  5: "Математическая логика",
  6: "Естественнонаучная грамотность",
  7: "Задания повышенной сложности",
  8: "Практические ситуации",
  9: "Смешанный тест",
  10: "Итоговый тест МОДО",
};
export const VARIANT_COUNT = 10;

/** Блоктар арасындағы үзіліс (ББЖМ-де 5 минут) */
export const BREAK_SECONDS = 5 * 60;

const BLOCK_NAMES: Record<string, { kk: string; ru: string }> = {
  reading: { kk: "Оқу сауаттылығы", ru: "Читательская грамотность" },
  math: { kk: "Математикалық сауаттылық", ru: "Математическая грамотность" },
  science: { kk: "Жаратылыстану сауаттылығы", ru: "Естественнонаучная грамотность" },
  pg: { kk: "Физика және география", ru: "Физика и география" },
  cb: { kk: "Химия және биология", ru: "Химия и биология" },
};

export interface BlockPlan {
  id: string;
  name: string;
  sections: string[];
  seconds: number;
}

/** Тестке түскен бөлімдерден блоктар құрады; блок уақыты = ондағы бөлімдер уақытының қосындысы (баптаулардан). */
export function planBlocks(grade: Grade, sectionIds: string[], minutesOf: (sectionId: string) => number, lang: "kk" | "ru"): BlockPlan[] {
  const out: BlockPlan[] = [];
  for (const s of sectionsOf(grade)) {
    if (!sectionIds.includes(s.id)) continue;
    let b = out.find((x) => x.id === s.block);
    if (!b) {
      const n = BLOCK_NAMES[s.block];
      b = { id: s.block, name: n ? (lang === "ru" ? n.ru : n.kk) : lang === "ru" ? s.nameRu : s.name, sections: [], seconds: 0 };
      out.push(b);
    }
    b.sections.push(s.id);
    b.seconds += Math.max(1, minutesOf(s.id)) * 60;
  }
  return out;
}

export const FORMAT_NAME = "ББЖМ 2025 форматы (4-сынып: 50 тапсырма / 105 мин; 9-сынып: 65 тапсырма / 135 мин; оқу сауаттылығы оқыту тілінде)";
export const FORMAT_VERSION = 2025;

function gradeDefaults(grade: Grade): GradeSettings {
  const sections: GradeSettings["sections"] = {};
  for (const s of sectionsOf(grade)) sections[s.id] = { enabled: true, count: s.count, minutes: s.minutes };
  return { sections, finalOneAttempt: true, finalShowAnswers: false };
}

/** Әдепкі баптаулар: барлық нұсқа жасырын — мұғалім қарап шығып жариялайды. */
export function defaultSettings(): Settings {
  return { format: FORMAT_NAME, formatVersion: FORMAT_VERSION, grades: { "4": gradeDefaults(4), "9": gradeDefaults(9) }, published: {} };
}
