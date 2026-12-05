"use client";

import { useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

import { AlertIcon, CheckIcon } from "@/components/ui/Icons";

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState("");
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const [loading, setLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim() }),
      });
      const data = await res.json();
      setOk(res.ok);
      setMsg(data.message || data.error || "Listo");
      setPreviewUrl(data.previewUrl || null);
    } catch {
      setOk(false);
      setMsg("Error de conexión");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md p-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Recuperar contraseña</h1>
        <p className="mt-1 text-sm text-muted">Ingresa tu DNI o RUC y te enviaremos un enlace</p>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <Input label="DNI o RUC" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
          <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-700 dark:border-blue-900 dark:bg-slate-800/60 dark:text-blue-300">
            Si el documento está registrado, enviaremos un enlace al correo asociado. El enlace expira a los 15 minutos.
          </div>
          {msg && (
            <div className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm ${ok ? "bg-[var(--success-soft)] text-[var(--success)]" : "bg-[var(--danger-soft)] text-[var(--danger)]"}`}>
              {ok ? <CheckIcon width={16} height={16} className="mt-0.5 shrink-0" /> : <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />}
              <span>{msg}</span>
            </div>
          )}
          {previewUrl && (
            <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-700 dark:border-blue-900 dark:bg-slate-800/60 dark:text-blue-300">
              Correo de prueba (Ethereal):{" "}
              <a href={previewUrl} target="_blank" rel="noreferrer" className="font-semibold underline">
                Ver mensaje
              </a>
            </div>
          )}
          <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white" loading={loading} size="lg">Enviar enlace</Button>
        </form>
        <p className="mt-6 text-center text-sm text-muted">
          <Link href="/login" className="font-semibold text-blue-600 hover:underline">Volver a iniciar sesión</Link>
        </p>
      </Card>
    </div>
  );
}