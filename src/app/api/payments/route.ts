import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { prisma, Prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/getUser";
import { paymentSchema } from "@/lib/validators";
import type { PlanCuota } from "@/lib/installments";
import { buildPaymentConfirmationHtml, buildReceiptAttachedEmailHtml, sendTransactionalEmail } from "@/lib/email";
import { buildReceiptPdfDocument, receiptFileName } from "@/lib/receiptPdf";

function generateReceiptCode(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `PP-${ts}-${rnd}`;
}

export async function GET() {
  const user = await getRequestUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  if (user.role === "ADMIN") {
    const payments = await prisma.payment.findMany({
      include: {
        user: { select: { id: true, fullName: true, dniRuc: true } },
        debt: { include: { entity: true } },
        installment: { select: { plan: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return NextResponse.json({ payments });
  }

  const payments = await prisma.payment.findMany({
    where: { userId: user.userId },
    include: {
      user: { select: { id: true, fullName: true, dniRuc: true } },
      debt: { include: { entity: true } },
      installment: { select: { plan: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ payments });
}

export async function POST(req: Request) {
  const user = await getRequestUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  try {
    const body = await req.json();
    const parsed = paymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Datos inválidos" }, { status: 400 });
    }
    const { debtId, method, mode = "TOTAL", cuotaNumber, cardLast4, savedCardId, saveCard, couponCode, sendReceiptEmail } = parsed.data;

    let selectedCard = null;
    if (savedCardId) {
      selectedCard = await prisma.savedCard.findFirst({ where: { id: savedCardId, userId: user.userId } });
      if (!selectedCard) {
        return NextResponse.json({ error: "Tarjeta guardada no encontrada" }, { status: 404 });
      }
    }

    const debt = await prisma.debt.findUnique({
      where: { id: debtId },
      include: {
        entity: true,
        user: { select: { id: true, fullName: true, email: true, dniRuc: true } },
        payments: { select: { amount: true, cuotaNumber: true } },
        installments: {
          where: { status: "ACTIVE" },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
    if (!debt) return NextResponse.json({ error: "Deuda no encontrada" }, { status: 404 });

    // IDOR: citizen can only pay own debts
    if (user.role !== "ADMIN" && debt.userId !== user.userId) {
      await prisma.auditLog.create({
        data: { userId: user.userId, action: "UNAUTHORIZED_ACCESS", ip: req.headers.get("x-forwarded-for") || "", userAgent: req.headers.get("user-agent") || "", metadata: { debtId } as Prisma.InputJsonValue },
      }).catch(() => {});
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }
    if (debt.status === "PAID") {
      return NextResponse.json({ error: "La deuda ya está pagada" }, { status: 400 });
    }

    const paymentCardLast4 = selectedCard?.last4 ?? cardLast4;
    if (method === "CARD" && paymentCardLast4 === "0000") {
      await prisma.auditLog.create({
        data: {
          userId: user.userId,
          action: "PAYMENT_REJECTED",
          ip: req.headers.get("x-forwarded-for") || "",
          userAgent: req.headers.get("user-agent") || "",
          metadata: { debtId, reason: "Fondos insuficientes" } as Prisma.InputJsonValue,
        },
      }).catch(() => {});
      return NextResponse.json({ error: "Fondos insuficientes", rejected: true }, { status: 402 });
    }

    const total = Number(debt.amount);
    const paidTotal = debt.payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const remaining = Math.round((total - paidTotal) * 100) / 100;
    if (remaining <= 0) {
      return NextResponse.json({ error: "La deuda ya está pagada" }, { status: 400 });
    }

    const active = debt.installments[0] ?? null;
    const plan = active ? (active.plan as unknown as PlanCuota[]) : [];
    const paidCuotas = new Set(
      debt.payments.map((p) => p.cuotaNumber).filter((n): n is number => n !== null),
    );

    const couponRates: Record<string, number> = { PRONTO10: 10, PRONTO5: 5 };
    const normalizedCoupon = couponCode ? String(couponCode).trim().toUpperCase() : null;
    let discountPercent = 0;
    if (normalizedCoupon) {
      if (!(normalizedCoupon in couponRates)) {
        return NextResponse.json({ error: "Cupón inválido o expirado" }, { status: 400 });
      }
      if (mode === "CUOTA") {
        return NextResponse.json({ error: "El cupón aplica solo al pago total de la deuda" }, { status: 400 });
      }
      const priorPayments = await prisma.auditLog.findMany({
        where: { action: "PAYMENT", userId: debt.userId },
        select: { metadata: true },
      });
      const couponUsed = priorPayments.some((log) => {
        const m = log.metadata as Record<string, unknown> | null;
        return m?.debtId === debtId && typeof m.couponCode === "string" && m.couponCode.length > 0;
      });
      if (couponUsed) {
        return NextResponse.json({ error: "Solo se permite un cupón por deuda" }, { status: 400 });
      }
      discountPercent = couponRates[normalizedCoupon];
    }

    let amount = remaining;
    let payCuota: number | null = null;
    let settledAmount = remaining;
    let originalAmount: number | null = null;
    let discountAmountValue: number | null = null;

    if (mode === "CUOTA") {
      if (!active) {
        return NextResponse.json({ error: "Esta deuda no tiene un plan de fraccionamiento activo" }, { status: 400 });
      }
      const next = plan
        .map((c) => c.cuota)
        .filter((n) => !paidCuotas.has(n))
        .sort((a, b) => a - b)[0];
      if (!next) {
        return NextResponse.json({ error: "Todas las cuotas ya están pagadas" }, { status: 400 });
      }
      if (cuotaNumber && cuotaNumber !== next) {
        return NextResponse.json({ error: `Debes pagar la cuota ${next} primero` }, { status: 400 });
      }
      const cuota = plan.find((c) => c.cuota === next);
      if (!cuota) {
        return NextResponse.json({ error: "Cuota no encontrada en el plan" }, { status: 400 });
      }
      amount = Math.min(Math.round(Number(cuota.monto) * 100) / 100, remaining);
      payCuota = next;
      settledAmount = amount;
    } else if (discountPercent > 0 && normalizedCoupon) {
      originalAmount = Math.round(remaining * 100) / 100;
      discountAmountValue = Math.round(originalAmount * discountPercent) / 100;
      amount = Math.max(0, Math.round((originalAmount - discountAmountValue) * 100) / 100);
      settledAmount = originalAmount;
    }

    const receiptCode = generateReceiptCode();
    const completesPlan =
      Boolean(active) &&
      (mode === "TOTAL" || (payCuota !== null && paidCuotas.size + 1 >= plan.length));

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          userId: debt.userId,
          debtId: debt.id,
          installmentId: active?.id ?? null,
          cuotaNumber: payCuota,
          amount,
          method,
          receiptCode,
        },
      });
      const newRemaining = Math.round((remaining - settledAmount) * 100) / 100;
      if (newRemaining <= 0) {
        await tx.debt.update({ where: { id: debt.id }, data: { status: "PAID" } });
      } else if (debt.status === "PENDING" && active) {
        await tx.debt.update({ where: { id: debt.id }, data: { status: "INSTALLMENT" } });
      }
      if (active && (completesPlan || newRemaining <= 0)) {
        await tx.installment.update({ where: { id: active.id }, data: { status: "COMPLETED" } });
      }
      await tx.auditLog.create({
        data: {
          userId: user.userId,
          action: mode === "CUOTA" ? "INSTALLMENT_PAYMENT" : "PAYMENT",
          metadata: {
            paymentId: payment.id,
            debtId: debt.id,
            amount: amount.toString(),
            method,
            mode,
            cuotaNumber: payCuota,
            ...(normalizedCoupon && discountPercent > 0
              ? {
                  couponCode: normalizedCoupon,
                  discountPercent,
                  discountAmount: discountAmountValue?.toString() ?? null,
                  originalAmount: originalAmount?.toString() ?? null,
                }
              : {}),
          } as Prisma.InputJsonValue,
        },
      });
      if (method === "CARD" && saveCard && !selectedCard) {
        await tx.savedCard.create({
          data: {
            userId: user.userId,
            token: `tok_sim_${randomBytes(16).toString("hex")}`,
            brand: saveCard.brand,
            last4: saveCard.last4,
            expMonth: saveCard.expMonth,
            expYear: saveCard.expYear,
          },
        });
      }
      return payment;
    });

    const entityName = debt.entity.name;
    const concept = debt.description || entityName;
    const confirmationTo = debt.user?.email || "";
    const confirmationName = debt.user?.fullName || "Contribuyente";
    const fromAddress = process.env.BREVO_FROM || process.env.SMTP_FROM || "PlazoPago <no-responder@plazopago.pe>";
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || req.headers.get("origin") || "http://localhost:3000").replace(/\/$/, "");

    if (sendReceiptEmail) {
      const receiptSubject = `Tu constancia de pago - ${entityName}`;
      let receiptEmailResult: Awaited<ReturnType<typeof sendTransactionalEmail>> = {
        ok: false,
        provider: "none",
        status: "failed",
        error: "Correo de destinatario no disponible",
        sentAt: new Date().toISOString(),
      };
      try {
        if (confirmationTo) {
          const doc = await buildReceiptPdfDocument(
            {
              receiptCode,
              amount,
              method,
              createdAt: result.createdAt.toISOString(),
              cuotaNumber: payCuota,
              entityName,
              entityType: debt.entity.type,
              concept,
              userName: confirmationName,
              userDni: debt.user.dniRuc,
              ...(normalizedCoupon && discountPercent > 0 && originalAmount !== null && discountAmountValue !== null
                ? { couponCode: normalizedCoupon, discountPercent, discountAmount: discountAmountValue, originalAmount }
                : {}),
            },
            appUrl,
          );
          const pdfContent = Buffer.from(doc.output("arraybuffer"));
          receiptEmailResult = await sendTransactionalEmail({
            to: confirmationTo,
            toName: confirmationName,
            subject: receiptSubject,
            html: buildReceiptAttachedEmailHtml({ userName: confirmationName }),
            from: fromAddress,
            attachments: [{ filename: receiptFileName(receiptCode), content: pdfContent, contentType: "application/pdf" }],
          });
        }
      } catch (emailErr) {
        receiptEmailResult = {
          ok: false,
          provider: "none",
          status: "failed",
          error: emailErr instanceof Error ? emailErr.message : "Error enviando constancia",
          sentAt: new Date().toISOString(),
        };
      }

      const receiptEmailStatus = receiptEmailResult.ok ? "sent" : receiptEmailResult.status;
      console.log("[PlazoPago] Payment receipt email", {
        to: confirmationTo,
        subject: receiptSubject,
        sentAt: receiptEmailResult.sentAt,
        status: receiptEmailStatus,
        provider: receiptEmailResult.provider,
        error: receiptEmailResult.error ?? null,
      });
      await prisma.auditLog.create({
        data: {
          userId: debt.userId,
          action: "PAYMENT_RECEIPT_EMAIL",
          metadata: {
            to: confirmationTo,
            subject: receiptSubject,
            status: receiptEmailStatus,
            provider: receiptEmailResult.provider,
            sentAt: receiptEmailResult.sentAt,
            paymentId: result.id,
            receiptCode,
            error: receiptEmailResult.error ?? null,
            messageId: receiptEmailResult.messageId ?? null,
            previewUrl: receiptEmailResult.previewUrl ?? null,
          } as Prisma.InputJsonValue,
        },
      }).catch((logErr) => console.error("[PlazoPago] Notification log error:", logErr));
    } else {
      const confirmationSubject = `Confirmación de pago - ${entityName}`;
      let emailResult: Awaited<ReturnType<typeof sendTransactionalEmail>> = {
        ok: false,
        provider: "none",
        status: "failed",
        error: "Correo de destinatario no disponible",
        sentAt: new Date().toISOString(),
      };
      try {
        if (confirmationTo) {
          emailResult = await sendTransactionalEmail({
            to: confirmationTo,
            toName: confirmationName,
            subject: confirmationSubject,
            html: buildPaymentConfirmationHtml({
              userName: confirmationName,
              entityName,
              concept,
              amount,
              receiptCode,
              ...(normalizedCoupon && discountPercent > 0 && originalAmount !== null && discountAmountValue !== null
                ? { couponCode: normalizedCoupon, discountPercent, discountAmount: discountAmountValue, originalAmount }
                : {}),
            }),
            from: fromAddress,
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
      console.log("[PlazoPago] Payment confirmation email", {
        to: confirmationTo,
        subject: confirmationSubject,
        sentAt: emailResult.sentAt,
        status: emailStatus,
        provider: emailResult.provider,
        error: emailResult.error ?? null,
      });
      await prisma.auditLog.create({
        data: {
          userId: debt.userId,
          action: "PAYMENT_CONFIRMATION_EMAIL",
          metadata: {
            to: confirmationTo,
            subject: confirmationSubject,
            status: emailStatus,
            provider: emailResult.provider,
            sentAt: emailResult.sentAt,
            paymentId: result.id,
            receiptCode,
            error: emailResult.error ?? null,
            messageId: emailResult.messageId ?? null,
            previewUrl: emailResult.previewUrl ?? null,
          } as Prisma.InputJsonValue,
        },
      }).catch((logErr) => console.error("[PlazoPago] Notification log error:", logErr));
    }

    return NextResponse.json({
      payment: result,
      receiptCode,
      mode,
      cuotaNumber: payCuota,
      ...(normalizedCoupon && discountPercent > 0
        ? { couponCode: normalizedCoupon, discountPercent, discountAmount: discountAmountValue, originalAmount }
        : {}),
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
