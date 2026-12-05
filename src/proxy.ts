import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_PATHS = ["/login", "/register", "/validar", "/api/auth/login", "/api/auth/register", "/api/auth/logout", "/api/auth/forgot-password", "/api/auth/reset-password", "/api/lookup", "/api/validate"];

export default function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
  const token = req.cookies.get("plazopago_token")?.value;
  const hasToken = Boolean(token);

  let role: string | null = null;
  if (token) {
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      role = payload?.role ?? null;
    } catch {
      role = null;
    }
  }
  const homePath = role === "ADMIN" ? "/admin" : "/debts";

  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/debts") ||
    pathname.startsWith("/pagar") ||
    pathname.startsWith("/constancia") ||
    pathname.startsWith("/payments") ||
    pathname.startsWith("/installments") ||
    pathname.startsWith("/audit") ||
    pathname.startsWith("/admin")
  ) {
    if (!hasToken) {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      return NextResponse.redirect(url);
    }
  }

  if (pathname.startsWith("/api/") && !isPublic) {
    if (!hasToken) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
  }

  if (pathname === "/" || pathname.startsWith("/dashboard")) {
    const url = req.nextUrl.clone();
    url.pathname = homePath;
    return NextResponse.redirect(url);
  }

  if ((pathname === "/login" || pathname === "/register") && hasToken) {
    const url = req.nextUrl.clone();
    url.pathname = homePath;
    return NextResponse.redirect(url);
  }

  if (pathname.startsWith("/debts") && role === "ADMIN") {
    const url = req.nextUrl.clone();
    url.pathname = "/admin";
    return NextResponse.redirect(url);
  }

  if ((pathname.startsWith("/audit") || pathname.startsWith("/admin")) && role && role !== "ADMIN") {
    const url = req.nextUrl.clone();
    url.pathname = "/acceso-denegado";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons|manifest.json|sw.js).*)"],
};
