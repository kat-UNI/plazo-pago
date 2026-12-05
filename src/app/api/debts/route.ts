import { NextResponse } from "next/server";
import { prisma, Prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/getUser";
import { assignDebtSchema } from "@/lib/validators";
import { nextPending, parsePlan, round2 } from "@/lib/installments";
import { EntityType, DebtStatus } from "@prisma/client";

type SummaryInput = {
  amount: Prisma.Decimal | number | string;
  payments: { amount: Prisma.Decimal | number | string; cuotaNumber: number | null }[];
  installments: { id: string; plan: Prisma.JsonValue }[];
};

function withPaymentSummary<T extends SummaryInput>(debt: T) {
  const paidAmount = round2(debt.payments.reduce((sum, p) => sum + Number(p.amount), 0));
  const remaining = Math.max(0, round2(Number(debt.amount) - paidAmount));
  const active = debt.installments[0] ?? null;
  const plan = active ? parsePlan(active.plan) : [];
  const paidCuotas = debt.payments
    .map((p) => p.cuotaNumber)
    .filter((n): n is number => n !== null);
  const pending = active ? nextPending(plan, paidCuotas) : null;
  const { payments, installments, ...rest } = debt;
  void payments;
  void installments;
  return {
    ...rest,
    paidAmount,
    remaining,
    installmentId: active?.id ?? null,
    cuotaCount: plan.length,
    nextCuota: pending,
  };
}

export async function GET(req: Request) {
  const user = await getRequestUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const url = new URL(req.url);
  const entity = url.searchParams.get("entity");
  const status = url.searchParams.get("status");
  const dateFrom = url.searchParams.get("dateFrom");
  const dateTo = url.searchParams.get("dateTo");
  const minAmount = url.searchParams.get("minAmount");
  const maxAmount = url.searchParams.get("maxAmount");

  if (user.role === "ADMIN") {
    // Admin sees debts of their municipality
    const debts = await prisma.debt.findMany({
       where: {
         municipalityId: user.municipalityId ?? undefined,
         ...(entity ? { entity: { type: entity as EntityType } } : {}),
         ...(status ? { status: status as DebtStatus } : {}),
         ...(dateFrom || dateTo
           ? { dueDate: { ...(dateFrom ? { gte: new Date(dateFrom) } : {}), ...(dateTo ? { lte: new Date(dateTo) } : {}) } }
           : {}),
         ...(minAmount || maxAmount
           ? { amount: { ...(minAmount ? { gte: Number(minAmount) } : {}), ...(maxAmount ? { lte: Number(maxAmount) } : {}) } }
           : {}),
       },
      include: {
        entity: true,
        user: { select: { id: true, fullName: true, dniRuc: true } },
        payments: { select: { amount: true, cuotaNumber: true } },
        installments: { where: { status: "ACTIVE" }, orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ debts: debts.map(withPaymentSummary) });
  }

  // Citizen: only own debts
  const debts = await prisma.debt.findMany({
     where: {
       userId: user.userId,
       ...(entity ? { entity: { type: entity as EntityType } } : {}),
       ...(status ? { status: status as DebtStatus } : {}),
       ...(dateFrom || dateTo
         ? { dueDate: { ...(dateFrom ? { gte: new Date(dateFrom) } : {}), ...(dateTo ? { lte: new Date(dateTo) } : {}) } }
         : {}),
       ...(minAmount || maxAmount
         ? { amount: { ...(minAmount ? { gte: Number(minAmount) } : {}), ...(maxAmount ? { lte: Number(maxAmount) } : {}) } }
         : {}),
     },
    include: {
      entity: true,
      payments: { select: { amount: true, cuotaNumber: true } },
      installments: { where: { status: "ACTIVE" }, orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { dueDate: "asc" },
  });
  return NextResponse.json({ debts: debts.map(withPaymentSummary) });
}

export async function POST(req: Request) {
  const user = await getRequestUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Solo administradores" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = assignDebtSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Datos inválidos" }, { status: 400 });
    }
    const { dniRuc, entityCode, entityType, amount, dueDate, description, municipalityCode } = parsed.data;

    // Resolve municipality
    let municipalityId = user.municipalityId;
    if (municipalityCode) {
      const m = await prisma.municipality.findUnique({ where: { code: municipalityCode } });
      if (m) municipalityId = m.id;
    }

    // Resolve entity
    let entity = await prisma.entity.findFirst({ where: { code: entityCode, municipalityId } });
    if (!entity) {
      entity = await prisma.entity.create({
        data: { code: entityCode, name: entityCode, type: entityType as EntityType, municipalityId },
      });
    }

    // Find user or create pending assignment
    const targetUser = await prisma.user.findUnique({ where: { dniRuc } });
    if (targetUser) {
      const debt = await prisma.debt.create({
        data: {
          userId: targetUser.id,
          entityId: entity.id,
          amount,
          status: "PENDING",
          dueDate: new Date(dueDate),
          description,
          municipalityId,
          assignedByAdminId: user.userId,
        },
      });
      await prisma.auditLog.create({
        data: { userId: user.userId, action: "ASSIGN_DEBT", metadata: { debtId: debt.id, dniRuc } as Prisma.InputJsonValue },
      });
      return NextResponse.json({ debt, linked: true });
    }

    // Pending assignment
    await prisma.pendingDebtAssignment.create({
      data: {
        dniRuc,
        municipalityId: municipalityId!,
        entityCode,
        amount,
        dueDate: new Date(dueDate),
        description,
      },
    });
    await prisma.auditLog.create({
      data: { userId: user.userId, action: "ASSIGN_DEBT_PENDING", metadata: { dniRuc } as Prisma.InputJsonValue },
    });
    return NextResponse.json({ linked: false, message: "Deuda asignada pendiente de registro del contribuyente" });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
