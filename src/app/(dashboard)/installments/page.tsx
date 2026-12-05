"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { AlertIcon, CalendarIcon, CheckIcon, XIcon } from "@/components/ui/Icons";
import { PayDebtDialog, type NextCuota } from "@/components/payments/PayDebtDialog";

type Debt = {
  id: string;
  amount: string | number;
  remaining: number;
  status: string;
  installmentId: string | null;
  entity: { name: string };
};

type Cuota = { cuota: number; monto: number; vencimiento: string; paid?: boolean; paidAt?: string | null; receiptCode?: string | null };
type SavedCard = { id: string; brand: string | null; last4: string | null };
type Installment = {
  id: string;
  debtId: string;
  status: string;
  plan: Cuota[];
  cuotaCount: number;
  paidAmount: number;
  remaining: number;
  nextCuota: NextCuota | null;
  debt: { entity: { name: string }; amount: string | number };
  autoDebitEnabled: boolean;
  autoDebitCardId: string | null;
  autoDebitCard?: SavedCard | null;
};
type PlanResult = { entity: string; total: number; months: number; monthly: number };
type PayTarget = { plan: Installment; mode: "TOTAL" | "CUOTA" };
type Notice = { type: "success" | "info"; text: string };

const selectClass =
  "w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-accent focus:ring-4 focus:ring-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-60";

