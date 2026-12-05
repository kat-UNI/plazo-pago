import { z } from "zod";

const dniRucRegex = /^(\d{8}|\d{11})$/;
const dniRucMessage = "Ingresa un DNI de 8 dígitos o un RUC de 11 dígitos";

const dniRucSchema = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() : v),
  z.string().regex(dniRucRegex, dniRucMessage)
);

export const registerSchema = z.object({
  dniRuc: dniRucSchema,
  email: z.string().trim().email("Email inválido"),
  password: z.string().min(8, "Mínimo 8 caracteres"),
  fullName: z.string().trim().min(2).optional(),
});

export const loginSchema = z.object({
  dniRuc: dniRucSchema,
  password: z.string().min(1, "Contraseña requerida"),
});

export const assignDebtSchema = z.object({
  dniRuc: dniRucSchema,
  entityCode: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : v),
    z.string().min(1, "El código de entidad es obligatorio")
  ),
  entityType: z.enum(["SUNAT", "SAT", "MUNI"]),
  amount: z.number().positive("El monto debe ser mayor a 0"),
  dueDate: z
    .string()
    .min(1, "La fecha es obligatoria")
    .refine((v) => !Number.isNaN(new Date(v).getTime()), "Fecha inválida"),
  description: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : v),
    z.string().optional()
  ),
  municipalityCode: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : v),
    z.string().optional()
  ),
});

export const saveCardSchema = z.object({
  brand: z.enum(["VISA", "MASTERCARD"]),
  last4: z.string().regex(/^\d{4}$/),
  expMonth: z.number().int().min(1).max(12),
  expYear: z.number().int().min(0).max(99),
});

export const paymentSchema = z.object({
  debtId: z.string().min(1),
  method: z.enum(["CARD", "YAPE", "PLIN", "TRANSFER"]),
  mode: z.enum(["TOTAL", "CUOTA"]).optional(),
  cuotaNumber: z.number().int().positive().optional(),
  cardLast4: z.string().length(4).optional(),
  savedCardId: z.string().optional(),
  saveCard: saveCardSchema.optional(),
  couponCode: z.string().trim().min(1).max(30).optional(),
  sendReceiptEmail: z.boolean().optional(),
});

export const installmentSchema = z.object({
  debtId: z.string().min(1),
  months: z.number().int().min(2).max(24),
});

export const installmentAutoDebitSchema = z.object({
  installmentId: z.string().min(1),
  enabled: z.boolean(),
  cardId: z.string().min(1).nullable().optional(),
  simulate: z.boolean().optional(),
});

export const reminderPreferenceSchema = z.object({
  channel: z.enum(["EMAIL", "SMS", "BOTH"]),
  notify5Days: z.boolean(),
  notify1Day: z.boolean(),
  consent: z.boolean(),
  email: z.string().trim().email("Correo inválido"),
  phone: z.string().trim().max(20).optional().default(""),
});
