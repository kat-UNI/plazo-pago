"use client";

import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { LogoutIcon, ShieldIcon, SunIcon } from "@/components/ui/Icons";

export default function SettingsPage() {
  const router = useRouter();

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Apariencia</h2>
            <p className="mt-0.5 text-xs text-muted">Elige entre modo claro y oscuro. Se guarda en este dispositivo.</p>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <SunIcon width={18} height={18} />
          </span>
        </div>
        <div className="mt-4 flex items-center justify-between rounded-xl border border-card-border bg-surface px-4 py-3">
          <div>
            <p className="text-sm font-medium text-foreground">Tema de la interfaz</p>
            <p className="text-xs text-muted">Cambia sin recargar la página.</p>
          </div>
          <ThemeToggle />
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Sesión</h2>
            <p className="mt-0.5 text-xs text-muted">Cierra tu sesión en este dispositivo de forma segura.</p>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <ShieldIcon width={18} height={18} />
          </span>
        </div>
        <Button variant="danger" className="mt-4 w-full sm:w-auto" onClick={logout}>
          <LogoutIcon width={16} height={16} />
          Cerrar sesión
        </Button>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-foreground">Aplicación</h2>
        <p className="mt-0.5 text-xs text-muted">PlazoPago · PWA instalable para gestionar tus tributos.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-card-border bg-surface px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Versión</p>
            <p className="mt-0.5 text-sm font-medium text-foreground">1.0.0</p>
          </div>
          <div className="rounded-xl border border-card-border bg-surface px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Instalación</p>
            <p className="mt-0.5 text-sm font-medium text-foreground">Disponible como app</p>
          </div>
        </div>
      </Card>
    </div>
  );
}
