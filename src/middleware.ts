import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { getSecretKey, TEACHER_COOKIE } from "./lib/secret";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/teacher/login") return NextResponse.next();
  const token = req.cookies.get(TEACHER_COOKIE)?.value;
  let ok = false;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, getSecretKey());
      ok = payload.role === "teacher";
    } catch {
      ok = false;
    }
  }
  if (ok) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Рұқсат жоқ. Қайта кіріңіз." }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/teacher/login";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/teacher/:path*", "/api/teacher/:path*"] };
