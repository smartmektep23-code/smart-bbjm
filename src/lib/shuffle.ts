import "server-only";
import { createHash } from "crypto";
import type { Question } from "./types";
import { numericOptions } from "./validate";

/**
 * Бақылау және қорытынды режимінде әр оқушыға жауап нұсқаларының реті әртүрлі болады (көршіден көшіруге болмайды).
 * Рет әрекет ID мен сұрақ ID-ден детерминистік есептеледі: тест басталғанда, блоктар жабылғанда және бағалағанда бірдей.
 * Рет өзгермейтін жағдайлар: «~fixed» белгісі бар сұрақ, барлық нұсқасы сан (өсу ретімен тұрады),
 * нұсқалары қысқа белгілер (мысалы, «A», «B₁», «C», «D» — суреттегі нүктелер).
 */
export function optionOrder(seed: string, q: Question): number[] {
  const n = q.options.length;
  const id = [...Array(n).keys()];
  if (!seed || n < 2 || q.fixedOrder || numericOptions(q.options) || q.options.every((o) => o.trim().length <= 2)) return id;
  const h = createHash("sha256").update(`${seed}|${q.id}`).digest();
  // Fisher–Yates, кездейсоқтық көзі — хэш байттары
  for (let i = n - 1, k = 0; i > 0; i--, k += 2) {
    const j = ((h[k % h.length] << 8) | h[(k + 1) % h.length]) % (i + 1);
    [id[i], id[j]] = [id[j], id[i]];
  }
  return id;
}

/** Оқушы көретін ретпен: options ауыстырылған, correctAnswer жаңа реттегі индекс. */
export function viewQuestion(q: Question, seed: string): Question {
  const order = optionOrder(seed, q);
  if (order.every((v, i) => v === i)) return q;
  return { ...q, options: order.map((i) => q.options[i]), correctAnswer: order.indexOf(q.correctAnswer) };
}
