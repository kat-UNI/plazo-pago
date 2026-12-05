import nodemailer from "nodemailer";
import { Resend } from "resend";

export type EmailSendResult = {
  ok: boolean;
  provider: "brevo" | "smtp" | "resend" | "ethereal" | "none";
  status: "sent" | "preview" | "failed";
  messageId?: string | null;
  previewUrl?: string | null;
  error?: string | null;
  sentAt: string;
};

type EmailAttachment = {
  filename: string;
  content: Buffer | string;
  contentType?: string;
};

type SendEmailInput = {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  from?: string;
  attachments?: EmailAttachment[];
};

function parseFromAddress(value: string, fallbackEmail: string) {
  const match = value.match(/^(.*?)\s*<([^>]+)>$/);
  if (match) {
    return { name: match[1].trim() || "PlazoPago", email: match[2].trim() };
  }
  return { name: "PlazoPago", email: value.trim() || fallbackEmail };
}

function escapeHtml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildPaymentConfirmationHtml(data: {
  userName: string;
  entityName: string;
  concept: string;
  amount: number;
  receiptCode: string;
  originalAmount?: number | null;
  discountAmount?: number | null;
  discountPercent?: number | null;
  couponCode?: string | null;
}): string {
  const userName = escapeHtml(data.userName || "Contribuyente");
  const entityName = escapeHtml(data.entityName || "-");
  const concept = escapeHtml(data.concept || data.entityName || "-");
  const amount = `S/ ${Number(data.amount || 0).toFixed(2)}`;
  const receiptCode = escapeHtml(data.receiptCode || "-");
  const hasDiscount = Boolean(data.couponCode && data.originalAmount != null && data.discountAmount != null);
  const discountRows = hasDiscount
    ? `
          <tr><td style="padding:8px 0;color:#64748b">Monto de la deuda:</td><td style="padding:8px 0;font-weight:600;color:#0f172a">S/ ${Number(data.originalAmount).toFixed(2)}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b">Descuento (${escapeHtml(String(data.couponCode))}):</td><td style="padding:8px 0;font-weight:600;color:#059669">- S/ ${Number(data.discountAmount).toFixed(2)}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b">Monto pagado:</td><td style="padding:8px 0;font-weight:600;color:#0f172a">${amount}</td></tr>`
    : `
          <tr><td style="padding:8px 0;color:#64748b">Monto:</td><td style="padding:8px 0;font-weight:600;color:#0f172a">${amount}</td></tr>`;
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a">
      <div style="background:#2563eb;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">
        <h1 style="margin:0;font-size:22px;line-height:1.3">¡Tu pago fue exitoso!</h1>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:22px;border-radius:0 0 12px 12px;background:#ffffff">
        <p style="margin:0 0 16px;font-size:15px">Hola ${userName}, registramos tu pago:</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px">
          <tr><td style="padding:8px 0;color:#64748b;width:40%">Entidad:</td><td style="padding:8px 0;font-weight:600;color:#0f172a">${entityName}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b">Concepto:</td><td style="padding:8px 0;font-weight:600;color:#0f172a">${concept}</td></tr>${discountRows}
          <tr><td style="padding:8px 0;color:#64748b">N.º de operación:</td><td style="padding:8px 0;font-weight:600;color:#0f172a">${receiptCode}</td></tr>
        </table>
        <p style="margin:20px 0 0;font-size:12px;color:#64748b">Este correo no incluye datos de tu tarjeta.</p>
      </div>
    </div>
  `;
}

export function buildReminderEmail5DaysHtml(data: {
  userName: string;
  entityName: string;
  amount: number;
  dueDate: string;
  payUrl: string;
}): string {
  const userName = escapeHtml(data.userName || "Contribuyente");
  const entityName = escapeHtml(data.entityName || "-");
  const amount = `S/ ${Number(data.amount || 0).toFixed(2)}`;
  const dueDate = escapeHtml(data.dueDate || "-");
  const payUrl = escapeHtml(data.payUrl || "#");
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a">
      <div style="background:#2563eb;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">
        <h1 style="margin:0;font-size:22px;line-height:1.3">Tu deuda vence en 5 días</h1>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:22px;border-radius:0 0 12px 12px;background:#ffffff">
        <p style="margin:0 0 16px;font-size:15px">Hola ${userName},</p>
        <p style="margin:0 0 16px;font-size:15px">Te recordamos que tienes una deuda próxima a vencer:</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px">
          <tr><td style="padding:8px 0;color:#64748b;width:40%">Entidad:</td><td style="padding:8px 0;font-weight:600;color:#0f172a">${entityName}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b">Monto:</td><td style="padding:8px 0;font-weight:600;color:#0f172a">${amount}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b">Fecha de vencimiento:</td><td style="padding:8px 0;font-weight:600;color:#0f172a">${dueDate}</td></tr>
        </table>
        <div style="margin:22px 0 0">
          <a href="${payUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;font-size:14px">Pagar ahora</a>
        </div>
      </div>
    </div>
  `;
}

