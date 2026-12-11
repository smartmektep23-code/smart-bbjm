import type { Grade, GradeSettings, Section, Settings } from "./types";

const READ = "Оқу сауаттылығы";
const MATH = "Математикалық сауаттылық";
const SCI = "Жаратылыстану сауаттылығы";

export const SECTIONS: Section[] = [
  { id: "reading", grade: 4, name: "Оқу сауаттылығы", short: "Оқу", group: READ, count: 10, minutes: 35,
    tip: "Мәтінді екі рет оқыңыз: алдымен жалпы мазмұнын, сосын сұрақтарға қажет деректерді іздеп. Кейіпкердің әрекетін «неге?» деген сұрақпен талдаңыз." },
  { id: "math", grade: 4, name: "Математикалық сауаттылық", short: "Математика", group: MATH, count: 12, minutes: 24,
    tip: "Есептің шартын қысқаша жазып, сызба салыңыз. Өлшем бірліктерін бірдей етіп алыңыз, жауапты кері амалмен тексеріңіз." },
  { id: "science", grade: 4, name: "Жаратылыстану сауаттылығы", short: "Жаратылыстану", group: SCI, count: 8, minutes: 16,
    tip: "Өсімдіктер, жануарлар, адам ағзасы, су мен ауа тақырыптарын қайталаңыз. Қарапайым тәжірибелерді үйде жасап көріңіз." },

  { id: "read-kk", grade: 9, name: "Оқу сауаттылығы (қазақ тілі)", short: "Қазақ тілі", group: READ, count: 10, minutes: 20,
    tip: "Мәтіннің негізгі ойын бір сөйлеммен тұжырымдауға, автор позициясын және жасырын ақпаратты анықтауға жаттығыңыз." },
  { id: "read-ru", grade: 9, name: "Оқу сауаттылығы (орыс тілі)", short: "Орыс тілі", group: READ, count: 10, minutes: 20,
    tip: "Орыс тіліндегі ғылыми-танымдық және публицистикалық мәтіндерді оқып, факт пен пікірді ажыратуға жаттығыңыз." },
  { id: "read-en", grade: 9, name: "Оқу сауаттылығы (ағылшын тілі)", short: "Ағылшын тілі", group: READ, count: 10, minutes: 20,
    tip: "Ағылшын тіліндегі мәтіндерден негізгі ойды табуға және бейтаныс сөздің мағынасын контекстен болжауға жаттығыңыз." },
  { id: "math", grade: 9, name: "Математикалық сауаттылық", short: "Математика", group: MATH, count: 13, minutes: 25,
    tip: "Пайыз, пропорция, теңдеулер мен функциялар тақырыптарын өмірлік есептер арқылы қайталаңыз. Шешімді тексеруді әдетке айналдырыңыз." },
  { id: "physics", grade: 9, name: "Физика", short: "Физика", group: SCI, count: 8, minutes: 16,
    tip: "Формулаларды бірліктерімен бірге жазыңыз, кесте мен графиктен шамаларды оқуға жаттығыңыз." },
  { id: "chemistry", grade: 9, name: "Химия", short: "Химия", group: SCI, count: 8, minutes: 16,
    tip: "Зат мөлшері, массалық үлес, реакция теңдеулері бойынша есептерді алгоритммен шығарыңыз." },
  { id: "biology", grade: 9, name: "Биология", short: "Биология", group: SCI, count: 8, minutes: 16,
    tip: "Адам ағзасы жүйелерін, жасуша мен генетиканы сызба-кесте арқылы қайталаңыз." },
  { id: "geography", grade: 9, name: "География", short: "География", group: SCI, count: 8, minutes: 17,
    tip: "Қазақстан картасын, климат пен табиғат зоналарын, халық көрсеткіштерін есептеуді қайталаңыз." },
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
export const VARIANT_COUNT = 10;

export const FORMAT_NAME = "ББЖМ 2021–2022 спецификациясы (4-сынып: 30 тапсырма / 75 мин; 9-сынып: 75 тапсырма / 150 мин)";

function gradeDefaults(grade: Grade): GradeSettings {
  const sections: GradeSettings["sections"] = {};
  for (const s of sectionsOf(grade)) sections[s.id] = { enabled: true, count: s.count, minutes: s.minutes };
  return { sections, finalOneAttempt: true, finalShowAnswers: false };
}

/** Әдепкі баптаулар: барлық нұсқа жасырын — мұғалім қарап шығып жариялайды. */
export function defaultSettings(): Settings {
  return { format: FORMAT_NAME, grades: { "4": gradeDefaults(4), "9": gradeDefaults(9) }, published: {} };
}
