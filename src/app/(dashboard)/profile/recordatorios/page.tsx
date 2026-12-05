"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { AlertIcon, ArrowRightIcon, BellIcon, CheckIcon, ClockIcon } from "@/components/ui/Icons";

type Channel = "EMAIL" | "SMS" | "BOTH";

type Preferences = {
  email: string;
  phone: string;
  channel: Channel;
  notify5Days: boolean;
  notify1Day: boolean;
  consent: boolean;
};

const CHANNELS: Array<{ value: Channel; title: string; hint: string }> = [
  { value: "EMAIL", title: "Correo electrónico", hint: "Recibe los avisos en tu correo registrado." },
  { value: "SMS", title: "SMS", hint: "Recibe un mensaje de texto en tu celular." },
  { value: "BOTH", title: "Ambos", hint: "Recibe los avisos por correo y por SMS." },
];

const INITIAL: Preferences = {
  email: "",
  phone: "",
  channel: "EMAIL",
  notify5Days: true,
  notify1Day: true,
  consent: true,
};

export default function ReminderPreferencesPage() {
  const [prefs, setPrefs] = useState<Preferences>(INITIAL);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/reminders/preferences")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setPrefs({ ...INITIAL, ...d });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const update = <K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    setPrefs((p) => ({ ...p, [key]: value }));
    setMsg("");
    setOk(false);
  };

  const wantsSms = prefs.channel === "SMS" || prefs.channel === "BOTH";
  const hasDay = prefs.notify5Days || prefs.notify1Day;
  const channelLabel = prefs.channel === "EMAIL" ? "correo electrónico" : prefs.channel === "SMS" ? "SMS" : "correo electrónico y SMS";
  const dayLabel = [prefs.notify5Days ? "5 días" : null, prefs.notify1Day ? "1 día" : null].filter(Boolean).join(" y ");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setOk(false);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(prefs.email.trim())) {
      setMsg("Ingresa un correo electrónico válido.");
      return;
    }
    const digits = prefs.phone.replace(/\D/g, "");
    const validPhone = digits.length === 9 || (digits.length === 11 && digits.startsWith("51"));
    if (prefs.phone.trim() && !validPhone) {
      setMsg("Ingresa un celular de 9 dígitos (puedes incluir el +51).");
      return;
    }
    if (prefs.consent && hasDay && wantsSms && !digits) {
      setMsg("Ingresa un número de celular para recibir recordatorios por SMS.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/reminders/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...prefs, email: prefs.email.trim(), phone: prefs.phone.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.error || "No se pudieron guardar las preferencias.");
        return;
      }
      if (data.preferences) setPrefs({ ...INITIAL, ...data.preferences });
      setOk(true);
      setMsg(data.message || "Preferencias de recordatorio guardadas.");
      setSavedAt(new Date().toLocaleString("es-PE"));
    } catch {
      setMsg("Error de conexión. Intenta nuevamente.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/profile"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-foreground"
        >
          <ArrowRightIcon width={14} height={14} className="rotate-180" />
          Volver a mi perfil
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">Recordatorios</h1>
        <p className="mt-1 text-sm text-muted">Elige cómo y cuándo recibirlos</p>
      </div>

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-96 animate-pulse rounded-2xl bg-surface" />
          <div className="h-96 animate-pulse rounded-2xl bg-surface" />
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600/15 text-blue-400">
                <BellIcon width={18} height={18} />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Canal</h2>
                <p className="text-xs text-slate-400">¿Por dónde quieres recibir tus recordatorios?</p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {CHANNELS.map((option) => {
                const selected = prefs.channel === option.value;
                return (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors ${
                      selected
                        ? "border-blue-600 bg-blue-600/10 ring-1 ring-blue-600/40"
                        : "border-slate-800 bg-slate-900/40 hover:border-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="channel"
                      value={option.value}
                      checked={selected}
                      onChange={() => update("channel", option.value)}
                      className="mt-0.5 h-4 w-4 accent-blue-600"
                    />
                    <span>
                      <span className="block text-sm font-medium text-slate-100">{option.title}</span>
                      <span className="mt-0.5 block text-xs text-slate-400">{option.hint}</span>
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="mt-5 space-y-4">
              <DarkField
                label="Correo electrónico"
                type="email"
                value={prefs.email}
                onChange={(v) => update("email", v)}
                placeholder="tucorreo@ejemplo.com"
                autoComplete="email"
              />
              <DarkField
                label="Celular"
                type="tel"
                value={prefs.phone}
                onChange={(v) => update("phone", v)}
                placeholder="+51 999 999 999"
                autoComplete="tel"
                hint="Se usa para los recordatorios por SMS. En esta versión los SMS se registran como simulados."
              />
            </div>
          </section>

          <section className="flex flex-col rounded-2xl border border-slate-800 bg-slate-950 p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600/15 text-blue-400">
                <ClockIcon width={18} height={18} />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Anticipación</h2>
                <p className="text-xs text-slate-400">¿Con cuánta anticipación quieres que te avisemos?</p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <CheckRow
                checked={prefs.notify5Days}
                onChange={(v) => update("notify5Days", v)}
                title="5 días antes"
                hint="Aviso previo para que tengas tiempo de organizarte."
              />
              <CheckRow
                checked={prefs.notify1Day}
                onChange={(v) => update("notify1Day", v)}
                title="1 día antes"
                hint="Recordatorio final antes del vencimiento."
              />
            </div>

            <div className="mt-5 flex items-start gap-2 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-100">
              <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
              <p>Solo enviaremos mensajes si das tu consentimiento.</p>
            </div>

            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/40 px-4 py-3">
              <input
                type="checkbox"
                checked={prefs.consent}
                onChange={(e) => update("consent", e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-blue-600"
              />
              <span className="text-sm text-slate-300">
                Doy mi consentimiento para recibir recordatorios de vencimiento por los canales seleccionados.
              </span>
            </label>

            <p className={`mt-4 text-xs ${prefs.consent && hasDay ? "text-slate-400" : "text-amber-400"}`}>
              {!prefs.consent
                ? "Los recordatorios están desactivados porque no diste tu consentimiento."
                : !hasDay
                  ? "Activa al menos una anticipación para recibir recordatorios."
                  : `Te avisaremos ${dayLabel} antes por ${channelLabel}.`}
            </p>

            <div className="mt-auto space-y-3 pt-5">
              {msg && (
                <div
                  className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm ${
                    ok ? "bg-emerald-500/10 text-emerald-300" : "bg-red-500/10 text-red-300"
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
              {savedAt && ok && <p className="text-[11px] text-slate-500">Última actualización: {savedAt}</p>}
              <Button
                type="submit"
                size="lg"
                loading={saving}
                disabled={saving}
                className="w-full bg-blue-600! hover:bg-blue-700!"
              >
                Guardar preferencias
              </Button>
            </div>
          </section>
        </form>
      )}
    </div>
  );
}

function DarkField({
  label,
  type,
  value,
  onChange,
  placeholder,
  autoComplete,
  hint,
}: {
  label: string;
  type: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-slate-300">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-slate-100 outline-none transition-colors placeholder:text-slate-500 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/20"
      />
      {hint && <span className="mt-1.5 block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

function CheckRow({
  checked,
  onChange,
  title,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  title: string;
  hint: string;
}) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors ${
        checked
          ? "border-blue-600 bg-blue-600/10 ring-1 ring-blue-600/40"
          : "border-slate-800 bg-slate-900/40 hover:border-slate-700"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 accent-blue-600"
      />
      <span>
        <span className="block text-sm font-medium text-slate-100">{title}</span>
        <span className="mt-0.5 block text-xs text-slate-400">{hint}</span>
      </span>
    </label>
  );
}