export function buildPasswordChangedEmailHtml(data: { userName: string }): string {
  const userName = escapeHtml(data.userName || "Contribuyente");
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a">
      <div style="background:#2563eb;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">
        <h1 style="margin:0;font-size:22px;line-height:1.3">Contraseña actualizada</h1>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:22px;border-radius:0 0 12px 12px;background:#ffffff">
        <p style="margin:0 0 16px;font-size:15px">Hola ${userName},</p>
        <p style="margin:0 0 16px;font-size:15px">Te confirmamos que la contraseña de tu cuenta en PlazoPago fue cambiada correctamente.</p>
        <p style="margin:0;font-size:14px;color:#64748b">Si no realizaste este cambio, comunícate de inmediato con soporte o tu municipalidad.</p>
      </div>
    </div>
  `;
}

export function buildReceiptAttachedEmailHtml(data: { userName: string }): string {
  const userName = escapeHtml(data.userName || "Contribuyente");
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a">
      <div style="background:#2563eb;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">
        <h1 style="margin:0;font-size:22px;line-height:1.3">Constancia de pago</h1>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:22px;border-radius:0 0 12px 12px;background:#ffffff">
        <p style="margin:0;font-size:15px">Hola ${userName}, adjuntamos tu constancia del pago realizado.</p>
      </div>
    </div>
  `;
}

