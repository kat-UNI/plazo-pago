"use client";

import { Suspense, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

import { AlertIcon, CheckIcon } from "@/components/ui/Icons";

function ResetForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setMsg("Las contraseñas no coinciden");
      setOk(false);
      return;
    }
    setLoading(true);
    setMsg("");
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      setOk(res.ok);
      setMsg(data.message || data.error || "Listo");
      if (res.ok) setTimeout(() => router.push("/login"), 1500);
    } catch {
      setOk(false);
      setMsg("Error de conexión");
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <Card className="w-full max-w-md p-6">
        <p className="text-sm text-[var(--danger)]">Enlace inválido: falta el token.</p>
        <Link href="/forgot-password" className="mt-4 inline-block text-accent hover:underline">Solicitar nuevo enlace</Link>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md p-6">
      <div className="mb-6 text-center">
        <h2 className="text-xl font-bold tracking-tight text-accent">PlazoPago</h2>
      </div>
      <h1 className="text-xl font-semibold tracking-tight text-foreground">Nueva contraseña</h1>
      <p className="mt-1 text-sm text-muted">Define tu nueva contraseña (mínimo 8 caracteres).</p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <Input label="Nueva contraseña" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <Input label="Confirmar contraseña" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        {msg && (
          <div className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm ${ok ? "bg-[var(--success-soft)] text-[var(--success)]" : "bg-[var(--danger-soft)] text-[var(--danger)]"}`}>
            {ok ? <CheckIcon width={16} height={16} className="mt-0.5 shrink-0" /> : <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />}
            <span>{msg}</span>
          </div>
        )}
        <Button type="submit" className="w-full" loading={loading} size="lg">Actualizar contraseña</Button>
      </form>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Suspense fallback={<div className="h-8 w-8 animate-spin rounded-full border-2 border-card-border border-t-accent" />}>
        <ResetForm />
      </Suspense>
    </div>
  );
}