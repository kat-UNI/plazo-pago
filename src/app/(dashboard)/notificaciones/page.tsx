"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { AlertIcon, BellIcon, CheckIcon } from "@/components/ui/Icons";

type ReminderLog = {
  id: string;
  action: string;
  createdAt: string;
  metadata?: {
    channel?: string;
    reminderType?: string;
    debtId?: string;
    entity?: string;
    amount?: number;
    dueDate?: string;
    status?: string;
    sentAt?: string;
    provider?: string;
    subject?: string;
    message?: string;
    detail?: string;
    to?: string;
    simulated?: boolean;
    testRun?: boolean;
    previewUrl?: string | null;
  } | null;
};

type Attempt = {
  channel: "email" | "sms";
  reminderType: "5_DAYS" | "1_DAY";
  debtId: string;
  entity: string;
  amount: number;
  dueDate: string;
  status: string;
  sentAt: string;
  detail: string;
  provider?: string;
};

type UpcomingDebt = {
  id: string;
  entity: string;
  description?: string | null;
  amount: number;
  dueDate: string;
  daysUntil: number;
};

const money = (n?: number) => `S/ ${Number(n || 0).toFixed(2)}`;
const dateLabel = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("es-PE", { timeZone: "UTC" }) : "-";
const dateTimeLabel = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("es-PE") : "-";

function channelLabel(action: string, meta?: ReminderLog["metadata"]) {
  if (meta?.channel === "sms" || action === "DEBT_REMINDER_SMS") return "SMS";
  if (meta?.channel === "email" || action === "DEBT_REMINDER_EMAIL") return "Correo";
  return action;
}

function statusColor(status?: string): "green" | "amber" | "red" | "indigo" | "slate" {
  const s = (status || "").toLowerCase();
  if (s === "sent" || s === "simulated") return "green";
  if (s === "preview") return "amber";
  if (s === "failed") return "red";
  return "slate";
}

function statusText(status?: string) {
  const s = (status || "").toLowerCase();
  if (s === "sent") return "Enviado";
  if (s === "simulated") return "Simulado";
  if (s === "preview") return "Preview";
  if (s === "failed") return "Fallido";
  return status || "-";
}

