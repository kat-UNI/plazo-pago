"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { CardIcon, CheckIcon, DownloadIcon, XIcon } from "@/components/ui/Icons";
import { generateQrDataUrl } from "@/lib/qr";
import {
  downloadReceiptPdf,
  formatCurrency,
  maskDni,
  methodLabel,
  receiptFileName,
  type ReceiptPdfData,
} from "@/lib/receiptPdf";

type Payment = {
  id: string;
  amount: string | number;
  method: string;
  receiptCode: string;
  createdAt: string;
  cuotaNumber: number | null;
  installment: { plan: unknown } | null;
  debt: { description?: string | null; entity: { name: string } };
  user?: { fullName: string; dniRuc: string } | null;
};

const cuotaLabel = (p: Payment): string | null => {
  if (p.cuotaNumber === null || p.cuotaNumber === undefined) return null;
  const total = Array.isArray(p.installment?.plan) ? p.installment.plan.length : 0;
  return total > 0 ? `Cuota ${p.cuotaNumber} de ${total}` : `Cuota ${p.cuotaNumber}`;
};

const toReceiptData = (p: Payment): ReceiptPdfData => ({
  receiptCode: p.receiptCode,
  amount: Number(p.amount),
  method: p.method,
  createdAt: p.createdAt,
  cuotaNumber: p.cuotaNumber,
  entityName: p.debt.entity.name,
  concept: cuotaLabel(p) || p.debt.description || p.debt.entity.name,
  userName: p.user?.fullName || "Contribuyente",
  userDni: p.user?.dniRuc || "",
});

export default function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Payment | null>(null);
  const [qr, setQr] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    fetch("/api/payments")
      .then((r) => r.json())
      .then((d) => setPayments(d.payments || []))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selected) return;
    generateQrDataUrl(`${window.location.origin}/validar/${encodeURIComponent(selected.receiptCode)}`).then(setQr);
  }, [selected]);

  const downloadPdf = async (p: Payment) => {
    setDownloadingId(p.id);
    setDownloadError("");
    try {
      await downloadReceiptPdf(toReceiptData(p));
    } catch {
      setDownloadError("No pudimos generar el PDF. Intenta nuevamente.");
    } finally {
      setDownloadingId(null);
    }
  };

  const totalPaid = payments.reduce((s, p) => s + Number(p.amount), 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <Card className="p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Total pagado</p>
          <p className="mt-1 text-lg font-semibold tracking-tight break-words text-foreground min-[360px]:text-xl">{formatCurrency(totalPaid)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Constancias</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-foreground min-[360px]:text-xl">{payments.length}</p>
        </Card>
      </div>

      {downloadError && <p className="text-sm text-[var(--danger)]">{downloadError}</p>}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-surface" />
          ))}
        </div>
      ) : payments.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-2 py-14 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-muted">
            <CardIcon width={20} height={20} />
          </span>
          <p className="text-sm font-medium text-foreground">Aún no tienes pagos registrados</p>
          <p className="text-xs text-muted">Tus constancias aparecerán aquí después de pagar.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {payments.map((p) => (
            <Card
              key={p.id}
              hover
              className="flex cursor-pointer flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              onClick={() => setSelected(p)}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--success-soft)] text-[var(--success)]">
                  <CheckIcon width={18} height={18} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{p.debt.entity.name}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {new Date(p.createdAt).toLocaleString("es-PE")} · {methodLabel(p.method)}
                    {cuotaLabel(p) ? ` · ${cuotaLabel(p)}` : ""}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-accent">{p.receiptCode}</p>
                </div>
              </div>
              <div className="flex flex-col items-stretch gap-2 sm:items-end">
                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <p className="text-base font-semibold tracking-tight text-foreground">{formatCurrency(p.amount)}</p>
                  <Badge color="green">Pagado</Badge>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-blue-200 text-blue-600 hover:bg-blue-50 dark:border-blue-500/40 dark:text-blue-300 dark:hover:bg-blue-500/10"
                  loading={downloadingId === p.id}
                  onClick={(event) => {
                    event.stopPropagation();
                    void downloadPdf(p);
                  }}
                >
                  <DownloadIcon width={15} height={15} />
                  Descargar PDF
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-md animate-fade-up rounded-t-2xl border border-card-border bg-card p-5 shadow-xl sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--success-soft)] text-[var(--success)]">
                  <CheckIcon width={20} height={20} />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-foreground">Pago registrado</h3>
                  <p className="font-mono text-[11px] text-muted">{selected.receiptCode}</p>
                </div>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
                aria-label="Cerrar"
              >
                <XIcon width={16} height={16} />
              </button>
            </div>

            <div className="mb-5 rounded-xl border border-card-border bg-surface p-4 text-center">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Monto pagado</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
                {formatCurrency(selected.amount)}
              </p>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-4 text-sm">
              <Detail label="Entidad" value={selected.debt.entity.name} />
              <Detail label="Método" value={methodLabel(selected.method)} />
              <Detail label="Fecha" value={new Date(selected.createdAt).toLocaleDateString("es-PE")} />
              <Detail label="Hora" value={new Date(selected.createdAt).toLocaleTimeString("es-PE")} />
              <Detail label="Titular" value={selected.user?.fullName || "Contribuyente"} />
              <Detail label="DNI" value={maskDni(selected.user?.dniRuc || "")} />
            </div>

            <div className="mb-5 flex items-center justify-between rounded-xl bg-accent-soft px-4 py-2.5 text-sm">
              <span className="text-muted">Concepto</span>
              <span className="font-semibold text-accent">
                {cuotaLabel(selected) || selected.debt.description || selected.debt.entity.name}
              </span>
            </div>

            {qr && (
              <div className="mb-5 flex flex-col items-center">
                <div
                  role="img"
                  aria-label="Código QR de la constancia"
                  className="h-40 w-40 rounded-xl border border-card-border bg-white bg-contain bg-center bg-no-repeat p-2"
                  style={{ backgroundImage: `url("${qr}")` }}
                />
                <p className="mt-2 font-mono text-[11px] text-muted">{receiptFileName(selected.receiptCode)}</p>
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row">
              <Button variant="outline" className="flex-1" onClick={() => setSelected(null)}>
                Cerrar
              </Button>
              <Button className="flex-1" loading={downloadingId === selected.id} onClick={() => void downloadPdf(selected)}>
                <DownloadIcon width={16} height={16} />
                Descargar PDF
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-0.5 truncate font-medium text-foreground">{value}</p>
    </div>
  );
}
