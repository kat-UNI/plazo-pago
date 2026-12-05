export type PlanCuota = {
  cuota: number;
  monto: number;
  vencimiento: string;
};

export type CuotaState = PlanCuota & {
  paid: boolean;
  paidAt: string | null;
  receiptCode: string | null;
};

export function parsePlan(plan: unknown): PlanCuota[] {
  if (!Array.isArray(plan)) return [];
  return plan
    .map((raw) => {
      const item = raw as Partial<PlanCuota>;
      return {
        cuota: Number(item.cuota) || 0,
        monto: Number(item.monto) || 0,
        vencimiento: String(item.vencimiento ?? ""),
      };
    })
    .filter((c) => c.cuota > 0)
    .sort((a, b) => a.cuota - b.cuota);
}

export function nextPending(plan: PlanCuota[], paid: number[]): PlanCuota | null {
  const paidSet = new Set(paid);
  return plan.find((c) => !paidSet.has(c.cuota)) ?? null;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
