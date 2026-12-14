import { NextResponse } from "next/server";
import { safeRoute } from "@/lib/http";
import { clearTeacherSession } from "@/lib/auth";

export const maxDuration = 60;

export const POST = safeRoute(async () => {
  await clearTeacherSession();
  return NextResponse.json({ ok: true });
});
