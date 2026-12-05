import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/getUser";
import { comparePassword, hashPassword, setAuthCookie, signToken } from "@/lib/auth";
import { buildPasswordChangedEmailHtml, sendTransactionalEmail } from "@/lib/email";

function isStrongPassword(pw: string) {
  return pw.length >= 8 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw);
}

export async function POST(req: Request) {
  try {
    const auth = await getRequestUser();
    if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const body = await req.json().catch(() => null);
    const currentPassword = typeof body?.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";
    const confirmPassword = typeof body?.confirmPassword === "string" ? body.confirmPassword : "";

    if (!currentPassword || !newPassword || !confirmPassword) {
      return NextResponse.json({ error: "Completa todos los campos" }, { status: 400 });
    }
    if (!isStrongPassword(newPassword)) {
      return NextResponse.json({ error: "La nueva contraseña no cumple las reglas de seguridad" }, { status: 400 });
    }
    if (newPassword !== confirmPassword) {
      return NextResponse.json({ error: "Las contraseñas no coinciden" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: auth.userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        passwordHash: true,
        role: true,
        municipalityId: true,
      },
    });
    if (!user) return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });

    const ok = await comparePassword(currentPassword, user.passwordHash);
    if (!ok) {
      return NextResponse.json({ error: "La contraseña actual es incorrecta" }, { status: 400 });
    }

    const passwordHash = await hashPassword(newPassword);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        sessionVersion: { increment: 1 },
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
      select: { sessionVersion: true },
    });

    const token = signToken({
      userId: user.id,
      role: user.role as "CITIZEN" | "ADMIN",
      municipalityId: user.municipalityId,
      sessionVersion: updated.sessionVersion,
    });
    await setAuthCookie(token);

    try {
      const html = buildPasswordChangedEmailHtml({ userName: user.fullName || "Contribuyente" });
      const emailResult = await sendTransactionalEmail({
        to: user.email,
        toName: user.fullName || undefined,
        subject: "Confirmación de cambio de contraseña",
        html,
      });
      console.log("[PlazoPago] Password change confirmation email", {
        to: user.email,
        status: emailResult.status,
        provider: emailResult.provider,
      });
    } catch (emailErr) {
      console.error("[PlazoPago] Password change confirmation email error", emailErr);
    }

    return NextResponse.json({ ok: true, message: "Contraseña actualizada correctamente." });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}