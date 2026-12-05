"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AlertIcon, CardIcon, CheckIcon, WalletIcon, XIcon } from "@/components/ui/Icons";

export type NextCuota = { cuota: number; monto: number; vencimiento: string };

export type PayDebtInfo = {
  id: string;
  entityName: string;
  total: number;
  remaining: number;
  cuotaCount: number;
  nextCuota: NextCuota | null;
};

type Props = {
  debt: PayDebtInfo;
  defaultMode?: PayMode;
  onClose: () => void;
  onPaid: () => void;
};

type PaymentResult = {
  amount: number;
  receiptCode: string;
  mode: "TOTAL" | "CUOTA";
  cuotaNumber: number | null;
};

type PayMode = "TOTAL" | "CUOTA";
type SavedCard = {
  id: string;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
};

const selectClass =
  "w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-accent focus:ring-4 focus:ring-[var(--accent-soft)]";

const money = (n: number) => `S/ ${n.toFixed(2)}`;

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

export function PayDebtDialog({ debt, defaultMode, onClose, onPaid }: Props) {
  const cuotaAmount = debt.nextCuota ? Math.min(debt.nextCuota.monto, debt.remaining) : 0;
  const [mode, setMode] = useState<PayMode>(defaultMode ?? (debt.nextCuota ? "CUOTA" : "TOTAL"));
  const [method, setMethod] = useState("YAPE");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
  const [cardName, setCardName] = useState("");
  const [saveCard, setSaveCard] = useState(false);
  const [cards, setCards] = useState<SavedCard[]>([]);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<PaymentResult | null>(null);

  const amount = mode === "CUOTA" && debt.nextCuota ? cuotaAmount : debt.remaining;

  useEffect(() => {
    fetch("/api/cards")
      .then((r) => (r.ok ? r.json() : { cards: [] }))
      .then((d) => setCards(d.cards || []))
      .catch(() => {});
  }, []);

  const selectedCard = cards.find((c) => c.id === selectedCardId) || null;

  const pay = async () => {
    setPaying(true);
    setError("");
    try {
      const payload: Record<string, unknown> = {
        debtId: debt.id,
        method,
        mode,
        cuotaNumber: mode === "CUOTA" ? debt.nextCuota?.cuota : undefined,
      };

      if (method === "CARD") {
        if (selectedCard) {
          payload.savedCardId = selectedCard.id;
          if (selectedCard.last4) payload.cardLast4 = selectedCard.last4;
        } else {
          const digits = cardNumber.replace(/\D/g, "");
          if (digits.length < 13) {
            setError("Número de tarjeta inválido");
            setPaying(false);
            return;
          }
          if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
            setError("Vencimiento inválido (MM/AA)");
            setPaying(false);
            return;
          }
          if (cardCvv.length < 3) {
            setError("CVV inválido");
            setPaying(false);
            return;
          }
          const [mm, yy] = cardExpiry.split("/");
          payload.cardLast4 = digits.slice(-4);
          if (saveCard) {
            payload.saveCard = {
              brand: detectBrand(digits),
              last4: digits.slice(-4),
              expMonth: Number(mm),
              expYear: Number(yy),
            };
          }
        }
      }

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
      setResult({
        amount: Number(data.payment?.amount ?? amount),
        receiptCode: data.receiptCode,
        mode: data.mode ?? mode,
        cuotaNumber: data.cuotaNumber ?? null,
      });
      onPaid();
    } catch {
      setError("Error de conexión. Intenta nuevamente.");
    } finally {
      setPaying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md animate-fade-up rounded-t-2xl border border-card-border bg-card p-5 shadow-xl sm:rounded-2xl sm:p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {result ? (
          <>
            <div className="flex flex-col items-center text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--success-soft)] text-[var(--success)]">
                <CheckIcon width={26} height={26} />
              </span>
              <h3 className="mt-4 text-lg font-semibold text-foreground">Pago registrado</h3>
              <p className="mt-1 text-sm text-muted">
                {result.mode === "CUOTA" && result.cuotaNumber
                  ? `Pagaste la cuota ${result.cuotaNumber} de ${debt.cuotaCount}.`
                  : "El saldo pendiente fue cancelado en su totalidad."}
              </p>
              <p className="mt-4 text-2xl font-semibold tracking-tight text-foreground">{money(result.amount)}</p>
              <p className="mt-0.5 text-sm text-muted">{debt.entityName}</p>
            </div>

            <div className="mt-5 rounded-xl border border-card-border bg-surface px-4 py-3 text-center">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Constancia</p>
              <p className="mt-0.5 select-all font-mono text-sm font-semibold text-accent">{result.receiptCode}</p>
            </div>

            <div className="mt-5 flex gap-3">
              <Button variant="outline" className="flex-1" onClick={onClose}>
                Entendido
              </Button>
              <Link
                href={`/constancia/${result.receiptCode}`}
                className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-blue-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700"
              >
                Ver constancia
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-foreground">Pagar deuda</h3>
                <p className="mt-0.5 text-sm text-muted">{debt.entityName}</p>
              </div>
              <button
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
                aria-label="Cerrar"
              >
                <XIcon width={16} height={16} />
              </button>
            </div>

            {debt.nextCuota ? (
              <div className="space-y-2">
                <p className="text-[13px] font-medium text-muted">¿Cuánto deseas pagar?</p>
                <button
                  type="button"
                  aria-pressed={mode === "CUOTA"}
                  onClick={() => setMode("CUOTA")}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    mode === "CUOTA"
                      ? "border-accent bg-accent-soft"
                      : "border-card-border bg-surface hover:border-accent/40"
                  }`}
                >
                  <span>
                    <span className="block text-sm font-semibold text-foreground">
                      Cuota {debt.nextCuota.cuota} de {debt.cuotaCount}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">
                       Vence {new Date(debt.nextCuota.vencimiento).toLocaleDateString("es-PE", { timeZone: "UTC" })}
                    </span>
                  </span>
                  <span className="text-sm font-semibold text-foreground">{money(cuotaAmount)}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={mode === "TOTAL"}
                  onClick={() => setMode("TOTAL")}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    mode === "TOTAL"
                      ? "border-accent bg-accent-soft"
                      : "border-card-border bg-surface hover:border-accent/40"
                  }`}
                >
                  <span>
                    <span className="block text-sm font-semibold text-foreground">Pagar total restante</span>
                    <span className="mt-0.5 block text-xs text-muted">Cancela el saldo y cierra el plan</span>
                  </span>
                  <span className="text-sm font-semibold text-foreground">{money(debt.remaining)}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-3 rounded-xl border border-card-border bg-surface p-3.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-card text-accent">
                    <WalletIcon width={18} height={18} />
                  </span>
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Monto a pagar</p>
                    <p className="text-lg font-semibold tracking-tight text-foreground">{money(debt.remaining)}</p>
                  </div>
                </div>
                <Link
                  href="/installments"
                  className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-card-border bg-surface px-3.5 py-3 text-sm transition-colors hover:border-accent/50"
                >
                  <span>
                    <span className="block font-medium text-foreground">¿Prefieres pagar en cuotas?</span>
                    <span className="mt-0.5 block text-xs text-muted">Simula un fraccionamiento de esta deuda</span>
                  </span>
                  <span className="text-xs font-semibold text-accent">Fraccionar</span>
                </Link>
              </div>
            )}

            <div className="mt-4">
              <label className="mb-1.5 block text-[13px] font-medium text-muted">Método de pago</label>
              <select className={selectClass} value={method} onChange={(e) => { setMethod(e.target.value); setSelectedCardId(null); }}>
                <option value="YAPE">Yape</option>
                <option value="PLIN">Plin</option>
                <option value="CARD">Tarjeta</option>
                <option value="TRANSFER">Transferencia</option>
              </select>
            </div>

            {method === "CARD" && (
              <div className="mt-4 space-y-3 rounded-xl border border-card-border bg-surface p-3.5">
                {cards.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[13px] font-medium text-muted">Tarjetas guardadas</p>
                    {cards.map((card) => {
                      const isSelected = selectedCardId === card.id;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => setSelectedCardId(card.id)}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                            isSelected
                              ? "border-blue-400 bg-blue-50/70 dark:border-blue-500/50 dark:bg-blue-500/10"
                              : "border-card-border bg-card hover:border-blue-300"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-3">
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
                          </span>
                        </button>
                      );
                    })}
                    {selectedCard && (
                      <button
                        type="button"
                        onClick={() => setSelectedCardId(null)}
                        className="text-xs font-medium text-accent hover:underline"
                      >
                        Usar otra tarjeta
                      </button>
                    )}
                  </div>
                )}

                {!selectedCard && (
                  <>
                    <Input label="Nombre del titular" value={cardName} onChange={(e) => setCardName(e.target.value)} placeholder="Como aparece en la tarjeta" />
                    <Input label="Número de tarjeta" value={cardNumber} onChange={(e) => setCardNumber(e.target.value.replace(/[^\d ]/g, "").slice(0, 19))} placeholder="4242 4242 4242 4242" inputMode="numeric" />
                    <div className="grid grid-cols-2 gap-3">
                      <Input label="Vencimiento (MM/AA)" value={cardExpiry} onChange={(e) => setCardExpiry(e.target.value.slice(0, 5))} placeholder="12/28" />
                      <Input label="CVV" value={cardCvv} onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="123" inputMode="numeric" />
                    </div>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-dashed border-blue-300 bg-blue-50/70 px-3 py-2.5 text-sm text-blue-900 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-100">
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
                  </>
                )}

                <div className="rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-900 dark:bg-slate-800/60 dark:text-blue-300">
                  <p className="font-medium">Modo sandbox: no se cobra realmente.</p>
                  <p className="mt-1">Éxito: 4111 1111 1111 1111 — Rechazo: 4111 1111 1111 0000</p>
                </div>
              </div>
            )}

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-[var(--danger-soft)] px-3 py-2.5 text-sm text-[var(--danger)]">
                <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <Button variant="outline" className="flex-1" onClick={onClose}>
                Cancelar
              </Button>
              <Button className="flex-1" loading={paying} onClick={pay}>
                Pagar {money(amount)}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
