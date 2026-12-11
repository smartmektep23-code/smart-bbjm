/** Edge және Node орталарында ортақ қолданылады */
export function getSecretKey(): Uint8Array {
  const s = process.env.APP_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("APP_SECRET орнатылмаған немесе 32 таңбадан қысқа.");
    }
    return new TextEncoder().encode("dev-only-insecure-secret-change-me-0123456789");
  }
  return new TextEncoder().encode(s);
}

export const TEACHER_COOKIE = "sbjm_teacher";
