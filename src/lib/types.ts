export type Grade = 4 | 9;
export type Difficulty = "easy" | "medium" | "hard";
export type Mode = "practice" | "control" | "final";
/** Тест тілі: kk — қазақ сыныптары, ru — орыс сыныптары */
export type Lang = "kk" | "ru";
export const LANGS: Lang[] = ["kk", "ru"];
export function asLang(x: unknown): Lang {
  return x === "ru" ? "ru" : "kk";
}
/** Нұсқаны жариялау кілті: "4-1" (қазақша), "4-1-ru" (орысша) */
export function publishKey(grade: number, variant: number, lang: Lang = "kk") {
  return lang === "ru" ? `${grade}-${variant}-ru` : `${grade}-${variant}`;
}

export const MODES: { id: Mode; name: string; desc: string }[] = [
  { id: "practice", name: "Дайындық", desc: "Уақыт шектелмейді. Әр сұрақтың жауабын бірден тексеріп, түсіндірмесін көруге болады." },
  { id: "control", name: "Бақылау", desc: "Ресми уақыт бойынша. Соңында толық талдау мен түсіндірмелер көрсетіледі." },
  { id: "final", name: "Қорытынды сынақ", desc: "ББЖМ жағдайына жақын: ресми уақыт, әр нұсқаны бір рет қана тапсыруға болады." },
];

export const MODES_RU: Record<Mode, { name: string; desc: string }> = {
  practice: { name: "Подготовка", desc: "Без ограничения времени. Ответ на каждый вопрос можно сразу проверить и прочитать объяснение." },
  control: { name: "Контроль", desc: "По официальному времени. В конце — полный разбор с объяснениями." },
  final: { name: "Итоговый тест", desc: "Как на МОДО: официальное время, каждый вариант можно сдать только один раз." },
};

export interface Section {
  id: string;
  grade: Grade;
  name: string;
  nameRu: string;
  short: string;
  /** Нәтижені біріктіру тобы: Оқу сауаттылығы / Математикалық сауаттылық / Жаратылыстану */
  group: string;
  /** Тест блогы (ББЖМ-дегідей әр блоктың өз таймері бар, жабылған блокқа қайта оралмайды) */
  block: string;
  /** ББЖМ 2025 форматы бойынша әдепкі сұрақ саны мен уақыты */
  count: number;
  minutes: number;
  tip: string;
  tipRu: string;
}

export interface Passage {
  id: string;
  title: string;
  text: string;
  lang?: "kk" | "ru" | "en";
}

export type QuestionSource = "authored" | "official";

export interface Question {
  id: string;
  grade: Grade;
  variant: number;
  section: string;
  subject: string;
  topic: string;
  objective: string;
  difficulty: Difficulty;
  question: string;
  options: string[];
  /** Дұрыс жауаптың индексі (0 = A). Тест аяқталғанға дейін клиентке жіберілмейді. */
  correctAnswer: number;
  explanation: string;
  points: number;
  passageId?: string;
  /** authored = авторлық; official = дереккөзі көрсетілген ресми/жинақ тапсырмасы */
  source: QuestionSource;
  sourceRef?: string;
  /** Математикалық тексеру өрнегі: мәні дұрыс жауаптың санына тең болуы керек */
  calc?: string;
  disabled?: boolean;
  custom?: boolean;
  /** Тест тілі (жоқ болса — kk) */
  lang?: Lang;
  /** Сурет/сызба: /img/... (авторлық банк) немесе data:image/... (мұғалім жүктеген, сығылған) */
  image?: string;
  imageAlt?: string;
  /** Жауап нұсқаларының реті өзгермейді (бақылау/қорытындыда да араластырылмайды) */
  fixedOrder?: boolean;
}

export interface VariantFile {
  grade: Grade;
  variant: number;
  title: string;
  lang?: Lang;
  focus: string;
  passages: Passage[];
  questions: Question[];
}

export interface PublicQuestion {
  id: string;
  section: string;
  topic: string;
  question: string;
  options: string[];
  points: number;
  passageId?: string;
  image?: string;
  imageAlt?: string;
}

