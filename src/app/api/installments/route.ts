import { NextResponse } from "next/server";
import { prisma, Prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/getUser";
import { installmentAutoDebitSchema, installmentSchema } from "@/lib/validators";
import { nextPending, parsePlan, round2, type CuotaState } from "@/lib/installments";
import { buildAutoDebitCancelledEmailHtml, sendTransactionalEmail } from "@/lib/email";

export async function GET() {
  const user = await getRequestUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const where = user.role === "ADMIN" ? {} : { userId: user.userId };
  const installments = await prisma.installment.findMany({
    where,
    include: {
      debt: { include: { entity: true } },
      user: { select: { id: true, fullName: true, dniRuc: true } },
      payments: { orderBy: { createdAt: "asc" } },
      autoDebitCard: { select: { id: true, brand: true, last4: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const data = installments.map((inst) => {
    const plan = parsePlan(inst.plan);
    const paidByCuota = new Map(
      inst.payments
        .filter((p) => p.cuotaNumber !== null)
        .map((p) => [p.cuotaNumber as number, p]),
    );
    const paidAmount = round2(inst.payments.reduce((sum, p) => sum + Number(p.amount), 0));
    const remaining = Math.max(0, round2(Number(inst.debt.amount) - paidAmount));
    const completed = inst.status === "COMPLETED";

    const cuotas: CuotaState[] = plan.map((cuota) => {
      const pago = paidByCuota.get(cuota.cuota);
      return {
        ...cuota,
        paid: completed || Boolean(pago),
        paidAt: pago?.createdAt.toISOString() ?? null,
        receiptCode: pago?.receiptCode ?? null,
      };
    });

    const pending = completed ? null : nextPending(plan, [...paidByCuota.keys()]);

    return {
      id: inst.id,
      debtId: inst.debtId,
      status: inst.status,
      createdAt: inst.createdAt,
      updatedAt: inst.updatedAt,
      debt: inst.debt,
      user: inst.user,
      plan: cuotas,
      cuotas,
      cuotaCount: plan.length,
      paidAmount,
      remaining,
      nextCuota: pending,
      autoDebitEnabled: inst.autoDebitEnabled,
      autoDebitCardId: inst.autoDebitCardId,
      autoDebitCard: inst.autoDebitCard,
    };
  });

  return NextResponse.json({ installments: data });
}

export async function POST(req: Request) {
  const user = await getRequestUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  try {
    const body = await req.json();
    const parsed = installmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Datos inválidos" }, { status: 400 });
    }
    const { debtId, months } = parsed.data;

    const debt = await prisma.debt.findUnique({
      where: { id: debtId },
      include: { payments: { select: { amount: true } } },
    });
    if (!debt) return NextResponse.json({ error: "Deuda no encontrada" }, { status: 404 });
    if (user.role !== "ADMIN" && debt.userId !== user.userId) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }
    if (debt.status === "PAID") {
      return NextResponse.json({ error: "La deuda ya está pagada" }, { status: 400 });
    }

    const existing = await prisma.installment.findFirst({ where: { debtId: debt.id, status: "ACTIVE" } });
    if (existing) {
      return NextResponse.json({ error: "Ya existe un plan de fraccionamiento activo para esta deuda" }, { status: 400 });
    }

    const paidTotal = debt.payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const total = round2(Number(debt.amount) - paidTotal);
    if (total <= 0) {
      return NextResponse.json({ error: "La deuda ya está pagada" }, { status: 400 });
    }
    const monthly = Math.round((total / months) * 100) / 100;
    const plan: { cuota: number; monto: number; vencimiento: string }[] = [];
    const now = new Date();
    for (let i = 1; i <= months; i++) {
      const d = new Date(now);
      d.setMonth(d.getMonth() + i);
      const monto = i === months ? Math.round((total - monthly * (months - 1)) * 100) / 100 : monthly;
      plan.push({ cuota: i, monto, vencimiento: d.toISOString().slice(0, 10) });
    }

    const installment = await prisma.$transaction(async (tx) => {
      const inst = await tx.installment.create({
        data: { userId: debt.userId, debtId: debt.id, plan: plan as Prisma.InputJsonValue, status: "ACTIVE" },
      });
      await tx.debt.update({ where: { id: debt.id }, data: { status: "INSTALLMENT" } });
      await tx.auditLog.create({
        data: { userId: user.userId, action: "INSTALLMENT_PLAN", metadata: { debtId: debt.id, months } as Prisma.InputJsonValue },
      });
      return inst;
    });

    return NextResponse.json({ installment, plan });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const user = await getRequestUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  try {
    const body = await req.json();
    const parsed = installmentAutoDebitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Datos inválidos" }, { status: 400 });
    }
    const { installmentId, enabled, cardId, simulate } = parsed.data;

    const installment = await prisma.installment.findUnique({
      where: { id: installmentId },
      include: {
        autoDebitCard: { select: { id: true, brand: true, last4: true } },
        payments: { select: { cuotaNumber: true } },
        user: { select: { email: true, fullName: true } },
      },
    });
    if (!installment) return NextResponse.json({ error: "Plan no encontrado" }, { status: 404 });
    if (user.role !== "ADMIN" && installment.userId !== user.userId) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    let nextCardId: string | null = null;
    if (enabled) {
      nextCardId = cardId ?? installment.autoDebitCardId;
      if (!nextCardId) return NextResponse.json({ error: "Selecciona una tarjeta asociada" }, { status: 400 });
      const card = await prisma.savedCard.findFirst({
        where: { id: nextCardId, userId: installment.userId },
        select: { id: true, brand: true, last4: true },
      });
      if (!card) return NextResponse.json({ error: "Tarjeta no encontrada" }, { status: 404 });
    }

    const updated = await prisma.installment.update({
      where: { id: installment.id },
      data: { autoDebitEnabled: enabled, autoDebitCardId: enabled ? nextCardId : null },
      include: { autoDebitCard: { select: { id: true, brand: true, last4: true } } },
    });

    const action = enabled
      ? installment.autoDebitEnabled
        ? "AUTODEBIT_CARD_CHANGED"
        : "AUTODEBIT_ENABLED"
      : "AUTODEBIT_DISABLED";

    const pending = nextPending(parsePlan(installment.plan), installment.payments
      .map((p) => p.cuotaNumber)
      .filter((n): n is number => n !== null));

    const notification = enabled
      ? `Débito automático ${action === "AUTODEBIT_CARD_CHANGED" ? "actualizado" : "activado"} con ${updated.autoDebitCard?.brand === "MASTERCARD" ? "Mastercard" : "Visa"} •••• ${updated.autoDebitCard?.last4 || ""}.`
      : "Débito automático cancelado. Las cuotas pendientes quedarán en cobro manual y te avisaremos por correo.";
    const simulated = simulate && enabled && pending
      ? {
          message: `Simulación de cobro programado: la cuota ${pending.cuota} por S/ ${pending.monto.toFixed(2)} se ejecutará el día ${pending.vencimiento} a primera hora.`,
          cuota: pending.cuota,
          vencimiento: pending.vencimiento,
          monto: pending.monto,
        }
      : null;

    await prisma.auditLog.create({
      data: {
        userId: user.userId,
        action,
        metadata: {
          installmentId: installment.id,
          enabled,
          cardId: updated.autoDebitCardId,
          cardLast4: updated.autoDebitCard?.last4 ?? null,
          simulated: Boolean(simulated),
          cuota: pending?.cuota ?? null,
        } as Prisma.InputJsonValue,
      },
    });

    if (action === "AUTODEBIT_DISABLED") {
      const to = installment.user?.email || "";
      const toName = installment.user?.fullName || "Contribuyente";
      const subject = "Débito automático cancelado";
      let emailResult: Awaited<ReturnType<typeof sendTransactionalEmail>> = {
        ok: false,
        provider: "none",
        status: "failed",
        error: "Correo de destinatario no disponible",
        sentAt: new Date().toISOString(),
      };
      try {
        if (to) {
          emailResult = await sendTransactionalEmail({
            to,
            toName,
            subject,
            html: buildAutoDebitCancelledEmailHtml({ userName: toName }),
            from: process.env.BREVO_FROM || process.env.SMTP_FROM || "PlazoPago <no-responder@plazopago.pe>",
          });
        }
      } catch (emailErr) {
        emailResult = {
          ok: false,
          provider: "none",
          status: "failed",
          error: emailErr instanceof Error ? emailErr.message : "Error enviando correo",
          sentAt: new Date().toISOString(),
        };
      }
      const emailStatus = emailResult.ok ? "sent" : emailResult.status;
      console.log("[PlazoPago] Auto-debit cancellation email", {
        to,
        subject,
        sentAt: emailResult.sentAt,
        status: emailStatus,
        provider: emailResult.provider,
        error: emailResult.error ?? null,
      });
      await prisma.auditLog.create({
        data: {
          userId: installment.userId,
          action: "AUTODEBIT_CANCELLATION_EMAIL",
          metadata: {
            installmentId: installment.id,
            to,
            subject,
            status: emailStatus,
            provider: emailResult.provider,
            sentAt: emailResult.sentAt,
            error: emailResult.error ?? null,
            messageId: emailResult.messageId ?? null,
            previewUrl: emailResult.previewUrl ?? null,
          } as Prisma.InputJsonValue,
        },
      }).catch((logErr) => console.error("[PlazoPago] Notification log error:", logErr));
    }

    return NextResponse.json({
      installment: {
        id: updated.id,
        autoDebitEnabled: updated.autoDebitEnabled,
        autoDebitCardId: updated.autoDebitCardId,
        autoDebitCard: updated.autoDebitCard,
      },
      notification,
      simulated,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
