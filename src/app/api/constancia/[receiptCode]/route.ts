import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/getUser";

export async function GET(_req: Request, { params }: { params: Promise<{ receiptCode: string }> }) {
  const user = await getRequestUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { receiptCode } = await params;
  const payment = await prisma.payment.findUnique({
    where: { receiptCode },
    include: {
      debt: { include: { entity: true } },
      user: { select: { id: true, fullName: true, dniRuc: true } },
    },
  });
  if (!payment) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  if (user.role !== "ADMIN" && payment.userId !== user.userId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  let discount: { originalAmount: number; discountAmount: number; discountPercent: number; couponCode: string } | null = null;
  const logs = await prisma.auditLog.findMany({
    where: { action: "PAYMENT", userId: payment.userId },
    select: { metadata: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  for (const log of logs) {
    const m = log.metadata as Record<string, unknown> | null;
    if (m?.paymentId === payment.id && typeof m.couponCode === "string" && m.couponCode) {
      discount = {
        originalAmount: Number(m.originalAmount ?? 0),
        discountAmount: Number(m.discountAmount ?? 0),
        discountPercent: Number(m.discountPercent ?? 0),
        couponCode: String(m.couponCode),
      };
      break;
    }
  }

  return NextResponse.json({
    receiptCode: payment.receiptCode,
    amount: Number(payment.amount),
    method: payment.method,
    createdAt: payment.createdAt,
    cuotaNumber: payment.cuotaNumber,
    entityName: payment.debt.entity.name,
    entityType: payment.debt.entity.type,
    concept: payment.debt.description || payment.debt.entity.name,
    userName: payment.user.fullName,
    userDni: payment.user.dniRuc,
    ...(discount
      ? {
          originalAmount: discount.originalAmount,
          discountAmount: discount.discountAmount,
          discountPercent: discount.discountPercent,
          couponCode: discount.couponCode,
        }
      : {}),
  });
}
