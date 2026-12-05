"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { CheckIcon, DownloadIcon, ShieldIcon } from "@/components/ui/Icons";
import { generateQrDataUrl } from "@/lib/qr";
import {
  downloadReceiptPdf,
  formatCurrency,
  formatDate,
  formatDateTime,
  maskDni,
  methodLabel,
  receiptFileName,
  type ReceiptPdfData,
} from "@/lib/receiptPdf";

export default function ConstanciaPage() {
  const params = useParams<{ receiptCode: string }>();
  const code = decodeURIComponent(params?.receiptCode || "");
  const router = useRouter();
  const [data, setData] = useState<ReceiptPdfData | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [qr, setQr] = useState("");

  useEffect(() => {
    fetch(`/api/constancia/${encodeURIComponent(code)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .finally(() => setLoading(false));
  }, [code]);

  useEffect(() => {
    if (!data) return;
    generateQrDataUrl(`${window.location.origin}/validar/${encodeURIComponent(data.receiptCode)}`).then(setQr);
  }, [data]);

  const download = async () => {
    if (!data) return;
    setDownloading(true);
    setError("");
    try {
      await downloadReceiptPdf(data);
    } catch {
      setError("No pudimos generar el PDF. Intenta nuevamente.");
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-card-border border-t-blue-600" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-12">
        <Card className="text-center">
          <p className="text-sm text-[var(--danger)]">No se encontró la constancia o no tienes acceso.</p>
        </Card>
      </div>
    );
  }

  const concept = data.concept || data.entityName;
  const hasDiscount = Boolean(data.originalAmount && data.couponCode);

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Constancia de pago</h1>
        <p className="mt-1 text-sm text-muted">Comprobante inmediato tras el pago</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight break-all text-foreground sm:text-xl">Constancia N.º {data.receiptCode}</h2>
              <p className="mt-1 truncate text-sm text-muted">{data.entityName} · {concept}</p>
            </div>
            <Badge color="green">PAGADO</Badge>
          </div>

          <div className="mt-6 rounded-2xl bg-accent-soft p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Monto pagado</p>
            <p className="mt-1 text-3xl font-bold tracking-tight break-words text-foreground sm:text-4xl">{formatCurrency(data.amount)}</p>
            <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-accent">
              <CheckIcon width={15} height={15} />
              Pagado el {formatDate(data.createdAt)}
            </p>
          </div>

          <div className="mt-6 space-y-3 text-sm">
            <InfoRow label="Entidad" value={data.entityName} />
            <InfoRow label="Concepto" value={concept} />
            {data.cuotaNumber ? <InfoRow label="Cuota" value={`Cuota ${data.cuotaNumber}`} /> : null}
            {hasDiscount ? (
              <>
                <InfoRow label="Monto de la deuda" value={formatCurrency(data.originalAmount || 0)} />
                <div className="flex items-start justify-between gap-4 border-b border-card-border pb-3">
                  <span className="shrink-0 text-muted">Descuento ({data.couponCode})</span>
                  <span className="text-right font-medium text-emerald-600 dark:text-emerald-400">− {formatCurrency(data.discountAmount || 0)}</span>
                </div>
              </>
            ) : null}
            <InfoRow label="Fecha y hora" value={formatDateTime(data.createdAt)} />
            <InfoRow label="Método" value={methodLabel(data.method)} />
            <InfoRow label="Titular" value={`${data.userName} · DNI ${maskDni(data.userDni)}`} />
          </div>

          {error && <p className="mt-4 text-sm text-[var(--danger)]">{error}</p>}

          <Button
            className="mt-6 w-full bg-blue-600 hover:bg-blue-700 text-white"
            size="lg"
            loading={downloading}
            onClick={download}
          >
            <DownloadIcon width={17} height={17} />
            Descargar PDF
          </Button>
          <Button variant="outline" className="mt-3 w-full" onClick={() => router.push("/debts")}>
            Volver a Mis deudas
          </Button>
        </Card>

        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Vista previa del documento</h2>
            <span className="text-xs text-muted">A4</span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <p className="text-lg font-bold text-blue-600">PlazoPago</p>
                <p className="text-[10px] uppercase tracking-wide text-slate-400">Constancia de pago</p>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">PAGADO</span>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Número de operación</p>
                <p className="font-mono text-xs font-semibold break-all text-slate-800">{data.receiptCode}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[9px] uppercase tracking-wide text-slate-400">Fecha</p>
                <p className="text-xs font-medium text-slate-700">{formatDate(data.createdAt)}</p>
              </div>
            </div>

            <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3 text-[11px]">
              <PreviewRow label="Entidad" value={data.entityName} />
              <PreviewRow label="Concepto" value={concept} />
              {hasDiscount ? (
                <>
                  <PreviewRow label="Monto deuda" value={formatCurrency(data.originalAmount || 0)} />
                  <div className="flex items-start justify-between gap-3">
                    <span className="shrink-0 text-slate-400">Descuento ({data.couponCode})</span>
                    <span className="truncate text-right font-medium text-emerald-600">− {formatCurrency(data.discountAmount || 0)}</span>
                  </div>
                </>
              ) : null}
              <PreviewRow label="Titular" value={`${data.userName} · DNI ${maskDni(data.userDni)}`} />
              <PreviewRow label="Método" value={methodLabel(data.method)} />
            </div>

            <div className="mt-3 flex items-end justify-between gap-3">
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Monto pagado</p>
                <p className="text-xl font-bold text-slate-900">{formatCurrency(data.amount)}</p>
              </div>
              <div
                role="img"
                aria-label="Código QR de verificación"
                className="h-20 w-20 shrink-0 rounded-lg border border-slate-200 bg-white bg-contain bg-center bg-no-repeat"
                style={{ backgroundImage: qr ? `url("${qr}")` : "none" }}
              />
            </div>

            <div className="mt-3 flex items-center gap-1.5 border-t border-slate-200 pt-3 text-[10px] text-slate-500">
              <ShieldIcon width={12} height={12} className="text-blue-600" />
              Pago verificado en PlazoPago
            </div>
          </div>

          <p className="mt-3 text-center font-mono text-xs text-muted">{receiptFileName(data.receiptCode)}</p>
        </Card>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-card-border pb-3 last:border-0 last:pb-0">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="min-w-0 text-right font-medium break-words text-foreground">{value}</span>
    </div>
  );
}

function PreviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-slate-400">{label}</span>
      <span className="truncate text-right font-medium text-slate-700">{value}</span>
    </div>
  );
}
