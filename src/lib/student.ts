import { createHash } from "crypto";

export function normalizeName(n: string) {
  return n.trim().replace(/\s+/g, " ");
}

export const NAME_RE = /^[A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі'’\- ]{5,80}$/;
export const CODE_RE = /^[A-Za-z0-9]{3,12}$/;

/** Аты-жөні + сынып + оқушы коды бойынша тұрақты ID: бір оқушы әр кіргенде бірдей ID алады */
export function deriveStudentId(name: string, className: string, code: string) {
  const h = createHash("sha256")
    .update(`${normalizeName(name).toLowerCase()}|${className}|${code.toUpperCase()}`)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
  return `S-${h}`;
}
