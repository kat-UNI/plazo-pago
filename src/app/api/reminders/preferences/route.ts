import { NextResponse } from "next/server";
import { prisma, Prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/getUser";
import { reminderPreferenceSchema } from "@/lib/validators";

type Channel = "EMAIL" | "SMS" | "BOTH";

const DEFAULT_PREFERENCES = {
  channel: "EMAIL" as Channel,
  notify5Days: true,
  notify1Day: true,
  consent: true,
};

function normalizePhone(input?: string | null): string | null {
  if (!input) return null;
  const digits = input.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 11 && digits.startsWith("51")) return digits.slice(2);
  return digits;
}

function serializePreferences(user: {
  email: string;
  reminderPreference: {
    channel: Channel;
    notify5Days: boolean;
    notify1Day: boolean;
    consent: boolean;
    phone: string | null;
  } | null;
}) {
  const pref = user.reminderPreference;
  return {
    email: user.email,
    phone: pref?.phone ?? "",
    channel: pref?.channel ?? DEFAULT_PREFERENCES.channel,
    notify5Days: pref?.notify5Days ?? DEFAULT_PREFERENCES.notify5Days,
    notify1Day: pref?.notify1Day ?? DEFAULT_PREFERENCES.notify1Day,
    consent: pref?.consent ?? DEFAULT_PREFERENCES.consent,
  };
}

export async function GET() {
  const auth = await getRequestUser();
  if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    select: {
      email: true,
      reminderPreference: {
        select: {
          channel: true,
          notify5Days: true,
          notify1Day: true,
          consent: true,
          phone: true,
        },
      },
    },
  });
  if (!user) return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });

  return NextResponse.json(serializePreferences(user as Parameters<typeof serializePreferences>[0]));
}

export async function PUT(req: Request) {
  const auth = await getRequestUser();
  if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }

  const parsed = reminderPreferenceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Datos inválidos" },
      { status: 400 }
    );
  }

  const { channel, notify5Days, notify1Day, consent, email, phone } = parsed.data;
  const normalizedEmail = email.trim();
  const normalizedPhone = normalizePhone(phone);

  if (normalizedPhone && normalizedPhone.length !== 9) {
    return NextResponse.json({ error: "Ingresa un celular de 9 dígitos" }, { status: 400 });
  }

  const wantsSms = channel === "SMS" || channel === "BOTH";
  const hasSchedule = notify5Days || notify1Day;
  if (consent && hasSchedule && wantsSms && !normalizedPhone) {
    return NextResponse.json(
      { error: "Ingresa un número de celular para recibir recordatorios por SMS" },
      { status: 400 }
    );
  }

  const emailOwner = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (emailOwner && emailOwner.id !== auth.userId) {
    return NextResponse.json(
      { error: "Ese correo ya está registrado por otro usuario" },
      { status: 409 }
    );
  }

  try {
    const preference = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: auth.userId },
        data: { email: normalizedEmail },
      });

      const saved = await tx.reminderPreference.upsert({
        where: { userId: auth.userId },
        update: {
          channel,
          notify5Days,
          notify1Day,
          consent,
          phone: normalizedPhone,
        },
        create: {
          userId: auth.userId,
          channel,
          notify5Days,
          notify1Day,
          consent,
          phone: normalizedPhone,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: auth.userId,
          action: "REMINDER_PREFERENCES_UPDATED",
          metadata: {
            channel,
            notify5Days,
            notify1Day,
            consent,
            email: normalizedEmail,
            phone: normalizedPhone,
          } as Prisma.InputJsonValue,
        },
      });

      return saved;
    });

    return NextResponse.json({
      ok: true,
      message: "Preferencias de recordatorio guardadas.",
      preferences: {
        email: normalizedEmail,
        phone: preference.phone ?? "",
        channel: preference.channel,
        notify5Days: preference.notify5Days,
        notify1Day: preference.notify1Day,
        consent: preference.consent,
      },
    });
  } catch (e) {
    console.error("[PlazoPago] Reminder preferences error", e);
    return NextResponse.json(
      { error: "No se pudieron guardar las preferencias", detail: e instanceof Error ? e.message : String(e) },
      { status: 500 }
    );
  }
}
