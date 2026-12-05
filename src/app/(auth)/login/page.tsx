"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

import { AlertIcon, CheckIcon } from "@/components/ui/Icons";

const features = [
  "SUNAT, SAT y municipalidades en una sola cuenta",
  "Paga y obtén tu constancia con código QR",
  "Fracciona tus deudas en cuotas a tu medida",
];

const demoAccounts = [
  { label: "Contribuyente", dniRuc: "46027897", password: "password123" },
  { label: "Contribuyente", dniRuc: "12345678", password: "password123" },
  { label: "Administrador", dniRuc: "10000000", password: "Admin123!" },
];

function formatCountdown(ms: number) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function LoginPage() {
  const router = useRouter();
  const [dniRuc, setDniRuc] = useState("");
  const [docType, setDocType] = useState<"DNI" | "RUC">("DNI");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [lockedDniRuc, setLockedDniRuc] = useState("");
  const [now, setNow] = useState(() => Date.now());

  const remainingMs = lockedUntil ? Math.max(0, lockedUntil - now) : 0;
  const blocked = lockedUntil !== null && remainingMs > 0;

  useEffect(() => {
    if (!lockedUntil) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= lockedUntil) {
        setLockedUntil(null);
        setLockedDniRuc("");
        setError("");
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [lockedUntil]);

  const fillDemo = (account: (typeof demoAccounts)[number]) => {
    setDocType("DNI");
    setDniRuc(account.dniRuc);
    setPassword(account.password);
    setError("");
    setLockedUntil(null);
    setLockedDniRuc("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (blocked) return;
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dniRuc: dniRuc.trim(), password }),
      });
      const data = await res.json();
      if (res.ok) {
        const me = await fetch("/api/auth/me").then((r) => r.json()).catch(() => null);
        router.push(me?.user?.role === "ADMIN" ? "/admin" : "/debts");
      } else if (data.lockedUntil) {
        setNow(Date.now());
        setLockedUntil(new Date(data.lockedUntil).getTime());
        setLockedDniRuc(dniRuc.trim());
        setError("");
      } else {
        setError(data.error || "No pudimos iniciar sesión");
      }
    } catch {
      setError("Error de conexión. Intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-bg min-h-screen">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-6 sm:px-6 sm:py-8 lg:px-12">
        <div className="flex items-center justify-between">
          <div className="leading-tight">
            <span className="block text-2xl font-bold tracking-tight">
              <span className="text-slate-900 dark:text-slate-100">Plazo</span>
              <span className="text-blue-600">Pago</span>
            </span>
            <span className="block text-xs font-medium text-muted">Tributos al día</span>
          </div>
          <ThemeToggle />
        </div>

        <div className="mx-auto grid max-w-6xl flex-1 items-center gap-8 px-0 py-8 sm:px-6 sm:py-12 lg:grid-cols-2 lg:gap-12">
          <section className="hidden flex-col justify-center space-y-6 lg:flex">
            <div className="max-w-md space-y-6">
              <h2 className="text-3xl font-semibold leading-tight tracking-tight text-foreground">
                Tus tributos, en un solo lugar.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Consulta tus deudas, paga en segundos y mantén tus constancias siempre a mano.
              </p>
              <ul className="mt-8 space-y-3">
                {features.map((f) => (
                  <li key={f} className="flex items-start gap-3 text-sm text-foreground">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                      <CheckIcon width={12} height={12} />
                    </span>
                    {f}
                  </li>
                ))}
              </ul>
            </div>

            <p className="text-xs text-muted">Hecho para contribuyentes del Perú.</p>
          </section>

          <section className="flex items-center justify-center p-0 sm:p-8">
            <Card className="w-full max-w-md p-5 sm:p-8">
              <div className="mb-6 text-center">
                <h1 className="text-2xl font-bold tracking-tight">
                  <span className="text-slate-900 dark:text-slate-100">Plazo</span>
                  <span className="text-blue-600">Pago</span>
                </h1>
                <p className="mt-1 text-sm text-muted">Consulta y paga tus deudas con el Estado</p>
              </div>

              {blocked && (
                <div
                  aria-live="polite"
                  className="mb-4 flex items-start gap-2 rounded-xl border border-dashed border-orange-400 bg-orange-50 px-3 py-3 text-sm text-orange-900 dark:border-orange-500/60 dark:bg-orange-500/10 dark:text-orange-100"
                >
                  <AlertIcon width={16} height={16} className="mt-0.5 shrink-0 text-orange-600 dark:text-orange-300" />
                  <p>
                    Cuenta bloqueada. Superaste 3 intentos fallidos. Inténtalo de nuevo en{" "}
                    <span className="font-semibold tabular-nums">{formatCountdown(remainingMs)}</span> minutos o{" "}
                    <Link
                      href="/forgot-password"
                      className="font-semibold text-orange-800 underline hover:text-orange-950 dark:text-orange-100"
                    >
                      recupera tu contraseña
                    </Link>
                    .
                  </p>
                </div>
              )}

              <form onSubmit={submit} className="space-y-4">
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface p-1">
                  <button
                    type="button"
                    onClick={() => setDocType("DNI")}
                    className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                      docType === "DNI" ? "bg-blue-600 text-white hover:bg-blue-700" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    DNI
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocType("RUC")}
                    className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                      docType === "RUC" ? "bg-blue-600 text-white hover:bg-blue-700" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    RUC
                  </button>
                </div>
                <Input
                  label={docType === "DNI" ? "DNI (8 dígitos)" : "RUC (11 dígitos)"}
                  inputMode="numeric"
                  autoComplete="username"
                  value={dniRuc}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, "").slice(0, docType === "DNI" ? 8 : 11);
                    setDniRuc(value);
                    if (lockedUntil && value !== lockedDniRuc) {
                      setLockedUntil(null);
                      setLockedDniRuc("");
                      setError("");
                    }
                  }}
                  placeholder={docType === "DNI" ? "12345678" : "20123456789"}
                  required
                />
                <Input
                  label="Contraseña"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
                {error && (
                  <div className="flex items-start gap-2 rounded-xl bg-[var(--danger-soft)] px-3 py-2.5 text-sm text-[var(--danger)]">
                    <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
                <Button
                  type="submit"
                  disabled={loading || blocked}
                  className={`w-full text-white ${
                    blocked
                      ? "cursor-not-allowed bg-slate-300 text-slate-600 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-400 dark:hover:bg-slate-700"
                      : "bg-blue-600 hover:bg-blue-700"
                  }`}
                  loading={loading}
                  size="lg"
                >
                  {blocked ? "Ingresar (bloqueado)" : "Ingresar"}
                </Button>
              </form>

              <p className="mt-2 text-center text-sm">
                <Link href="/forgot-password" className="font-semibold text-slate-900 hover:underline dark:text-slate-100">
                  ¿Olvidaste tu contraseña?
                </Link>
              </p>
              <p className="mt-4 text-center text-sm text-muted">
                ¿No tienes cuenta?{" "}
                <Link href="/register" className="font-semibold text-blue-600 hover:underline">
                  Regístrate
                </Link>
              </p>

              <div className="mt-5 rounded-xl border border-dashed border-blue-300/70 bg-blue-50/60 p-3 dark:border-blue-500/40 dark:bg-blue-500/10">
                <p className="text-center text-[11px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                  Cuentas de prueba
                </p>
                <div className="mt-2 space-y-1.5">
                  {demoAccounts.map((account) => (
                    <button
                      key={account.dniRuc}
                      type="button"
                      onClick={() => fillDemo(account)}
                      className="flex w-full items-center justify-between gap-3 rounded-lg border border-card-border bg-surface px-2.5 py-1.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800"
                    >
                      <span className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                          {account.label}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-foreground">
                          {account.dniRuc} · {account.password}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] font-semibold text-blue-600 dark:text-blue-300">Usar</span>
                    </button>
                  ))}
                </div>
              </div>

              <p className="mt-4 text-center text-xs text-muted">
                Sesión cifrada · se cierra tras 15 minutos de inactividad
              </p>
            </Card>
          </section>
        </div>
      </div>
    </div>
  );
}
