import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createHash, randomBytes } from "crypto";
import { sendTransactionalEmail } from "@/lib/email";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const identifier = String(body?.identifier || body?.email || body?.dniRuc || "").trim();
    if (!identifier) {
      return NextResponse.json({ error: "Identificador requerido" }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { dniRuc: identifier }] },
    });

    if (user) {
      const raw = randomBytes(32).toString("hex");
      const hash = createHash("sha256").update(raw).digest("hex");
      await prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: hash, expiresAt: new Date(Date.now() + 15 * 60 * 1000) },
      });
      const url = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/reset-password?token=${raw}`;
      const subject = "Recuperación de contraseña - PlazoPago";
      const html = `
        <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px">
          <h2 style="color:#1e3a8a">PlazoPago</h2>
          <p>Hola ${user.fullName},</p>
          <p>Recibimos una solicitud para restablecer tu contraseña. Haz clic en el siguiente enlace (expira en 15 minutos):</p>
          <p><a href="${url}" style="display:inline-block;padding:10px 16px;background:#2563eb;color:#fff;text-decoration:none;border-radius:8px">Restablecer contraseña</a></p>
          <p style="font-size:12px;color:#64748b">Si no solicitaste este cambio, ignora este correo.</p>
        </div>
      `;

      const result = await sendTransactionalEmail({
        to: user.email,
        toName: user.fullName,
        subject,
        html,
      });
      const previewUrl = result.previewUrl ?? null;
      const emailError = result.status === "failed" ? (result.error ?? "No se pudo enviar el correo") : null;
      if (result.status === "preview") {
        console.log(`[PlazoPago] Password reset link for ${user.email}: ${url}`);
        if (previewUrl) console.log(`[PlazoPago] Email preview: ${previewUrl}`);
      }

      if (process.env.NODE_ENV !== "production" && (previewUrl || emailError)) {
        return NextResponse.json({
          ok: true,
          message: "Si el usuario existe, se ha enviado un correo con el enlace de recuperación.",
          previewUrl,
          emailError,
        });
      }
    }

    return NextResponse.json({ ok: true, message: "Si el usuario existe, se ha enviado un correo con el enlace de recuperación." });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
