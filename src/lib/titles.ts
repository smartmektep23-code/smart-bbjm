import { VARIANT_TITLES, VARIANT_TITLES_RU } from "./sections";
import type { Lang } from "./types";

/** Нәтижелер кестесіне жазылатын атау (мұғалім үшін әрқашан қазақша) */
export function storedTitle(grade: number, variant: number, lang: Lang) {
  return `${grade}-сынып, ${variant}-нұсқа: ${VARIANT_TITLES[variant]}${lang === "ru" ? " (орыс тілінде)" : ""}`;
}

/** Оқушыға көрсетілетін атау */
export function displayTitle(grade: number, variant: number, lang: Lang) {
  return lang === "ru" ? `${grade} класс, вариант ${variant}: ${VARIANT_TITLES_RU[variant]}` : storedTitle(grade, variant, "kk");
}