export interface SectionSettings {
  enabled: boolean;
  count: number;
  minutes: number;
}

export interface GradeSettings {
  sections: Record<string, SectionSettings>;
  /** Қорытынды сынақ режимінде әр нұсқаны бір рет қана тапсыру */
  finalOneAttempt: boolean;
  /** Қорытынды сынақтан кейін дұрыс жауаптарды көрсету */
  finalShowAnswers: boolean;
}

export interface Settings {
  format: string;
  /** Формат нұсқасы: өзгерсе, бұрын сақталған бөлім саны мен уақыты жаңа әдепкі мәндермен ауыстырылады */
  formatVersion?: number;
  grades: Record<"4" | "9", GradeSettings>;
  /** "4-1" (қазақша) немесе "4-1-ru" (орысша) кілті: нұсқа жарияланған ба */
  published: Record<string, boolean>;
  /** Мектептің өз сыныптары. Берілмесе — әдепкі CLASSES / CLASSES_RU */
  classes?: { kk: string[]; ru: string[] };
}

export interface SectionScore {
  id: string;
  name: string;
  correct: number;
  total: number;
  percent: number;
}

export interface TopicScore {
  section: string;
  topic: string;
  correct: number;
  total: number;
}

export interface ReviewItem {
  id: string;
  index: number;
  section: string;
  topic: string;
  question: string;
  options: string[];
  chosen: number | null;
  correctAnswer: number | null;
  correct: boolean;
  explanation: string;
  image?: string;
  imageAlt?: string;
}

export interface TestResult {
  attemptId: string;
  studentId: string;
  name: string;
  className: string;
  grade: Grade;
  variant: number;
  testTitle: string;
  mode: Mode;
  modeName: string;
  scopeName: string;
  correct: number;
  wrong: number;
  unanswered: number;
  total: number;
  score: number;
  maxScore: number;
  percent: number;
  timeSpentSec: number;
  date: string;
  sections: SectionScore[];
  topics: TopicScore[];
  recommendations: string[];
  review: ReviewItem[];
  answersHidden: boolean;
  saved: "ok" | "duplicate" | "error" | "temporary";
  saveError?: string;
}

export interface ResultRow {
  date: string;
  studentId: string;
  name: string;
  className: string;
  variant: number;
  testTitle: string;
  mode: string;
  scope: string;
  total: number;
  correct: number;
  wrong: number;
  score: number;
  maxScore: number;
  percent: number;
  time: string;
  timeSec: number;
  sectionsText: string;
  topicsText: string;
  wrongIds: string[];
  attemptId: string;
}

export const CLASSES = ["4А", "4Ә", "4Б", "9А", "9Ә", "9Б"] as const;
/** Орыс сыныптары. Атаулары қазақ сыныптарымен сәйкес келетіндіктен, кестеге «4А (орыс)» түрінде жазылады. */
export const CLASSES_RU = ["4А", "4Б", "9А", "9Б"] as const;
export const RU_SUFFIX = " (орыс)";
/** Сынып атауы: 4 немесе 9, одан кейін әріп (4А, 9Ә, 4В ...) */
export const CLASS_RE = /^(4|9)[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ]{1,2}$/;
export function classesOf(lang: Lang, custom?: Settings["classes"]): readonly string[] {
  if (custom && (custom.kk.length || custom.ru.length)) return lang === "ru" ? custom.ru : custom.kk;
  return lang === "ru" ? CLASSES_RU : CLASSES;
}
/** Оқушы таңдаған сынып → кестеде сақталатын атау */
export function storedClassName(c: string, lang: Lang) {
  return lang === "ru" ? c + RU_SUFFIX : c;
}
export function gradeOfClass(c: string, lang: Lang = "kk", custom?: Settings["classes"]): Grade | null {
  if (!classesOf(lang, custom).includes(c)) return null;
  return c.startsWith("4") ? 4 : 9;
}

export const LETTERS = ["A", "B", "C", "D", "E"];
