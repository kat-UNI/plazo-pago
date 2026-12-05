import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, setAuthCookie, signToken } from "@/lib/auth";
import { registerSchema } from "@/lib/validators";
import { lookupTaxpayer } from "@/lib/reniec";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Datos inválidos" }, { status: 400 });
    }
    const { dniRuc, email, password, fullName } = parsed.data;

    const existing = await prisma.user.findFirst({
      where: { OR: [{ dniRuc }, { email }] },
    });
    if (existing) {
      return NextResponse.json({ error: "El DNI/RUC o email ya está registrado" }, { status: 409 });
    }

    // Lookup real data
    let resolvedName = fullName;
    if (!resolvedName) {
      const info = await lookupTaxpayer(dniRuc);
      resolvedName = info?.fullName || "";
    }
    if (!resolvedName || resolvedName.length < 2) {
      return NextResponse.json({ error: "No se pudo obtener el nombre. Ingrésalo manualmente." }, { status: 400 });
    }

    const taxpayerType = dniRuc.length === 8 ? "NATURAL" : "JURIDICAL";
    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: {
        dniRuc,
        taxpayerType,
        fullName: resolvedName,
        email,
        passwordHash,
        role: "CITIZEN",
      },
    });

    // Link pending debt assignments to the new user
    const pending = await prisma.pendingDebtAssignment.findMany({ where: { dniRuc } });
    for (const p of pending) {
      let entity = await prisma.entity.findFirst({ where: { code: p.entityCode, municipalityId: p.municipalityId } });
      if (!entity) {
        entity = await prisma.entity.create({
          data: { code: p.entityCode, name: p.entityCode, type: "MUNI", municipalityId: p.municipalityId },
        });
      }
      await prisma.debt.create({
        data: {
          userId: user.id,
          entityId: entity.id,
          amount: p.amount,
          status: "PENDING",
          dueDate: p.dueDate,
          description: p.description ?? undefined,
          municipalityId: p.municipalityId,
        },
      });
    }
    await prisma.pendingDebtAssignment.deleteMany({ where: { dniRuc } });

    const token = signToken({ userId: user.id, role: user.role as "CITIZEN" | "ADMIN", municipalityId: null, sessionVersion: user.sessionVersion });
    await setAuthCookie(token);

    await prisma.auditLog.create({
      data: { userId: user.id, action: "REGISTER", ip: req.headers.get("x-forwarded-for") || "", userAgent: req.headers.get("user-agent") || "" },
    });

    return NextResponse.json({ user: { id: user.id, dniRuc: user.dniRuc, fullName: user.fullName, email: user.email, role: user.role } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
