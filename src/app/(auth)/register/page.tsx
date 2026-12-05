"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

import { AlertIcon, CheckIcon, SearchIcon, ShieldIcon } from "@/components/ui/Icons";

const policies = [
  "Validamos tu identidad con RENIEC y SUNAT",
  "Tus datos se usan solo para gestionar tus tributos",
  "Puedes consultar y pagar desde cualquier dispositivo",
];

export default function RegisterPage() {
  const router = useRouter();
  const [dniRuc, setDniRuc] = useState("");
  const [fullName, setFullName] = useState("");
  const [looking, setLooking] = useState(false);
  const [looked, setLooked] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const doLookup = async () => {
    if (!/^\d{8}$|^\d{11}$/.test(dniRuc)) {
      setError("Ingresa un DNI (8 dígitos) o RUC (11 dígitos) válido.");
      return;
    }
    setError("");
    setLooking(true);
    try {
      const res = await fetch(`/api/lookup/${dniRuc}`);
      const data = await res.json();
      if (res.ok && data.data?.fullName) {
        setFullName(data.data.fullName);
      } else {
        setError("No pudimos verificar tu documento. Intenta nuevamente.");
      }
    } catch {
      setError("No pudimos verificar tu documento. Intenta nuevamente.");
    } finally {
      setLooking(false);
      setLooked(true);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dniRuc: dniRuc.trim(), email, password, fullName }),
      });
      const data = await res.json();
      if (res.ok) router.push("/dashboard");
      else setError(data.error || "No pudimos crear tu cuenta");
    } catch {
      setError("Error de conexión. Intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-bg min-h-screen">
      <div className="relative mx-auto grid min-h-screen max-w-6xl lg:grid-cols-2">
        <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6">
          <ThemeToggle />
        </div>

        <section className="hidden flex-col justify-between p-12 lg:flex">
          <div className="leading-tight">
            <span className="block text-2xl font-bold tracking-tight text-accent">PlazoPago</span>
            <span className="block text-xs font-medium text-muted">Tributos al día</span>
          </div>

          <div className="max-w-md">
            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-foreground">
              Crea tu cuenta en minutos.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Autocompletamos tus datos de forma segura para que empieces a gestionar tus tributos al instante.
            </p>
            <ul className="mt-8 space-y-3">
              {policies.map((p) => (
                <li key={p} className="flex items-start gap-3 text-sm text-foreground">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                    <CheckIcon width={12} height={12} />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
          </div>

          <p className="flex items-center gap-2 text-xs text-muted">
            <ShieldIcon width={14} height={14} />
            Conexión segura y cifrada.
          </p>
        </section>

        <section className="flex items-center justify-center p-3 sm:p-8">
          <Card className="w-full max-w-md p-5 sm:p-8">
            <div className="mb-6 lg:hidden">
              <h1 className="text-2xl font-bold tracking-tight text-accent">PlazoPago</h1>
            </div>

            <div className="mb-6">
              <h1 className="text-xl font-semibold tracking-tight text-foreground">Crear cuenta</h1>
              <p className="mt-1 text-sm text-muted">Completa tus datos para comenzar.</p>
            </div>

            <form onSubmit={submit} className="space-y-4">
              <div className="flex flex-col gap-2 min-[360px]:flex-row min-[360px]:items-end">
                <div className="flex-1">
                  <Input
                    label="DNI o RUC"
                    inputMode="numeric"
                    value={dniRuc}
                    onChange={(e) => {
                      setDniRuc(e.target.value);
                      setFullName("");
                      setLooked(false);
                    }}
                    placeholder="12345678"
                  />
                </div>
                <Button type="button" variant="outline" onClick={doLookup} loading={looking} className="w-full min-[360px]:mb-[1px] min-[360px]:w-auto">
                  <SearchIcon width={16} height={16} />
                  Buscar
                </Button>
              </div>

              <Input
                label="Nombre completo"
                value={fullName}
                readOnly
                placeholder="Se autocompleta con RENIEC/SUNAT"
                className="cursor-not-allowed opacity-70"
                required
              />
              {looked && fullName && (
                <p className="-mt-2 flex items-center gap-1.5 text-xs font-medium text-[var(--success)]">
                  <CheckIcon width={13} height={13} />
                  Datos verificados correctamente
                </p>
              )}

              <Input
                label="Correo electrónico"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                required
              />
              <Input
                label="Contraseña"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                minLength={8}
                required
              />

              {error && (
                <div className="flex items-start gap-2 rounded-xl bg-[var(--danger-soft)] px-3 py-2.5 text-sm text-[var(--danger)]">
                  <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" className="w-full" loading={loading} size="lg" disabled={!looked}>
                Crear cuenta
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-muted">
              ¿Ya tienes cuenta?{" "}
              <Link href="/login" className="font-semibold text-accent hover:underline">
                Inicia sesión
              </Link>
            </p>
          </Card>
        </section>
      </div>
    </div>
  );
}
