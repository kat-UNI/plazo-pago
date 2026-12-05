"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { AlertIcon, ArrowRightIcon, BellIcon, CheckIcon, UserIcon, XIcon } from "@/components/ui/Icons";

type Me = {
  fullName: string;
  dniRuc: string;
  email: string;
  role: string;
  taxpayerType: string;
};

export default function ProfilePage() {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwLoading, setPwLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUser(d?.user ?? null))
      .finally(() => setLoading(false));
  }, []);

  const rules = {
    length: newPassword.length >= 8,
    upperLower: /[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword),
    number: /\d/.test(newPassword),
  };
  const allRules = rules.length && rules.upperLower && rules.number;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setOk(false);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setMsg("Completa todos los campos");
      return;
    }
    if (!allRules) {
      setMsg("La nueva contraseña no cumple las reglas de seguridad");
      return;
    }
    if (newPassword !== confirmPassword) {
      setMsg("Las contraseñas no coinciden");
      return;
    }

    setPwLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        setOk(true);
        setMsg(data.message || "Contraseña actualizada correctamente.");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        setMsg(data.error || "No se pudo cambiar la contraseña");
      }
    } catch {
      setMsg("Error de conexión. Intenta nuevamente.");
    } finally {
      setPwLoading(false);
    }
  };

  const initials = user?.fullName?.trim()?.charAt(0).toUpperCase() || "?";
  const isAdmin = user?.role === "ADMIN";

  return (
    <div className="space-y-5">
      <div className="mb-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Mi perfil</h1>
        <p className="mt-1 text-sm text-muted">Información de tu cuenta</p>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="h-32 animate-pulse rounded-2xl bg-surface" />
          <div className="h-56 animate-pulse rounded-2xl bg-surface" />
        </div>
      ) : !user ? (
        <Card className="flex flex-col items-center gap-2 py-12 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-muted">
            <UserIcon width={20} height={20} />
          </span>
          <p className="text-sm font-medium text-foreground">No pudimos cargar tus datos</p>
          <p className="text-xs text-muted">Vuelve a iniciar sesión e intenta de nuevo.</p>
        </Card>
      ) : (
        <>
          <Card className="flex flex-col items-center gap-3 p-6 text-center sm:flex-row sm:text-left">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xl font-semibold text-accent">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold tracking-tight text-foreground">{user.fullName}</p>
              <p className="mt-0.5 text-sm text-muted">DNI/RUC {user.dniRuc}</p>
              <div className="mt-2 flex flex-wrap justify-center gap-2 sm:justify-start">
                <Badge color={isAdmin ? "indigo" : "green"}>{isAdmin ? "Administrador" : "Contribuyente"}</Badge>
                <Badge color="slate">
                  {user.taxpayerType === "JURIDICAL" ? "Persona jurídica" : "Persona natural"}
                </Badge>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-foreground">Datos personales</h2>
            <p className="mt-0.5 text-xs text-muted">Información registrada en tu cuenta de PlazoPago.</p>

            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <Detail label="Nombre completo" value={user.fullName} />
              <Detail label="DNI / RUC" value={user.dniRuc} />
              <Detail label="Correo electrónico" value={user.email} />
              <Detail
                label="Tipo de contribuyente"
                value={user.taxpayerType === "JURIDICAL" ? "Persona jurídica" : "Persona natural"}
              />
              <Detail label="Rol" value={isAdmin ? "Administrador" : "Contribuyente"} />
            </dl>

            <p className="mt-5 rounded-xl border border-card-border bg-surface px-4 py-3 text-xs text-muted">
              Si algún dato no coincide con tu información oficial, contacta a tu municipalidad para actualizarlo.
            </p>
          </Card>

          <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <BellIcon width={20} height={20} />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-foreground">Recordatorios de vencimiento</h2>
                <p className="mt-0.5 text-xs text-muted">
                  Elige el canal y la anticipación con la que quieres recibir tus avisos de pago.
                </p>
              </div>
            </div>
            <Link
              href="/profile/recordatorios"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-card-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-surface"
            >
              Configurar
              <ArrowRightIcon width={16} height={16} />
            </Link>
          </Card>
        </>
      )}

      <div className="pt-2">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">Cambiar contraseña</h2>
        <p className="mt-1 text-sm text-muted">Actualiza la contraseña de tu cuenta</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <form onSubmit={submit} className="space-y-4">
            <Input
              label="Contraseña actual"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <Input
              label="Nueva contraseña"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
            <Input
              label="Confirmar nueva contraseña"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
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

            <Button type="submit" loading={pwLoading} disabled={pwLoading} className="w-full" size="lg">
              Guardar cambios
            </Button>
          </form>
        </Card>

        <Card className="space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Reglas de contraseña</h2>
            <p className="mt-0.5 text-xs text-muted">La nueva contraseña debe cumplir lo siguiente:</p>
          </div>
          <ul className="space-y-3">
            <RuleItem ok={rules.length} label="Mínimo 8 caracteres" />
            <RuleItem ok={rules.upperLower} label="Una mayúscula y una minúscula" />
            <RuleItem ok={rules.number} label="Al menos un número" />
          </ul>
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-900/40 dark:bg-blue-950/30 dark:text-blue-100">
            Te enviaremos un correo confirmando el cambio.
          </div>
        </Card>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium break-all text-foreground">{value}</dd>
    </div>
  );
}

function RuleItem({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2.5 text-sm">
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
          ok ? "bg-[var(--success)] text-white" : "bg-surface text-muted"
        }`}
      >
        {ok ? <CheckIcon width={12} height={12} /> : <XIcon width={12} height={12} />}
      </span>
      <span className={ok ? "text-foreground" : "text-muted"}>{label}</span>
    </li>
  );
}