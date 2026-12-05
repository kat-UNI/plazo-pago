"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ShieldIcon } from "@/components/ui/Icons";

type Log = {
  id: string;
  action: string;
  createdAt: string;
  ip?: string | null;
  metadata?: Record<string, unknown> | null;
  user?: { fullName: string; dniRuc: string } | null;
};

function displayUser(user?: { fullName: string; dniRuc: string } | null) {
  if (!user) return "Sistema";
  const name = user.fullName || "Usuario";
  const dni = user.dniRuc || "-";
  return `${name} (DNI ${dni})`;
}

function recursoDe(action: string, meta?: Record<string, unknown> | null): string {
  const m = meta || {};
  if (typeof m.resource === "string") return m.resource;
  if (typeof m.path === "string") return m.path;
  switch (action) {
    case "LOGIN_SUCCESS":
    case "LOGIN_FAILED":
      return "/login";
    case "LOGOUT":
      return "/logout";
    case "REGISTER":
      return "/register";
    case "UNAUTHORIZED_ACCESS":
    case "PAYMENT":
    case "INSTALLMENT_PAYMENT":
    case "PAYMENT_REJECTED":
      return "/pagar";
    case "PAYMENT_CONFIRMATION_EMAIL":
      return "/historial";
    case "DEBT_REMINDER_EMAIL":
    case "DEBT_REMINDER_SMS":
      return "/notificaciones";
    case "ASSIGN_DEBT":
    case "ASSIGN_DEBT_PENDING":
      return "/admin";
    case "CREATE_INSTALLMENT":
    case "INSTALLMENT_AUTODEBIT_ENABLED":
    case "INSTALLMENT_AUTODEBIT_DISABLED":
    case "INSTALLMENT_AUTODEBIT_PAID":
      return "/installments";
    default:
      if (action.includes("LOGIN")) return "/login";
      if (action.includes("PAYMENT")) return "/pagar";
      if (action.includes("INSTALLMENT")) return "/installments";
      return action || "-";
  }
}

function eventoDe(action: string): { label: string; color: "red" | "green" | "indigo" } {
  if (action.includes("BLOQUEO") || action.includes("LOCK")) {
    return { label: "Bloqueo", color: "red" };
  }
  switch (action) {
    case "LOGIN_SUCCESS":
      return { label: "Acceso exitoso", color: "indigo" };
    case "LOGIN_FAILED":
      return { label: "Fallo de login", color: "red" };
    case "UNAUTHORIZED_ACCESS":
      return { label: "Denegado", color: "red" };
    case "PAYMENT_REJECTED":
      return { label: "Pago rechazado", color: "red" };
    case "PAYMENT":
    case "INSTALLMENT_PAYMENT":
      return { label: "Pago exitoso", color: "indigo" };
    case "PAYMENT_CONFIRMATION_EMAIL":
    case "DEBT_REMINDER_EMAIL":
      return { label: "Envío de correo", color: "green" };
    case "DEBT_REMINDER_SMS":
      return { label: "Envío de SMS", color: "green" };
    case "LOGOUT":
      return { label: "Cierre de sesión", color: "indigo" };
    case "REGISTER":
      return { label: "Registro", color: "indigo" };
    case "ASSIGN_DEBT":
    case "ASSIGN_DEBT_PENDING":
      return { label: "Asignación de deuda", color: "indigo" };
    case "CREATE_INSTALLMENT":
      return { label: "Fraccionamiento", color: "indigo" };
    case "INSTALLMENT_AUTODEBIT_ENABLED":
    case "INSTALLMENT_AUTODEBIT_DISABLED":
    case "INSTALLMENT_AUTODEBIT_PAID":
      return { label: "Débito automático", color: "indigo" };
    default:
      if (action.includes("FAILED") || action.includes("UNAUTHORIZED") || action.includes("DENIED") || action.includes("REJECT")) {
        return { label: "Denegado", color: "red" };
      }
      if (action.includes("EMAIL") || action.includes("NOTIF") || action.includes("SMS")) {
        return { label: "Envío de correo", color: "green" };
      }
      if (action.includes("SUCCESS") || action.includes("LOGIN")) {
        return { label: "Acceso exitoso", color: "indigo" };
      }
      return { label: "Evento", color: "indigo" };
  }
}

export default function AuditPage() {
  const router = useRouter();
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [error, setError] = useState("");

  const fetchLogs = useCallback(
    async (from: string, to: string) => {
      setError("");
      const params = new URLSearchParams();
      if (from) params.set("dateFrom", from);
      if (to) params.set("dateTo", to);
      try {
        const r = await fetch(`/api/audit?${params.toString()}`);
        if (r.status === 401) {
          router.push("/login");
          return;
        }
        if (r.status === 403) {
          router.push("/acceso-denegado");
          return;
        }
        const d = await r.json();
        if (!r.ok) {
          setError(d?.error || "No se pudieron cargar los registros");
          setLogs([]);
          return;
        }
        setLogs(d.logs || []);
      } catch {
        setError("Error de conexión. Intenta nuevamente.");
        setLogs([]);
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  useEffect(() => {
    const id = setTimeout(() => {
      void fetchLogs("", "");
    }, 0);
    return () => clearTimeout(id);
  }, [fetchLogs]);

  const onFilter = () => {
    setLoading(true);
    void fetchLogs(dateFrom, dateTo);
  };

  return (
    <div className="space-y-5">
      <div className="mb-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Registro de auditoría</h1>
        <p className="mt-1 text-sm text-muted">Solo lectura · visible solo para el rol Administrador</p>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-muted">Desde</label>
            <input
              type="date"
              className="w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-accent focus:ring-4 focus:ring-[var(--accent-soft)]"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-muted">Hasta</label>
            <input
              type="date"
              className="w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-accent focus:ring-4 focus:ring-[var(--accent-soft)]"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
          <div>
            <button
              type="button"
              onClick={onFilter}
              className="w-full rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover sm:w-auto"
            >
              Filtrar
            </button>
          </div>
        </div>
      </Card>

      <Card className="p-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-card-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Eventos de auditoría</h2>
            <p className="mt-0.5 text-xs text-muted">Registros del sistema (solo lectura)</p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-muted">
            <ShieldIcon width={17} height={17} />
          </span>
        </div>

        {error && (
          <div className="border-b border-card-border px-5 py-3 text-sm text-[var(--danger)]">{error}</div>
        )}

        {loading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-surface" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <p className="py-14 text-center text-sm text-muted">Sin registros.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[680px] text-left text-sm">
              <thead className="bg-slate-900/60 text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-5 py-3 font-semibold">Fecha y hora</th>
                  <th className="px-5 py-3 font-semibold">Usuario</th>
                  <th className="px-5 py-3 font-semibold">Recurso</th>
                  <th className="px-5 py-3 font-semibold">IP</th>
                  <th className="px-5 py-3 font-semibold">Evento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border">
                {logs.map((l) => {
                  const ev = eventoDe(l.action);
                  return (
                    <tr key={l.id} className="hover:bg-surface/40">
                      <td className="whitespace-nowrap px-5 py-3.5 text-foreground">
                        {new Date(l.createdAt).toLocaleString("es-PE")}
                      </td>
                      <td className="px-5 py-3.5 text-foreground">{displayUser(l.user)}</td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-foreground">
                        {recursoDe(l.action, l.metadata)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-muted">{l.ip || "-"}</td>
                      <td className="px-5 py-3.5">
                        <Badge color={ev.color}>{ev.label}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
