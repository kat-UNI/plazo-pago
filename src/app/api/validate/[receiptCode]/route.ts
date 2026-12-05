import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_req: Request, { params }: { params: Promise<{ receiptCode: string }> }) {
  const { receiptCode } = await params;
  const payment = await prisma.payment.findUnique({
    where: { receiptCode },
    select: {
      receiptCode: true,
      amount: true,
      method: true,
      createdAt: true,
      cuotaNumber: true,
      debt: { select: { entity: { select: { name: true, type: true } } } },
    },
  });
  if (!payment) {
    return NextResponse.json({ valid: false }, { status: 404 });
  }
  return NextResponse.json({
    valid: true,
    receiptCode: payment.receiptCode,
    amount: Number(payment.amount),
    method: payment.method,
    createdAt: payment.createdAt,
    cuotaNumber: payment.cuotaNumber,
    entityName: payment.debt.entity.name,
    entityType: payment.debt.entity.type,
  });
}