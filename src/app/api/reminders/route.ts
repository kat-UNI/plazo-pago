import { NextResponse } from "next/server";
import { prisma, Prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/getUser";
import { buildReminderEmail5DaysHtml, sendTransactionalEmail } from "@/lib/email";

function buildReminderEmail1DayHtml(data: {
  userName: string;
  entityName: string;
  amount: number;
  dueDate: string;
  payUrl: string;
}): string {
  return buildReminderEmail5DaysHtml(data).replace("Tu deuda vence en 5 días", "Tu deuda vence en 1 día");
}

const REMINDER_ACTIONS = ["DEBT_REMINDER_EMAIL", "DEBT_REMINDER_SMS"];

function daysUntil(date: Date) {
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dueUtc = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.round((dueUtc - todayUtc) / 86400000);
}

function formatDateEs(iso: Date | string) {
  return new Date(iso).toLocaleDateString("es-PE", { timeZone: "UTC" });
}

function smsMessage(entityName: string, amount: number) {
  return `PlazoPago: mañana vence tu deuda con ${entityName} (S/ ${amount.toFixed(2)}). Paga en plazopago.pe`;
}

export async function GET() {
  const user = await getRequestUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const logWhere: Prisma.AuditLogWhereInput = {
    action: { in: REMINDER_ACTIONS },
    ...(user.role === "ADMIN" ? {} : { userId: user.userId }),
  };

  const debtScope: Prisma.DebtWhereInput = {
    status: { not: "PAID" },
    ...(user.role === "ADMIN"
      ? user.municipalityId
        ? { municipalityId: user.municipalityId }
        : {}
      : { userId: user.userId }),
  };

  const [rawLogs, debts] = await Promise.all([
    prisma.auditLog.findMany({
      where: logWhere,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { user: { select: { id: true, fullName: true, dniRuc: true } } },
    }),
    prisma.debt.findMany({
      where: debtScope,
      include: { entity: { select: { name: true } } },
      orderBy: { dueDate: "asc" },
    }),
  ]);

  const logs = rawLogs.filter((l) => {
    const m = l.metadata as { testRun?: boolean } | null;
    return !m?.testRun;
  }).slice(0, 50);

  const upcomingDebts = debts
    .map((d) => {
      const days = daysUntil(d.dueDate);
      return {
        id: d.id,
        entity: d.entity.name,
        description: d.description,
        amount: Number(d.amount),
        dueDate: d.dueDate.toISOString().slice(0, 10),
        daysUntil: days,
      };
    })
    .filter((d) => d.daysUntil >= 0 && d.daysUntil <= 5);

  return NextResponse.json({ logs, upcomingDebts });
}

export async function POST(req: Request) {
  try {
    const user = await getRequestUser();
    if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    let body: { simulate?: boolean } = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }
    const simulate = Boolean(body?.simulate);

    const debtWhere: Prisma.DebtWhereInput = {
      status: { not: "PAID" },
      ...(user.role === "ADMIN"
        ? user.municipalityId
          ? { municipalityId: user.municipalityId }
          : {}
        : { userId: user.userId }),
    };

    const debts = await prisma.debt.findMany({
      where: debtWhere,
      include: {
        entity: true,
        user: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { dueDate: "asc" },
    });

    const reminderPrefs = await prisma.reminderPreference.findMany({
      where: { userId: { in: Array.from(new Set(debts.map((d) => d.user.id))) } },
    });
    const prefByUser = new Map(reminderPrefs.map((p) => [p.userId, p]));

    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");

    type Attempt = {
      channel: "email" | "sms";
      reminderType: "5_DAYS" | "1_DAY";
      debtId: string;
      entity: string;
      amount: number;
      dueDate: string;
      status: string;
      sentAt: string;
      detail: string;
      provider?: string;
      previewUrl?: string | null;
    };

    const attempts: Attempt[] = [];

    let existingKeys = new Set<string>();
    if (!simulate) {
      const existing = await prisma.auditLog.findMany({
        where: { action: { in: REMINDER_ACTIONS } },
        select: { metadata: true },
      });
      existingKeys = new Set(
        existing
          .map((l) => {
            const m = l.metadata as { debtId?: string; reminderType?: string; channel?: string; status?: string } | null;
            if (!m?.debtId || !m.reminderType || !m.channel) return null;
            if (m.status === "failed") return null;
            return `${m.debtId}|${m.reminderType}|${m.channel}`;
          })
          .filter((x): x is string => Boolean(x))
      );
    }

    for (const debt of debts) {
      const dueStr = debt.dueDate.toISOString().slice(0, 10);
      const days = daysUntil(debt.dueDate);
      const dueIn5Window = days >= 0 && days <= 5;
      const dueIn1Window = days >= 0 && days <= 1;

      const pref = prefByUser.get(debt.user.id);
      const channel = pref?.channel ?? "EMAIL";
      const consent = pref ? pref.consent : true;
      const notify5Days = pref ? pref.notify5Days : true;
      const notify1Day = pref ? pref.notify1Day : true;
      const wantsEmail = channel === "EMAIL" || channel === "BOTH";
      const wantsSms = (channel === "SMS" || channel === "BOTH") && Boolean(pref?.phone);
      if (!consent || (!notify5Days && !notify1Day) || (!wantsEmail && !wantsSms)) continue;

      const milestones: Array<{ type: "5_DAYS" | "1_DAY"; subject: string }> = [];
      if (notify5Days && (simulate || dueIn5Window)) milestones.push({ type: "5_DAYS", subject: "Tu deuda vence en 5 días" });
      if (notify1Day && (simulate || dueIn1Window)) milestones.push({ type: "1_DAY", subject: "Tu deuda vence en 1 día" });
      if (milestones.length === 0) continue;

      const amount = Number(debt.amount);
      const entityName = debt.entity.name;
      const userName = debt.user.fullName || "Contribuyente";
      const dueLabel = formatDateEs(debt.dueDate);
      const payUrl = `${baseUrl}/pagar/${debt.id}`;

      for (const ms of milestones) {
        const emailKey = `${debt.id}|${ms.type}|email`;
        const smsKey = `${debt.id}|${ms.type}|sms`;

        if (wantsEmail && (simulate || !existingKeys.has(emailKey))) {
          const html = ms.type === "1_DAY"
            ? buildReminderEmail1DayHtml({ userName, entityName, amount, dueDate: dueLabel, payUrl })
            : buildReminderEmail5DaysHtml({ userName, entityName, amount, dueDate: dueLabel, payUrl });
          let status = "failed";
          let provider = "none";
          let sentAt = new Date().toISOString();
          let detail = "No se pudo enviar el correo";
          let previewUrl: string | null = null;
          try {
            const result = await sendTransactionalEmail({
              to: debt.user.email,
              toName: debt.user.fullName,
              subject: ms.subject,
              html,
            });
            provider = result.provider;
            sentAt = result.sentAt || sentAt;
            status = result.status === "sent" ? "sent" : result.status === "preview" ? "preview" : "failed";
            previewUrl = result.previewUrl ?? null;
            detail =
              result.status === "sent"
                ? `Correo enviado (${result.provider})`
                : result.status === "preview"
                  ? `Correo en vista previa (${result.provider})`
                  : result.error || "No se pudo enviar el correo";
            console.log("[PlazoPago] Debt reminder email", { debtId: debt.id, reminderType: ms.type, status, provider, sentAt, to: debt.user.email, simulate, amount, dueDate: dueStr });
          } catch (e) {
            detail = e instanceof Error ? e.message : "Error al enviar correo";
            console.error("[PlazoPago] Debt reminder email error", e);
          }

          if (!simulate) {
            await prisma.auditLog.create({
              data: {
                userId: user.userId,
                action: "DEBT_REMINDER_EMAIL",
                metadata: {
                  channel: "email",
                  reminderType: ms.type,
                  debtId: debt.id,
                  entity: entityName,
                  amount,
                  dueDate: dueStr,
                  status,
                  provider,
                  sentAt,
                  to: debt.user.email,
                  subject: ms.subject,
                  testRun: false,
                  previewUrl,
                } as Prisma.InputJsonValue,
              },
            });
          }

          attempts.push({
            channel: "email",
            reminderType: ms.type,
            debtId: debt.id,
            entity: entityName,
            amount,
            dueDate: dueStr,
            status,
            sentAt,
            detail,
            provider,
            previewUrl,
          });
        }

        if (wantsSms && (simulate || !existingKeys.has(smsKey))) {
          const message = ms.type === "1_DAY"
            ? smsMessage(entityName, amount)
            : `PlazoPago: en 5 días vence tu deuda con ${entityName} (S/ ${amount.toFixed(2)}). Paga en plazopago.pe`;
          const sentAt = new Date().toISOString();
          const status = "simulated";
          const smsTo = pref?.phone ?? "";
          console.log("[PlazoPago] Debt reminder SMS (simulated)", { debtId: debt.id, reminderType: ms.type, to: smsTo, message, sentAt, simulate, amount, dueDate: dueStr });

          if (!simulate) {
            await prisma.auditLog.create({
              data: {
                userId: user.userId,
                action: "DEBT_REMINDER_SMS",
                metadata: {
                  channel: "sms",
                  reminderType: ms.type,
                  debtId: debt.id,
                  entity: entityName,
                  amount,
                  dueDate: dueStr,
                  status,
                  sentAt,
                  message,
                  to: smsTo,
                  testRun: false,
                } as Prisma.InputJsonValue,
              },
            });
          }

          attempts.push({
            channel: "sms",
            reminderType: ms.type,
            debtId: debt.id,
            entity: entityName,
            amount,
            dueDate: dueStr,
            status,
            sentAt,
            detail: "SMS simulado registrado",
            provider: "sms-simulado",
          });
        }
      }

      if (simulate && attempts.length >= 12) break;
    }

    return NextResponse.json({
      ok: true,
      simulate,
      processedDebts: debts.length,
      attempts,
      message:
        attempts.length === 0
          ? "No hay deudas pendientes/vigentes que cumplan 5 o 1 día antes, o ya se enviaron sus recordatorios."
          : simulate
            ? `Simulación completada: ${attempts.length} recordatorio(s) (no se guardaron en el registro).`
            : `Se registraron ${attempts.length} recordatorio(s).`,
    });
  } catch (e) {
    console.error("[PlazoPago] Reminders route error", e);
    return NextResponse.json(
      { error: "Error interno del servidor", detail: e instanceof Error ? e.message : String(e) },
      { status: 500 }
    );
  }
}
