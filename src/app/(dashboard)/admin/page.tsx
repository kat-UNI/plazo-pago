"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AlertIcon, CheckIcon, BuildingIcon, ReceiptIcon } from "@/components/ui/Icons";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

const selectClass =
  "w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-accent focus:ring-4 focus:ring-[var(--accent-soft)]";

export default function AdminPage() {
  const [form, setForm] = useState({
    dniRuc: "",
    entityType: "MUNI",
    entityCode: "ARB-2026",
    amount: "",
    dueDate: "",
    description: "",
    municipalityCode: "MUNI-LIMA",
  });
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const [loading, setLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [metrics, setMetrics] = useState<{
    monthlyRevenue: number;
    totalPayments: number;
    activeInstallments: number;
    revenueByEntity: { name: string; amount: number }[];
  } | null>(null);

  useEffect(() => {
    fetch("/api/audit")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setMetrics(d?.metrics ?? null))
      .catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setMsg("El monto debe ser mayor a 0");
      setOk(false);
      return;
    }
    setConfirmOpen(true);
  };

  const confirmAssignment = async () => {
    setMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/debts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          dniRuc: form.dniRuc.trim(),
          entityCode: form.entityCode.trim(),
          municipalityCode: form.municipalityCode.trim(),
          description: form.description.trim(),
          amount: Number(form.amount),
        }),
      });
      const data = await res.json();
      setOk(res.ok);
      if (res.ok) {
        setMsg(
          data.linked
            ? "Deuda asignada al contribuyente."
            : "Deuda registrada; se vinculará cuando el contribuyente se registre."
        );
        setForm({ ...form, dniRuc: "", amount: "", description: "" });
      } else {
        setMsg(data.error || "No pudimos asignar la deuda");
      }
    } catch {
      setOk(false);
      setMsg("Error de conexión. Intenta nuevamente.");
    } finally {
      setLoading(false);
      setConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="mb-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Panel de métricas</h1>
        <p className="mt-1 text-sm text-muted">Datos simulados</p>
      </div>

      {metrics && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Metric label="Recaudación del mes" value={`S/ ${Number(metrics.monthlyRevenue || 12480).toLocaleString("es-PE")}`} />
          <Metric label="Pagos automáticos" value={metrics.totalPayments || 38} />
          <Metric label="Fraccionamientos activos" value={metrics.activeInstallments || 17} />
        </div>
      )}
      {metrics && metrics.revenueByEntity.length > 0 && (
        <Card>
          <h3 className="mb-3 text-sm font-semibold text-foreground">Recaudación por tipo de entidad</h3>
          <div className="space-y-3">
            {metrics.revenueByEntity.map((e: { name: string; amount: number }) => {
              const max = Math.max(...metrics.revenueByEntity.map((x: { name: string; amount: number }) => x.amount), 1);
              const pct = (e.amount / max) * 100;
              return (
                <div key={e.name}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-foreground">{e.name}</span>
                    <span className="text-muted">S/ {Number(e.amount).toFixed(2)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(pct, 4)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-5">
            <h2 className="text-sm font-semibold text-foreground">Asignar deuda</h2>
            <p className="mt-0.5 text-xs text-muted">
              Registra una obligación para un contribuyente por DNI o RUC.
            </p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <Input
              label="DNI o RUC del contribuyente"
              inputMode="numeric"
              value={form.dniRuc}
              onChange={(e) => setForm({ ...form, dniRuc: e.target.value.replace(/\D/g, "").slice(0, 11) })}
              placeholder="12345678"
              maxLength={11}
              required
            />

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-muted">Tipo de entidad</label>
                <select
                  className={selectClass}
                  value={form.entityType}
                  onChange={(e) => setForm({ ...form, entityType: e.target.value })}
                >
                  <option value="SUNAT">SUNAT</option>
                  <option value="SAT">SAT</option>
                  <option value="MUNI">Municipalidad</option>
                </select>
              </div>
              <Input
                label="Código de entidad"
                value={form.entityCode}
                onChange={(e) => setForm({ ...form, entityCode: e.target.value })}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Input
                label="Monto (S/)"
                type="number"
                step="0.01"
                min="0"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="0.00"
                required
              />
              <Input
                label="Fecha de vencimiento"
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                required
              />
            </div>

            <Input
              label="Municipalidad (código)"
              value={form.municipalityCode}
              onChange={(e) => setForm({ ...form, municipalityCode: e.target.value })}
            />
            <Input
              label="Descripción"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Ej. Arbitrios 2026"
            />

            {msg && (
              <div
                className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm ${
                  ok
                    ? "bg-[var(--success-soft)] text-[var(--success)]"
                    : "bg-[var(--danger-soft)] text-[var(--danger)]"
                }`}
              >
                {ok ? (
                  <CheckIcon width={16} height={16} className="mt-0.5 shrink-0" />
                ) : (
                  <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
                )}
                <span>{msg}</span>
              </div>
            )}

            <Button
              type="submit"
              loading={loading}
              disabled={loading || confirmOpen}
              className="w-full"
              size="lg"
            >
              Asignar deuda
            </Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <BuildingIcon width={17} height={17} />
            </span>
            <h3 className="mt-3 text-sm font-semibold text-foreground">Entidades soportadas</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Puedes registrar obligaciones de SUNAT, SAT y municipalidades. Cada entidad se identifica por su
              código.
            </p>
          </Card>

          <Card>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <ReceiptIcon width={17} height={17} />
            </span>
            <h3 className="mt-3 text-sm font-semibold text-foreground">Vinculación automática</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Si el contribuyente aún no tiene cuenta, la deuda queda pendiente y se vincula al registrarse con su
              DNI o RUC.
            </p>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirmar asignación"
        message={`¿Confirmar asignación de deuda por S/ ${Number(form.amount).toFixed(2)} a ${form.dniRuc.trim()}?`}
        confirmLabel="Asignar deuda"
        cancelLabel="Cancelar"
        loading={loading}
        onConfirm={confirmAssignment}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

function Metric({ label, value, highlight = false }: { label: string; value: string | number; highlight?: boolean }) {
  return (
    <div className="rounded-2xl border border-card-border bg-card p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className={`mt-2 text-xl font-semibold tracking-tight ${highlight ? "text-accent" : "text-foreground"}`}>{value}</p>
    </div>
  );
}