export function buildAutoDebitCancelledEmailHtml(data: { userName: string }): string {
  const userName = escapeHtml(data.userName || "Contribuyente");
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a">
      <div style="background:#2563eb;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">
        <h1 style="margin:0;font-size:22px;line-height:1.3">Débito automático cancelado</h1>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:22px;border-radius:0 0 12px 12px;background:#ffffff">
        <p style="margin:0 0 16px;font-size:15px">Hola ${userName},</p>
        <p style="margin:0 0 16px;font-size:15px">Te informamos que el débito automático de tu plan de fraccionamiento fue cancelado.</p>
        <p style="margin:0;font-size:14px;color:#64748b">Las cuotas ya cobradas no se ven afectadas. Las cuotas pendientes deberás pagarlas de forma manual.</p>
      </div>
    </div>
  `;
}

export async function sendTransactionalEmail(input: SendEmailInput): Promise<EmailSendResult> {
  const sentAt = new Date().toISOString();
  const { to, toName, subject, html, attachments } = input;
  const configuredFrom = process.env.BREVO_FROM || process.env.SMTP_FROM || "PlazoPago <no-responder@plazopago.pe>";
  const from = input.from || configuredFrom;

  const brevoKey = process.env.BREVO_API_KEY;
  const resendKey = process.env.RESEND_API_KEY;
  const toBase64 = (c: Buffer | string) => (typeof c === "string" ? Buffer.from(c).toString("base64") : c.toString("base64"));

  if (brevoKey) {
    const sender = parseFromAddress(from, "no-reply@plazopago.pe");
    try {
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          accept: "application/json",
          "api-key": brevoKey,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          sender,
          to: [{ email: to, name: toName || to }],
          subject,
          htmlContent: html,
          ...(attachments?.length
            ? { attachment: attachments.map((a) => ({ content: toBase64(a.content), name: a.filename })) }
            : {}),
        }),
      });
      const payload = await response.json().catch(() => null);
      if (response.ok) {
        const messageId = payload?.messageId ? String(payload.messageId) : null;
        console.log("[PlazoPago] Brevo email sent:", messageId || payload);
        return { ok: true, provider: "brevo", status: "sent", messageId, sentAt };
      }
      console.error("[PlazoPago] Brevo error:", payload || response.status);
      if (!process.env.SMTP_HOST && !resendKey) {
        const error = payload?.message || `Brevo HTTP ${response.status}`;
        return { ok: false, provider: "brevo", status: "failed", error, sentAt };
      }
    } catch (err) {
      console.error("[PlazoPago] Brevo error:", err);
      if (!process.env.SMTP_HOST && !resendKey) {
        return { ok: false, provider: "brevo", status: "failed", error: err instanceof Error ? err.message : "Brevo error", sentAt };
      }
    }
  }

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === "true",
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      });
      const info = await transporter.sendMail({
        from,
        to,
        subject,
        html,
        ...(attachments?.length
          ? { attachments: attachments.map((a) => ({ filename: a.filename, content: a.content, contentType: a.contentType })) }
          : {}),
      });
      console.log("[PlazoPago] SMTP email sent:", info.messageId);
      return { ok: true, provider: "smtp", status: "sent", messageId: info.messageId || null, sentAt };
    } catch (error) {
      console.error("[PlazoPago] SMTP error:", error);
      if (!resendKey) {
        // fall through to ethereal
      } else {
        try {
          const resend = new Resend(resendKey);
          const result = await resend.emails.send({
            from: process.env.RESEND_FROM || process.env.SMTP_FROM || "PlazoPago <onboarding@resend.dev>",
            to,
            subject,
            html,
            ...(attachments?.length
              ? { attachments: attachments.map((a) => ({ filename: a.filename, content: toBase64(a.content) })) }
              : {}),
          });
          if (!result.error) {
            console.log("[PlazoPago] Resend email sent:", result.data?.id);
            return { ok: true, provider: "resend", status: "sent", messageId: result.data?.id || null, sentAt };
          }
          console.error("[PlazoPago] Resend error:", result.error);
        } catch (re) {
          console.error("[PlazoPago] Resend error:", re);
        }
      }
    }
  } else if (resendKey) {
    try {
      const resend = new Resend(resendKey);
      const result = await resend.emails.send({
        from: process.env.RESEND_FROM || process.env.SMTP_FROM || "PlazoPago <onboarding@resend.dev>",
        to,
        subject,
        html,
        ...(attachments?.length
          ? { attachments: attachments.map((a) => ({ filename: a.filename, content: toBase64(a.content) })) }
          : {}),
      });
      if (!result.error) {
        console.log("[PlazoPago] Resend email sent:", result.data?.id);
        return { ok: true, provider: "resend", status: "sent", messageId: result.data?.id || null, sentAt };
      }
      console.error("[PlazoPago] Resend error:", result.error);
    } catch (err) {
      console.error("[PlazoPago] Resend error:", err);
    }
  }

  try {
    const testAccount = await nodemailer.createTestAccount();
    const transporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      html,
      ...(attachments?.length
        ? { attachments: attachments.map((a) => ({ filename: a.filename, content: a.content, contentType: a.contentType })) }
        : {}),
    });
    const previewUrl = nodemailer.getTestMessageUrl(info) || null;
    if (previewUrl) console.log(`[PlazoPago] Email preview: ${previewUrl}`);
    return { ok: false, provider: "ethereal", status: "preview", messageId: info.messageId || null, previewUrl, error: null, sentAt };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "No se pudo enviar el correo";
    console.error("[PlazoPago] Email error:", err);
    return { ok: false, provider: "none", status: "failed", error: msg, sentAt };
  }
}
