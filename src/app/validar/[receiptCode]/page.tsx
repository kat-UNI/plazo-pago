"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { CheckIcon, XIcon, ShieldIcon } from "@/components/ui/Icons";

type Result = {
  valid: boolean;
  receiptCode?: string;
  amount?: number;
  method?: string;
  createdAt?: string;
  cuotaNumber?: number | null;
  entityName?: string;
  entityType?: string;
};

const methodLabel = (m: string) =>
  m === "YAPE" ? "Yape" : m === "PLIN" ? "Plin" : m === "CARD" ? "Tarjeta" : "Transferencia";

export default function ValidatePage() {
  const params = useParams<{ receiptCode: string }>();
  const code = decodeURIComponent(params?.receiptCode || "");
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/validate/${encodeURIComponent(code)}`)
      .then((r) => r.json())
      .then(setResult)
      .catch(() => setResult({ valid: false }))
      .finally(() => setLoading(false));
  }, [code]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-card-border border-t-accent" />
      </div>
    );
  }

  if (!result?.valid) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="max-w-md text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--danger-soft)] text-[var(--danger)]">
            <XIcon width={26} height={26} />
          </span>
          <h1 className="mt-4 text-lg font-semibold text-foreground">Constancia no válida</h1>
          <p className="mt-1 text-sm text-muted">
            No encontramos un pago con el código {code}. Verifica el QR o el código ingresado.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="max-w-md w-full">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--success-soft)] text-[var(--success)]">
            <CheckIcon width={26} height={26} />
          </span>
          <h1 className="mt-4 text-lg font-semibold text-foreground">Constancia auténtica</h1>
          <p className="mt-1 text-sm text-muted">Pago verificado en PlazoPago</p>
        </div>
        <div className="mt-5 space-y-3 rounded-xl border border-card-border bg-surface px-4 py-3 text-sm">
          <Detail label="Código" value={result.receiptCode!} />
          <Detail label="Entidad" value={result.entityName!} />
          <Detail label="Monto" value={`S/ ${result.amount!.toFixed(2)}`} />
          <Detail label="Método" value={methodLabel(result.method!)} />
          {result.cuotaNumber ? <Detail label="Concepto" value={`Cuota ${result.cuotaNumber}`} /> : null}
          <Detail label="Fecha" value={new Date(result.createdAt!).toLocaleString("es-PE")} />
        </div>
        <div className="mt-4 flex items-center justify-center gap-2 text-xs text-muted">
          <ShieldIcon width={14} height={14} />
          Validación sin datos personales del contribuyente.
        </div>
      </Card>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}