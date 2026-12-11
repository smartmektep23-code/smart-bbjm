export type Grade = 4 | 9;
export type Difficulty = "easy" | "medium" | "hard";
export type Mode = "practice" | "control" | "final";

export const MODES: { id: Mode; name: string; desc: string }[] = [
  { id: "practice", name: "Дайындық", desc: "Уақыт шектелмейді. Әр сұрақтың жауабын бірден тексеріп, түсіндірмесін көруге болады." },
  { id: "control", name: "Бақылау", desc: "Ресми уақыт бойынша. Соңында толық талдау мен түсіндірмелер көрсетіледі." },
  { id: "final", name: "Қорытынды сынақ", desc: "ББЖМ жағдайына жақын: ресми уақыт, әр нұсқаны бір рет қана тапсыруға болады." },
];

export interface Section {
  id: string;
  grade: Grade;
  name: string;
  short: string;
  /** Нәтижені біріктіру тобы: Оқу сауаттылығы / Математикалық сауаттылық / Жаратылыстану */
  group: string;
  /** 2021–2022 спецификациясы бойынша әдепкі сұрақ саны мен уақыты */
  count: number;
  minutes: number;
  tip: string;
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
}

export interface VariantFile {
  grade: Grade;
  variant: number;
  title: string;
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
  grades: Record<"4" | "9", GradeSettings>;
  /** "4-1" түріндегі кілт: нұсқа жарияланған ба */
  published: Record<string, boolean>;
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
  saved: "ok" | "duplicate" | "error";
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
export function gradeOfClass(c: string): Grade | null {
  if (!(CLASSES as readonly string[]).includes(c)) return null;
  return c.startsWith("4") ? 4 : 9;
}

export const LETTERS = ["A", "B", "C", "D", "E"];
