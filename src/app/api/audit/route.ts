import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/getUser";

export async function GET(req: Request) {
  const user = await getRequestUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Solo administradores" }, { status: 403 });
  }

  const url = new URL(req.url);
  const dateFrom = url.searchParams.get("dateFrom");
  const dateTo = url.searchParams.get("dateTo");
  const action = url.searchParams.get("action");

  const logWhere: Record<string, unknown> = {};
  if (dateFrom || dateTo) {
    const toDate = dateTo
      ? new Date(dateTo.length === 10 ? `${dateTo}T23:59:59.999` : dateTo)
      : undefined;
    logWhere.createdAt = {
      ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
      ...(toDate ? { lte: toDate } : {}),
    };
  }
  if (action) logWhere.action = action;

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const muniDebtWhere = { municipalityId: user.municipalityId ?? undefined };

  const [
    logs,
    totalUsers,
    totalDebts,
    totalPayments,
    pendingDebts,
    paidDebts,
    activeInstallments,
    revenueAgg,
    monthlyRevenueAgg,
    paymentsByDebt,
  ] = await Promise.all([
    prisma.auditLog.findMany({
      where: logWhere,
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { user: { select: { id: true, fullName: true, dniRuc: true } } },
    }),
    prisma.user.count(),
    prisma.debt.count({ where: muniDebtWhere }),
    prisma.payment.count(),
    prisma.debt.count({ where: { ...muniDebtWhere, status: "PENDING" } }),
    prisma.debt.count({ where: { ...muniDebtWhere, status: "PAID" } }),
    prisma.installment.count({ where: { status: "ACTIVE" } }),
    prisma.payment.aggregate({ _sum: { amount: true } }),
    prisma.payment.aggregate({ _sum: { amount: true }, where: { createdAt: { gte: startOfMonth } } }),
    prisma.payment.groupBy({ by: ["debtId"], _sum: { amount: true } }),
  ]);

  const debtIds = paymentsByDebt.map((p) => p.debtId);
  const debtsForEntity =
    debtIds.length > 0
      ? await prisma.debt.findMany({
          where: { id: { in: debtIds } },
          select: { id: true, entity: { select: { type: true } } },
        })
      : [];
  const entityTypeByDebtId = new Map(debtsForEntity.map((d) => [d.id, d.entity.type]));

  const typeLabels: Record<string, string> = {
    SUNAT: "SUNAT",
    SAT: "SAT",
    MUNI: "Municipalidad",
  };

  const byEntityMap: Record<string, number> = {};
  for (const p of paymentsByDebt) {
    const type = entityTypeByDebtId.get(p.debtId);
    if (!type) continue;
    const label = typeLabels[type] || type;
    byEntityMap[label] = (byEntityMap[label] || 0) + Number(p._sum.amount || 0);
  }
  const revenueByEntity = Object.entries(byEntityMap).map(([name, amount]) => ({ name, amount }));

  const metrics = {
    totalUsers,
    totalDebts,
    totalPayments,
    pendingDebts,
    paidDebts,
    revenue: Number(revenueAgg._sum.amount || 0),
    monthlyRevenue: Number(monthlyRevenueAgg._sum.amount || 0),
    activeInstallments,
    revenueByEntity,
  };

  return NextResponse.json({ logs, metrics });
}