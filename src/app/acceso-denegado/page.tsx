import { Card } from "@/components/ui/Card";
import { ShieldIcon, XIcon } from "@/components/ui/Icons";
import Link from "next/link";

export default function AccessDeniedPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="max-w-md text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--danger-soft)] text-[var(--danger)]">
          <XIcon width={26} height={26} />
        </span>
        <h1 className="mt-4 text-lg font-semibold text-foreground">Acceso denegado</h1>
        <p className="mt-1 text-sm text-muted">
          No tienes permiso para consultar este recurso.
        </p>
        <Link
          href="/dashboard"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-accent px-4 text-sm font-medium text-white"
        >
          Volver al inicio
        </Link>
        <div className="mt-4 flex items-center justify-center gap-2 text-xs text-muted">
          <ShieldIcon width={14} height={14} />
          PlazoPago · Seguridad
        </div>
      </Card>
    </div>
  );
}