export default function NotificacionesPage() {
  const [logs, setLogs] = useState<ReminderLog[]>([]);
  const [upcoming, setUpcoming] = useState<UpcomingDebt[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string>("");
  const [lastAttempts, setLastAttempts] = useState<Attempt[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/reminders");
      const data = await res.json();
      if (res.ok) {
        setLogs(data.logs || []);
        setUpcoming(data.upcomingDebts || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  const run = async (simulate: boolean) => {
    setRunning(true);
    setMessage("");
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ simulate }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error || "No se pudieron procesar los recordatorios");
        return;
      }
      setMessage(data.message || "Recordatorios procesados");
      setLastAttempts(data.attempts || []);
      await load();
    } catch {
      setMessage("Error de conexión. Intenta nuevamente.");
    } finally {
      setRunning(false);
    }
  };

  const previewDebt = upcoming[0];
  const previewEntity = previewDebt?.entity || "Entidad";
  const previewAmount = previewDebt ? money(previewDebt.amount) : "S/ 0.00";
  const previewDue = previewDebt ? dateLabel(previewDebt.dueDate) : "dd/mm/aaaa";
  const previewSms = previewDebt
    ? `PlazoPago: mañana vence tu deuda con ${previewDebt.entity} (S/ ${Number(previewDebt.amount).toFixed(2)}). Paga en plazopago.pe`
    : "PlazoPago: mañana vence tu deuda con [Entidad] (S/ [Monto]). Paga en plazopago.pe";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Recordatorios de vencimiento</h1>
          <p className="mt-1 text-sm text-muted">
            Se envían 5 días y 1 día antes, solo si la deuda sigue pendiente.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void run(true)} loading={running} disabled={running}>
            Simular recordatorios (prueba)
          </Button>
          <Button onClick={() => void run(false)} disabled={running}>
            Ejecutar según fechas
          </Button>
        </div>
      </div>

      {message && (
        <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-sm text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-100">
          <CheckIcon width={16} height={16} className="mt-0.5 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-0 overflow-hidden">
          <div className="border-b border-card-border bg-surface/50 px-5 py-4">
            <h2 className="text-sm font-semibold text-foreground">Correo · 5 días antes</h2>
          </div>
          <div className="p-5 space-y-4">
            <div className="rounded-xl border border-card-border bg-white dark:bg-slate-900/40 overflow-hidden">
              <div className="bg-accent px-4 py-3 text-white">
                <p className="text-sm font-semibold">Tu deuda vence en 5 días</p>
              </div>
              <div className="p-4 space-y-3 text-sm">
                <p className="text-foreground">Hola <span className="font-medium">Contribuyente</span>,</p>
                <p className="text-muted">Te recordamos que tienes una deuda próxima a vencer:</p>
                <div className="rounded-lg border border-card-border bg-surface/60 p-3 text-sm">
                  <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-1"><span className="text-muted">Entidad:</span><span className="min-w-0 break-words text-right font-medium text-foreground">{previewEntity}</span></div>
                  <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-1"><span className="text-muted">Monto:</span><span className="font-medium text-foreground">{previewAmount}</span></div>
                  <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-1"><span className="text-muted">Fecha de vencimiento:</span><span className="font-medium text-foreground">{previewDue}</span></div>
                </div>
                {previewDebt ? (
                  <Link href={`/pagar/${previewDebt.id}`} className="inline-flex items-center rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white">
                    Pagar ahora
                  </Link>
                ) : (
                  <span className="inline-flex items-center rounded-lg bg-accent/60 px-4 py-2 text-sm font-medium text-white cursor-not-allowed">
                    Pagar ahora
                  </span>
                )}
                <p className="text-[11px] text-muted">
                  {previewDebt ? "Vista previa con datos reales de una deuda por vencer." : "Vista previa (el contenido real se personaliza por deuda y usuario)."}
                </p>
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-0 overflow-hidden">
          <div className="border-b border-card-border bg-surface/50 px-5 py-4">
            <h2 className="text-sm font-semibold text-foreground">SMS · 1 día antes</h2>
          </div>
          <div className="p-5 space-y-3">
            <div className="rounded-2xl border border-card-border bg-surface/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted mb-2">Mensaje simulado</p>
              <p className="text-sm text-foreground leading-relaxed">
                {previewSms}
              </p>
            </div>
            <div className="flex gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-sm text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-100">
              <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
              <p>El SMS se registra como simulado (sin proveedor SMS real). El correo se intenta enviar y se registra con su estado.</p>
            </div>
          </div>
        </Card>
      </div>

      <Card className="p-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-card-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Deudas por vencer (próximos 5 días)</h2>
            <p className="mt-0.5 text-xs text-muted">Deudas pendientes/vigentes reales que recibirán recordatorio</p>
          </div>
        </div>
        {loading ? (
          <div className="space-y-3 p-5">
            {[1, 2].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-surface" />
            ))}
          </div>
        ) : upcoming.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-muted">
              <BellIcon width={20} height={20} />
            </span>
            <p className="text-sm font-medium text-foreground">No hay deudas pendientes por vencer en los próximos 5 días</p>
            <p className="text-xs text-muted">Cuando existan, aparecerán aquí.</p>
          </div>
        ) : (
          <div className="divide-y divide-card-border">
            {upcoming.map((d) => (
              <div key={d.id} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge color={d.daysUntil <= 1 ? "amber" : "indigo"}>
                      {d.daysUntil === 0 ? "Vence hoy" : d.daysUntil === 1 ? "Vence en 1 día" : `Vence en ${d.daysUntil} días`}
                    </Badge>
                    <span className="text-sm font-medium text-foreground">{d.entity}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {money(d.amount)} · vence {dateLabel(d.dueDate)}
                  </p>
                </div>
                <Link href={`/pagar/${d.id}`} className="inline-flex items-center rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-white sm:shrink-0">
                  Pagar ahora
                </Link>
              </div>
            ))}
          </div>
        )}
      </Card>

      {lastAttempts.length > 0 && (
        <Card className="p-0 overflow-hidden">
          <div className="flex items-center justify-between border-b border-card-border px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Resultado de la última prueba/ejecución</h2>
              <p className="mt-0.5 text-xs text-muted">Intentos de esta sesión (la simulación no se guarda en el registro)</p>
            </div>
          </div>
          <div className="divide-y divide-card-border">
            {lastAttempts.map((a, i) => (
              <div key={`${a.debtId}-${a.channel}-${a.reminderType}-${i}`} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge color={a.channel === "sms" ? "indigo" : "amber"}>{a.channel === "sms" ? "SMS · 1 día" : "Correo · 5 días"}</Badge>
                    <Badge color={statusColor(a.status)}>{statusText(a.status)}</Badge>
                    <span className="text-sm font-medium text-foreground">{a.entity}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {money(a.amount)} · vence {dateLabel(a.dueDate)} · {dateTimeLabel(a.sentAt)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{a.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="p-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-card-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Registro de envíos</h2>
            <p className="mt-0.5 text-xs text-muted">Envíos reales registrados (canal, fecha/hora, deuda, estado)</p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-muted">
            <BellIcon width={17} height={17} />
          </span>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-surface" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-muted">
              <BellIcon width={20} height={20} />
            </span>
            <p className="text-sm font-medium text-foreground">Sin recordatorios registrados</p>
            <p className="text-xs text-muted">Aún no se han enviado recordatorios reales para deudas por vencer.</p>
          </div>
        ) : (
          <div className="max-h-[60vh] divide-y divide-card-border overflow-y-auto">
            {logs.map((l) => {
              const m = l.metadata || {};
              const status = m.status;
              return (
                <div key={l.id} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge color={channelLabel(l.action, m) === "SMS" ? "indigo" : "amber"}>
                        {channelLabel(l.action, m)}{m.reminderType === "5_DAYS" ? " · 5 días" : m.reminderType === "1_DAY" ? " · 1 día" : ""}
                      </Badge>
                      <Badge color={statusColor(status)}>{statusText(status)}</Badge>
                      <span className="truncate text-sm font-medium text-foreground">
                        {m.entity || "Deuda"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {money(m.amount)} · vence {dateLabel(m.dueDate)} · {dateTimeLabel(m.sentAt || l.createdAt)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {m.subject ? `Asunto: ${m.subject}` : m.message ? m.message : m.provider ? `Proveedor: ${m.provider}` : ""}
                    </p>
                  </div>
                  <span className="hidden shrink-0 text-xs text-muted sm:block">{m.debtId ? `Deuda ${m.debtId.slice(-6)}` : ""}</span>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted">
        <AlertIcon width={13} height={13} />
        Los envíos reales dependen de la configuración de correo; el SMS es simulado.
      </p>
    </div>
  );
}
