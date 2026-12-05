import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { comparePassword, setAuthCookie, signToken } from "@/lib/auth";
import { loginSchema } from "@/lib/validators";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Datos inválidos" }, { status: 400 });
    }
    const { dniRuc, password } = parsed.data;

    const user = await prisma.user.findUnique({ where: { dniRuc } });
    if (!user) {
      return NextResponse.json({ error: "Credenciales inválidas" }, { status: 401 });
    }

    let currentUser = user;
    if (currentUser.lockedUntil && currentUser.lockedUntil <= new Date()) {
      currentUser = await prisma.user.update({
        where: { id: currentUser.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    if (currentUser.lockedUntil && currentUser.lockedUntil > new Date()) {
      return NextResponse.json(
        {
          error: "Cuenta bloqueada. Superaste 3 intentos fallidos.",
          locked: true,
          lockedUntil: currentUser.lockedUntil.toISOString(),
          attempts: 3,
        },
        { status: 423 }
      );
    }

    const ok = await comparePassword(password, currentUser.passwordHash);
    if (!ok) {
      const attempts = currentUser.failedLoginAttempts + 1;
      const lock = attempts >= 3 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await prisma.user.update({
        where: { id: currentUser.id },
        data: { failedLoginAttempts: attempts, lockedUntil: lock },
      });
      await prisma.auditLog.create({
        data: { userId: currentUser.id, action: "LOGIN_FAILED", ip: req.headers.get("x-forwarded-for") || "", userAgent: req.headers.get("user-agent") || "" },
      });
      if (lock) {
        return NextResponse.json(
          {
            error: "Cuenta bloqueada. Superaste 3 intentos fallidos.",
            locked: true,
            lockedUntil: lock.toISOString(),
            attempts: 3,
          },
          { status: 423 }
        );
      }
      return NextResponse.json(
        { error: "Credenciales inválidas", attempts, attemptsLeft: Math.max(0, 3 - attempts) },
        { status: 401 }
      );
    }

    await prisma.user.update({
      where: { id: currentUser.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });

    const token = signToken({ userId: currentUser.id, role: currentUser.role as "CITIZEN" | "ADMIN", municipalityId: currentUser.municipalityId, sessionVersion: currentUser.sessionVersion });
    await setAuthCookie(token);

    await prisma.auditLog.create({
      data: { userId: currentUser.id, action: "LOGIN_SUCCESS", ip: req.headers.get("x-forwarded-for") || "", userAgent: req.headers.get("user-agent") || "" },
    });

    return NextResponse.json({ user: { id: currentUser.id, dniRuc: currentUser.dniRuc, fullName: currentUser.fullName, email: currentUser.email, role: currentUser.role } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