const money = (n: number) => `S/ ${n.toFixed(2)}`;
const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("es-PE", { timeZone: "UTC" });
const dateSlash = (iso: string) => {
  const d = new Date(iso);
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${d.getUTCFullYear()}`;
};
const cardLabel = (c: SavedCard) => `${c.brand === "MASTERCARD" ? "Mastercard" : "Visa"} •••• ${c.last4 || "----"}`;

export default function InstallmentsPage() {
  const router = useRouter();
  const [debts, setDebts] = useState<Debt[]>([]);
  const [plans, setPlans] = useState<Installment[]>([]);
  const [cards, setCards] = useState<SavedCard[]>([]);
  const [debtId, setDebtId] = useState("");
  const [months, setMonths] = useState(6);
  const [preview, setPreview] = useState<Cuota[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [planError, setPlanError] = useState("");
  const [result, setResult] = useState<PlanResult | null>(null);
  const [payTarget, setPayTarget] = useState<PayTarget | null>(null);
  const [notices, setNotices] = useState<Record<string, Notice>>({});
  const [savingAuto, setSavingAuto] = useState<Record<string, boolean>>({});
  const [cancelAutoPlan, setCancelAutoPlan] = useState<Installment | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      fetch("/api/debts").then((r) => r.json()),
      fetch("/api/installments").then((r) => r.json()),
      fetch("/api/cards").then((r) => r.json()),
    ])
      .then(([d, i, c]) => {
        setDebts(
          (d.debts || []).filter(
            (x: Debt) => x.status !== "PAID" && x.remaining > 0 && !x.installmentId,
          ),
        );
        setPlans(i.installments || []);
        setCards(c.cards || []);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const id = setTimeout(load, 0);
    return () => clearTimeout(id);
  }, [load]);

  const selectedDebt = debts.find((d) => d.id === debtId);
  const selectedTotal = selectedDebt?.remaining ?? 0;

  const simulate = () => {
    if (!selectedDebt) return;
    const monthly = Math.round((selectedTotal / months) * 100) / 100;
    const plan: Cuota[] = [];
    const now = new Date();
    for (let i = 1; i <= months; i++) {
      const d = new Date(now);
      d.setMonth(d.getMonth() + i);
      const monto = i === months ? Math.round((selectedTotal - monthly * (months - 1)) * 100) / 100 : monthly;
      plan.push({ cuota: i, monto, vencimiento: d.toISOString().slice(0, 10) });
    }
    setPreview(plan);
  };

  const accept = async () => {
    if (!debtId || !selectedDebt) return;
    const entity = selectedDebt.entity.name;
    const total = selectedTotal;
    const monthly = Math.round((total / months) * 100) / 100;
    setSubmitting(true);
    setPlanError("");
    try {
      const res = await fetch("/api/installments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ debtId, months }),
      });
      const data = await res.json();
      if (res.ok) {
        setConfirmOpen(false);
        setPreview(null);
        setDebtId("");
        setResult({ entity, total, months, monthly });
        load();
      } else {
        setPlanError(data.error || "No pudimos crear el plan");
      }
    } catch {
      setPlanError("Error de conexión. Intenta nuevamente.");
    } finally {
      setSubmitting(false);
    }
  };

  const updateAutoDebit = async (plan: Installment, enabled: boolean, cardId?: string | null) => {
    if (enabled && cards.length === 0) return;
    const resolvedCardId = enabled ? (cardId ?? plan.autoDebitCardId ?? cards[0]?.id ?? null) : null;
    setSavingAuto((s) => ({ ...s, [plan.id]: true }));
    try {
      const res = await fetch("/api/installments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ installmentId: plan.id, enabled, cardId: resolvedCardId, simulate: enabled }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotices((n) => ({ ...n, [plan.id]: { type: "info", text: data.error || "No pudimos actualizar el débito automático" } }));
        return;
      }
      setPlans((prev) =>
        prev.map((p) =>
          p.id === plan.id
            ? {
                ...p,
                autoDebitEnabled: data.installment.autoDebitEnabled,
                autoDebitCardId: data.installment.autoDebitCardId,
                autoDebitCard: data.installment.autoDebitCard,
              }
            : p,
        ),
      );
      const text = [data.notification, data.simulated?.message].filter(Boolean).join(" ");
      if (text) setNotices((n) => ({ ...n, [plan.id]: { type: "success", text } }));
    } catch {
      setNotices((n) => ({ ...n, [plan.id]: { type: "info", text: "Error de conexión. Intenta nuevamente." } }));
    } finally {
      setSavingAuto((s) => ({ ...s, [plan.id]: false }));
    }
  };

  const confirmCancelAutoDebit = async () => {
    if (!cancelAutoPlan) return;
    const plan = cancelAutoPlan;
    await updateAutoDebit(plan, false);
    setCancelAutoPlan((current) => (current?.id === plan.id ? null : current));
  };

  const monthlyAmount = selectedDebt ? selectedTotal / months : 0;

  return (
    <div className="space-y-5">
      <Card className="space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Simulador de cuotas</h2>
          <p className="mt-0.5 text-xs text-muted">Elige una deuda y define el plazo del fraccionamiento.</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-muted">Deuda a fraccionar</label>
            <select
              className={selectClass}
              value={debtId}
              onChange={(e) => {
                setDebtId(e.target.value);
                setPreview(null);
              }}
            >
              <option value="">Selecciona una deuda</option>
              {debts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.entity.name} · {money(d.remaining)}
                </option>
              ))}
            </select>
            {debts.length === 0 && !loading && (
              <p className="mt-1.5 text-[11px] text-muted">No hay deudas disponibles para fraccionar.</p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-[13px] font-medium text-muted">Plazo</label>
              <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
                {months} cuotas
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={24}
              value={months}
              onChange={(e) => {
                setMonths(Number(e.target.value));
                setPreview(null);
              }}
              className="w-full"
            />
            <div className="mt-1 flex justify-between text-[11px] text-muted">
              <span>2 meses</span>
              <span>24 meses</span>
            </div>
          </div>
        </div>

        {selectedDebt && (
          <div className="flex items-center justify-between rounded-xl border border-card-border bg-surface px-4 py-3">
            <span className="text-xs text-muted">Cuota estimada</span>
            <span className="text-lg font-semibold tracking-tight text-foreground">
              {money(monthlyAmount)} <span className="text-xs font-normal text-muted">/ mes</span>
            </span>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={simulate} disabled={!debtId}>
            Simular
          </Button>
          {preview && (
            <Button
              onClick={() => {
                setPlanError("");
                setConfirmOpen(true);
              }}
            >
              Aceptar plan
            </Button>
          )}
        </div>

        {preview && (
          <div className="overflow-x-auto rounded-xl border border-card-border">
            <table className="w-full text-sm">
              <thead className="bg-surface">
                <tr className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <th className="px-4 py-2.5 text-left">Cuota</th>
                  <th className="px-4 py-2.5 text-left">Monto</th>
                  <th className="px-4 py-2.5 text-left">Vencimiento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border">
                {preview.map((c) => (
                  <tr key={c.cuota} className="transition-colors hover:bg-surface/60">
                    <td className="px-4 py-2.5 font-medium text-foreground">#{c.cuota}</td>
                    <td className="px-4 py-2.5 font-semibold text-foreground">{money(c.monto)}</td>
                    <td className="px-4 py-2.5 text-muted">{dateLabel(c.vencimiento)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">Planes activos</h2>
          <span className="text-[11px] text-muted">Paga tus cuotas en orden</span>
        </div>
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-2xl bg-surface" />
            ))}
          </div>
        ) : plans.length === 0 ? (
          <Card className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-muted">
              <CalendarIcon width={20} height={20} />
            </span>
            <p className="text-sm font-medium text-foreground">No tienes planes de fraccionamiento</p>
            <p className="text-xs text-muted">Simula un plan arriba para comenzar.</p>
          </Card>
        ) : (
          <div className="space-y-4">
            {plans.map((p) => {
              const total = Number(p.debt.amount);
              const progress = total > 0 ? Math.min(100, (p.paidAmount / total) * 100) : 0;
              const completed = p.status === "COMPLETED" || p.remaining <= 0;
              const upcoming = p.plan.filter((c) => !c.paid);
              const notice = notices[p.id];
              const saving = Boolean(savingAuto[p.id]);
              return (
                <Card key={p.id} hover className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{p.debt.entity.name}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        Total {money(total)} · {p.cuotaCount} cuotas
                      </p>
                    </div>
                    <Badge color={completed ? "green" : "amber"}>{completed ? "Completado" : "Activo"}</Badge>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted">
                        Pagado <span className="font-semibold text-[var(--success)]">{money(p.paidAmount)}</span>
                      </span>
                      <span className="text-muted">
                        Saldo <span className="font-semibold text-foreground">{money(p.remaining)}</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface">
                      <div
                        className="h-full rounded-full bg-[var(--success)] transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {p.plan.map((c) => {
                      const isNext = !completed && p.nextCuota?.cuota === c.cuota;
                      return (
                        <div
                          key={c.cuota}
                          className={`rounded-lg border px-2.5 py-2 text-[11px] ${
                            c.paid
                              ? "border-[var(--success)]/30 bg-[var(--success-soft)] text-[var(--success)]"
                              : isNext
                                ? "border-accent bg-accent-soft text-accent"
                                : "border-card-border bg-surface text-muted"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold">Cuota {c.cuota}</span>
                            {c.paid && <CheckIcon width={12} height={12} />}
                          </div>
                          <p className="mt-0.5 font-semibold">{money(c.monto)}</p>
                          <p className="mt-0.5">{dateLabel(c.vencimiento)}</p>
                        </div>
                      );
                    })}
                  </div>

                  {!completed && p.nextCuota && (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() => setPayTarget({ plan: p, mode: "CUOTA" })}
                      >
                        Pagar cuota {p.nextCuota.cuota} · {money(p.nextCuota.monto)}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => router.push(`/pagar/${p.debtId}`)}
                      >
                        Pagar total restante · {money(p.remaining)}
                      </Button>
                    </div>
                  )}

                  {!completed && (
                    <div className="rounded-2xl border border-card-border bg-surface/40 p-4 sm:p-5">
                      <div className="mb-4">
                        <h3 className="text-base font-semibold text-foreground">Débito automático</h3>
                        <p className="mt-0.5 text-sm text-muted">Cobro de tus cuotas en la fecha de vencimiento</p>
                      </div>

                      {notice && (
                        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-sm text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-100">
                          <div className="flex min-w-0 items-start gap-2">
                            <CheckIcon width={16} height={16} className="mt-0.5 shrink-0" />
                            <span>{notice.text}</span>
                          </div>
                          <button
                            onClick={() => setNotices((n) => ({ ...n, [p.id]: undefined as unknown as Notice }))}
                            className="shrink-0 rounded p-0.5 text-blue-600 hover:bg-blue-100 dark:text-blue-300 dark:hover:bg-blue-500/20"
                            aria-label="Cerrar aviso"
                          >
                            <XIcon width={14} height={14} />
                          </button>
                        </div>
                      )}

                      <div className="grid gap-5 lg:grid-cols-2">
                        <div className="space-y-4">
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-sm font-medium text-foreground">Débito automático</span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={p.autoDebitEnabled}
                              aria-label="Activar débito automático"
                              disabled={saving || (cards.length === 0 && !p.autoDebitEnabled)}
                              onClick={() => {
                                if (p.autoDebitEnabled) setCancelAutoPlan(p);
                                else void updateAutoDebit(p, true);
                              }}
                              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-4 focus:ring-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-50 ${p.autoDebitEnabled ? "bg-green-500" : "bg-slate-300 dark:bg-slate-600"}`}
                            >
                              <span
                                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${p.autoDebitEnabled ? "translate-x-6" : "translate-x-1"}`}
                              />
                            </button>
                          </div>

                          <div>
                            <label className="mb-1.5 block text-[13px] font-medium text-muted">Tarjeta asociada</label>
                            {cards.length === 0 ? (
                              <div className="rounded-xl border border-dashed border-card-border bg-card px-4 py-3 text-sm">
                                <p className="font-medium text-foreground">No tienes tarjetas guardadas.</p>
                                <p className="mt-0.5 text-xs text-muted">
                                  Guarda una tarjeta al realizar un pago para asociarla al débito automático.{" "}
                                  <Link href="/debts" className="font-medium text-accent hover:underline">
                                    Ir a Mis deudas
                                  </Link>
                                </p>
                              </div>
                            ) : (
                              <select
                                className={selectClass}
                                value={p.autoDebitCardId || cards[0]?.id || ""}
                                disabled={saving}
                                onChange={(e) => {
                                  const cardId = e.target.value;
                                  if (p.autoDebitEnabled) void updateAutoDebit(p, true, cardId);
                                  else setPlans((prev) => prev.map((x) => x.id === p.id ? { ...x, autoDebitCardId: cardId, autoDebitCard: cards.find((c) => c.id === cardId) || null } : x));
                                }}
                              >
                                {cards.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {cardLabel(c)}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>

                          <div className="flex gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-sm text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-100">
                            <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
                            <p>El cobro se ejecuta el día del vencimiento, a primera hora. Recibirás una notificación con el resultado.</p>
                          </div>
                        </div>

                        <div>
                          <Card className="h-full p-4 shadow-none">
                            <h4 className="text-sm font-semibold text-foreground">Próximos cobros</h4>
                            {upcoming.length === 0 ? (
                              <p className="mt-3 text-sm text-muted">No hay cuotas programadas.</p>
                            ) : (
                              <div className="mt-3 overflow-x-auto">
                                <table className="w-full text-sm">
                                  <thead>
                                    <tr className="border-b border-card-border text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                                      <th className="pb-2 pr-3">Fecha</th>
                                      <th className="pb-2 pr-3">Monto</th>
                                      <th className="pb-2">Estado</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-card-border">
                                    {upcoming.map((c) => (
                                      <tr key={c.cuota}>
                                        <td className="py-2.5 pr-3 text-foreground">{dateSlash(c.vencimiento)}</td>
                                        <td className="py-2.5 pr-3 font-medium text-foreground">{money(c.monto)}</td>
                                        <td className="py-2.5">
                                          <Badge color={p.autoDebitEnabled ? "green" : "slate"}>
                                            {p.autoDebitEnabled ? "Programado" : "Manual"}
                                          </Badge>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </Card>
                        </div>
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {confirmOpen && selectedDebt && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setConfirmOpen(false)}
        >
          <div
            className="w-full max-w-md animate-fade-up rounded-t-2xl border border-card-border bg-card p-5 shadow-xl sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-foreground">Confirmar fraccionamiento</h3>
                <p className="mt-0.5 text-sm text-muted">{selectedDebt.entity.name}</p>
              </div>
              <button
                onClick={() => setConfirmOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
                aria-label="Cerrar"
              >
                <XIcon width={16} height={16} />
              </button>
            </div>

            <div className="mb-4 rounded-xl border border-card-border bg-surface p-4">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Total a fraccionar</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-foreground">{money(selectedTotal)}</p>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Cuotas</p>
                <p className="mt-0.5 font-medium text-foreground">{months} meses</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Cuota mensual</p>
                <p className="mt-0.5 font-medium text-foreground">{money(monthlyAmount)}</p>
              </div>
            </div>

            {planError && (
              <div className="mb-4 flex items-start gap-2 rounded-xl bg-[var(--danger-soft)] px-3 py-2.5 text-sm text-[var(--danger)]">
                <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
                <span>{planError}</span>
              </div>
            )}

            <div className="flex gap-3">
              <Button variant="outline" className="flex-1" onClick={() => setConfirmOpen(false)}>
                Cancelar
              </Button>
              <Button className="flex-1" loading={submitting} disabled={submitting} onClick={accept}>
                Confirmar plan
              </Button>
            </div>
          </div>
        </div>
      )}

      {result && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setResult(null)}
        >
          <div
            className="w-full max-w-md animate-fade-up rounded-t-2xl border border-card-border bg-card p-5 shadow-xl sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col items-center text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--success-soft)] text-[var(--success)]">
                <CheckIcon width={26} height={26} />
              </span>
              <h3 className="mt-4 text-lg font-semibold text-foreground">Plan creado</h3>
              <p className="mt-1 text-sm text-muted">Tu fraccionamiento se registró correctamente.</p>
            </div>

            <div className="mt-5 space-y-3 rounded-xl border border-card-border bg-surface px-4 py-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0 text-muted">Entidad</span>
                <span className="min-w-0 truncate text-right font-medium text-foreground" title={result.entity}>{result.entity}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Total</span>
                <span className="font-medium text-foreground">{money(result.total)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Cuotas</span>
                <span className="font-medium text-foreground">{result.months} meses</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Cuota mensual</span>
                <span className="font-semibold text-accent">{money(result.monthly)}</span>
              </div>
            </div>

            <Button className="mt-5 w-full" onClick={() => setResult(null)}>
              Entendido
            </Button>
          </div>
        </div>
      )}

      {payTarget && (
        <PayDebtDialog
          debt={{
            id: payTarget.plan.debtId,
            entityName: payTarget.plan.debt.entity.name,
            total: Number(payTarget.plan.debt.amount),
            remaining: payTarget.plan.remaining,
            cuotaCount: payTarget.plan.cuotaCount,
            nextCuota: payTarget.plan.nextCuota,
          }}
          defaultMode={payTarget.mode}
          onClose={() => setPayTarget(null)}
          onPaid={load}
        />
      )}

      {cancelAutoPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => {
            if (!savingAuto[cancelAutoPlan.id]) setCancelAutoPlan(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-slate-100">¿Cancelar el débito automático?</h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Dejarás de cobrar las cuotas de forma automática. Las cuotas ya cobradas no se verán afectadas, y te avisaremos por correo.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCancelAutoPlan(null)}
                disabled={Boolean(savingAuto[cancelAutoPlan.id])}
                className="inline-flex items-center justify-center rounded-xl border border-slate-600 bg-transparent px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 focus:outline-none focus:ring-4 focus:ring-blue-600/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Volver
              </button>
              <button
                type="button"
                onClick={() => void confirmCancelAutoDebit()}
                disabled={Boolean(savingAuto[cancelAutoPlan.id])}
                className="inline-flex items-center justify-center rounded-xl bg-red-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-red-700 focus:outline-none focus:ring-4 focus:ring-red-600/30 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingAuto[cancelAutoPlan.id] ? "Cancelando..." : "Cancelar débito"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
