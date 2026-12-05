"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AlertIcon, CardIcon, CheckIcon } from "@/components/ui/Icons";

type Debt = {
  id: string;
  amount: string | number;
  remaining: number;
  status: string;
  description?: string;
  entity: { name: string; type: string };
};

type SavedCard = {
  id: string;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
  createdAt: string;
};

type AppliedCoupon = { code: string; percent: number };

const COUPONS: Record<string, number> = { PRONTO10: 10, PRONTO5: 5 };

function detectBrand(cardNumber: string): "VISA" | "MASTERCARD" {
  return cardNumber.replace(/\D/g, "").startsWith("4") ? "VISA" : "MASTERCARD";
}

function formatBrand(brand: string | null): string {
  return brand === "MASTERCARD" ? "Mastercard" : "Visa";
}

function formatExpiry(card: SavedCard): string {
  const month = String(card.expMonth ?? 0).padStart(2, "0");
  const year = String(card.expYear ?? 0).padStart(2, "0");
  return `${month}/${year}`;
}

export default function PagarPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || "";
  const router = useRouter();
  const [debt, setDebt] = useState<Debt | null>(null);
  const [loading, setLoading] = useState(true);
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [holder, setHolder] = useState("");
  const [saveCard, setSaveCard] = useState(false);
  const [cards, setCards] = useState<SavedCard[]>([]);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponError, setCouponError] = useState("");
  const [sendReceiptEmail, setSendReceiptEmail] = useState(true);
  const [userEmail, setUserEmail] = useState("");

  useEffect(() => {
    fetch("/api/debts")
      .then((r) => r.json())
      .then((d) => {
        const found = (d.debts || []).find((x: Debt) => x.id === id);
        if (!found || found.status === "PAID" || found.remaining <= 0) {
          router.replace("/debts");
          return;
        }
        setDebt(found);
      })
      .finally(() => setLoading(false));
  }, [id, router]);

  useEffect(() => {
    fetch("/api/cards")
      .then((r) => (r.ok ? r.json() : { cards: [] }))
      .then((d) => setCards(d.cards || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user?.email) setUserEmail(String(d.user.email));
      })
      .catch(() => {});
  }, []);

  const originalAmount = debt ? (debt.remaining > 0 ? debt.remaining : Number(debt.amount)) : 0;
  const discountAmount = useMemo(
    () => (appliedCoupon ? Math.round(originalAmount * appliedCoupon.percent) / 100 : 0),
    [appliedCoupon, originalAmount]
  );
  const totalToPay = Math.round((originalAmount - discountAmount) * 100) / 100;
  const selectedCard = cards.find((card) => card.id === selectedCardId) || null;

  const applyCoupon = () => {
    setCouponError("");
    const code = couponInput.trim().toUpperCase();
    if (appliedCoupon) return;
    if (!code) {
      setCouponError("Ingresa un código de cupón");
      return;
    }
    const percent = COUPONS[code];
    if (!percent) {
      setCouponError("Cupón inválido o expirado");
      return;
    }
    setAppliedCoupon({ code, percent });
  };

  const removeCard = async (cardId: string) => {
    setRemovingId(cardId);
    setError("");
    try {
      const res = await fetch(`/api/cards?id=${encodeURIComponent(cardId)}`, { method: "DELETE" });
      if (!res.ok) {
        setError("No pudimos eliminar la tarjeta");
        return;
      }
      setCards((current) => current.filter((card) => card.id !== cardId));
      if (selectedCardId === cardId) setSelectedCardId(null);
    } catch {
      setError("Error de conexión. Intenta nuevamente.");
    } finally {
      setRemovingId(null);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!debt) return;
    setError("");

    const selected = cards.find((card) => card.id === selectedCardId) || null;
    const payload: Record<string, unknown> = {
      debtId: debt.id,
      method: "CARD",
      mode: "TOTAL",
      sendReceiptEmail,
    };
    if (appliedCoupon) payload.couponCode = appliedCoupon.code;

    if (selected) {
      payload.savedCardId = selected.id;
      if (selected.last4) payload.cardLast4 = selected.last4;
    } else {
      const digits = cardNumber.replace(/\D/g, "");
      if (digits.length < 13) {
        setError("Número de tarjeta inválido");
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(expiry)) {
        setError("Vencimiento inválido (MM/YY)");
        return;
      }
      const [rawMonth, rawYear] = expiry.split("/");
      const expMonth = Number(rawMonth);
      const expYear = Number(rawYear);
      if (expMonth < 1 || expMonth > 12 || !Number.isFinite(expYear)) {
        setError("Vencimiento inválido (MM/YY)");
        return;
      }
      if (cvv.length < 3) {
        setError("CVV inválido");
        return;
      }
      if (!holder.trim()) {
        setError("Ingresa el titular");
        return;
      }
      payload.cardLast4 = digits.slice(-4);
      if (saveCard) {
        payload.saveCard = {
          brand: detectBrand(digits),
          last4: digits.slice(-4),
          expMonth,
          expYear,
        };
      }
    }

    setPaying(true);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No pudimos procesar el pago");
        return;
      }
      router.push(data.receiptCode ? `/constancia/${data.receiptCode}` : "/debts");
    } catch {
      setError("Error de conexión. Intenta nuevamente.");
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-card-border border-t-blue-600" />
      </div>
    );
  }

  if (!debt) return null;

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Pagar deuda</h1>
        <p className="mt-1 text-sm text-muted">Aplica un cupón o descuento por pronto pago</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="mb-4 text-base font-semibold text-foreground">Cupón de descuento</h2>
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-muted">Cupón de descuento</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value);
                    setCouponError("");
                  }}
                  placeholder="PRONTO10"
                  disabled={Boolean(appliedCoupon)}
                  className="w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted/70 focus:border-accent focus:ring-4 focus:ring-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-60"
                />
                <Button
                  type="button"
                  onClick={applyCoupon}
                  disabled={Boolean(appliedCoupon)}
                  className="shrink-0 bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Aplicar
                </Button>
              </div>
            </div>

            {couponError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-[var(--danger-soft)] px-3 py-2.5 text-sm text-[var(--danger)]">
                <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
                <span>{couponError}</span>
              </div>
            )}

            {appliedCoupon && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300">
                <CheckIcon width={16} height={16} className="mt-0.5 shrink-0" />
                <span>Cupón válido: descuento por pronto pago ({appliedCoupon.percent} %)</span>
              </div>
            )}

            <p className="mt-3 text-xs text-muted">Un cupón por deuda. Datos de prueba.</p>
          </Card>

          <Card className="p-6">
            <h2 className="mb-1 text-base font-semibold text-foreground">Datos de pago</h2>
            <p className="mb-4 text-sm text-muted">{debt.entity.name} · {debt.description || debt.entity.name}</p>
            <form id="pay-form" onSubmit={submit} className="space-y-4">
              {selectedCard ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-300 bg-blue-50/70 px-4 py-3 dark:border-blue-500/40 dark:bg-blue-500/10">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                      <CardIcon width={17} height={17} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {formatBrand(selectedCard.brand)} •••• {selectedCard.last4}
                      </p>
                      <p className="text-xs text-muted">Pagando con tarjeta guardada</p>
                    </div>
                  </div>
                  <Button type="button" variant="outline" size="sm" className="shrink-0 text-blue-600 dark:text-blue-300" onClick={() => setSelectedCardId(null)}>
                    Cambiar
                  </Button>
                </div>
              ) : null}

              <Input
                label="Número de tarjeta"
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value.replace(/[^\d ]/g, "").slice(0, 19))}
                placeholder="4111 1111 1111 1111"
                inputMode="numeric"
                disabled={Boolean(selectedCard)}
                required={!selectedCard}
              />
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Vencimiento"
                  value={expiry}
                  onChange={(e) => setExpiry(e.target.value.slice(0, 5))}
                  placeholder="MM/YY"
                  disabled={Boolean(selectedCard)}
                  required={!selectedCard}
                />
                <Input
                  label="CVV"
                  value={cvv}
                  onChange={(e) => setCvv(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="***"
                  inputMode="numeric"
                  disabled={Boolean(selectedCard)}
                  required={!selectedCard}
                />
              </div>
              <Input
                label="Titular"
                value={holder}
                onChange={(e) => setHolder(e.target.value)}
                placeholder="Nombre del titular"
                disabled={Boolean(selectedCard)}
                required={!selectedCard}
              />

              {!selectedCard && (
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-dashed border-blue-300 bg-blue-50/70 px-4 py-3 text-sm text-blue-900 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-100">
                  <input
                    type="checkbox"
                    checked={saveCard}
                    onChange={(e) => setSaveCard(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-blue-400 text-blue-600 focus:ring-blue-500"
                  />
                  <span>
                    <span className="block font-semibold">Guardar tarjeta para futuros pagos</span>
                    <span className="mt-0.5 block text-xs text-blue-700/80 dark:text-blue-200/80">
                      Autorizo guardar un token seguro. No se almacena el número ni el CVV.
                    </span>
                  </span>
                </label>
              )}

              <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-700 dark:border-blue-900 dark:bg-slate-800/60 dark:text-blue-300">
                <p className="font-medium">Pasarela segura en modo de pruebas. No guardamos el número ni el CVV.</p>
                <ul className="mt-2 space-y-1">
                  <li><span className="font-semibold">Pago exitoso:</span> 4111 1111 1111 1111</li>
                  <li><span className="font-semibold">Pago rechazado (Fondos insuficientes):</span> 4111 1111 1111 0000</li>
                </ul>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl bg-[var(--danger-soft)] px-3 py-2.5 text-sm text-[var(--danger)]">
                  <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </form>
          </Card>
        </div>

        <div className="space-y-6">
          {cards.length > 0 && (
            <Card className="p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-foreground">Tarjetas guardadas</h2>
                <span className="rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-muted">{cards.length}</span>
              </div>
              <div className="space-y-3">
                {cards.map((card) => {
                  const isSelected = selectedCardId === card.id;
                  return (
                    <div
                      key={card.id}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedCardId(card.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") setSelectedCardId(card.id);
                      }}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                        isSelected
                          ? "border-blue-400 bg-blue-50/70 dark:border-blue-500/50 dark:bg-blue-500/10"
                          : "border-card-border bg-surface hover:border-blue-300"
                      }`}
                    >
                      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                          <CardIcon width={17} height={17} />
                        </span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            {formatBrand(card.brand)} •••• {card.last4}
                            {isSelected && <CheckIcon width={13} height={13} className="text-blue-600 dark:text-blue-300" />}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted">Vence {formatExpiry(card)}</span>
                        </span>
                      </button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0 border-blue-200 text-blue-600 hover:bg-blue-50 dark:border-blue-500/40 dark:text-blue-300 dark:hover:bg-blue-500/10"
                        disabled={removingId === card.id}
                        onClick={(event) => {
                          event.stopPropagation();
                          void removeCard(card.id);
                        }}
                      >
                        Eliminar
                      </Button>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          <div className="rounded-2xl border border-slate-800 bg-slate-950 p-5 shadow-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-bold text-slate-100">Enviar constancia al correo</span>
              <button
                type="button"
                role="switch"
                aria-checked={sendReceiptEmail}
                onClick={() => setSendReceiptEmail((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${
                  sendReceiptEmail ? "bg-green-500" : "bg-slate-600"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition-transform ${
                    sendReceiptEmail ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
            <p className="mt-2 text-xs break-all text-slate-400">
              {userEmail ? `Se adjuntará el PDF a: ${userEmail}` : "Se adjuntará el PDF a tu correo registrado"}
            </p>
          </div>

          <Card className="p-6">
            <h2 className="mb-4 text-lg font-semibold text-foreground">Resumen</h2>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted">Monto de la deuda</span>
                <span className="font-medium text-foreground">S/ {originalAmount.toFixed(2)}</span>
              </div>
              {appliedCoupon && (
                <div className="flex items-center justify-between gap-4 text-emerald-600 dark:text-emerald-400">
                  <span>Descuento ({appliedCoupon.code})</span>
                  <span className="font-medium">− S/ {discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="mt-2 flex items-center justify-between gap-4 rounded-xl border border-card-border bg-surface px-4 py-3">
                <span className="font-semibold text-foreground">Total a pagar</span>
                <span className="text-xl font-bold tracking-tight text-foreground">S/ {totalToPay.toFixed(2)}</span>
              </div>
            </div>

            <Button
              type="submit"
              form="pay-form"
              className="mt-5 w-full bg-blue-600 hover:bg-blue-700 text-white"
              loading={paying}
              size="lg"
            >
              {paying ? "Procesando..." : `Pagar S/ ${totalToPay.toFixed(2)}`}
            </Button>

            <Link href="/debts" className="mt-4 inline-block text-sm font-medium text-blue-600 hover:underline">
              Volver a Mis deudas
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
