import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const muni1 = await prisma.municipality.upsert({
    where: { code: "MUNI-LIMA" },
    update: {},
    create: { name: "Municipalidad de Lima", code: "MUNI-LIMA", address: "Jr. de la Unión 300, Lima" },
  });
  const muni2 = await prisma.municipality.upsert({
    where: { code: "MUNI-MIRAFLORES" },
    update: {},
    create: { name: "Municipalidad de Miraflores", code: "MUNI-MIRAFLORES", address: "Av. Larco 400, Miraflores" },
  });

  const adminPass = await bcrypt.hash("Admin123!", 12);
  await prisma.user.upsert({
    where: { dniRuc: "10000000" },
    update: {},
    create: {
      dniRuc: "10000000",
      taxpayerType: "NATURAL",
      fullName: "ADMINISTRADOR LIMA",
      email: "admin@lima.gob.pe",
      passwordHash: adminPass,
      role: "ADMIN",
      municipalityId: muni1.id,
    },
  });
  await prisma.user.upsert({
    where: { dniRuc: "20000000" },
    update: {},
    create: {
      dniRuc: "20000000",
      taxpayerType: "NATURAL",
      fullName: "ADMINISTRADOR MIRAFLORES",
      email: "admin@miraflores.gob.pe",
      passwordHash: adminPass,
      role: "ADMIN",
      municipalityId: muni2.id,
    },
  });

  // Sample entities
  for (const m of [muni1, muni2]) {
    await prisma.entity.upsert({
      where: { code_municipalityId: { code: "ARB-2026", municipalityId: m.id } },
      update: {},
      create: { code: "ARB-2026", name: "Arbitrios 2026", type: "MUNI", municipalityId: m.id },
    });
  }
  for (const e of [
    { code: "SUNAT-IGV", name: "IGV SUNAT", type: "SUNAT" as const },
    { code: "SAT-MULTA", name: "Multa de Tránsito SAT", type: "SAT" as const },
  ]) {
    const existing = await prisma.entity.findFirst({ where: { code: e.code, municipalityId: null } });
    if (!existing) {
      await prisma.entity.create({ data: { code: e.code, name: e.name, type: e.type } });
    }
  }

  // Demo citizen for classmates / Vercel demo
  const citizenPass = await bcrypt.hash("password123", 12);
  const demoCitizen = await prisma.user.upsert({
    where: { dniRuc: "46027897" },
    update: {},
    create: {
      dniRuc: "46027897",
      taxpayerType: "NATURAL",
      fullName: "CONTRIBUYENTE DEMO",
      email: "demo@plazopago.pe",
      passwordHash: citizenPass,
      role: "CITIZEN",
    },
  });

  await prisma.user.upsert({
    where: { dniRuc: "12345678" },
    update: {},
    create: {
      dniRuc: "12345678",
      taxpayerType: "NATURAL",
      fullName: "MARIA GARCIA LOPEZ",
      email: "maria@test.com",
      passwordHash: citizenPass,
      role: "CITIZEN",
    },
  });

  await prisma.reminderPreference.upsert({
    where: { userId: demoCitizen.id },
    update: {},
    create: {
      userId: demoCitizen.id,
      channel: "EMAIL",
      notify5Days: true,
      notify1Day: true,
      consent: true,
      phone: "999999999",
    },
  });

  const sunat = await prisma.entity.findFirst({ where: { code: "SUNAT-IGV", municipalityId: null } });
  const sat = await prisma.entity.findFirst({ where: { code: "SAT-MULTA", municipalityId: null } });
  const arbitrios = await prisma.entity.findFirst({ where: { code: "ARB-2026", municipalityId: muni1.id } });

  const demoDebts = [
    { entityId: sunat?.id, amount: 850, dueInDays: 3, description: "IGV - periodo demo", municipalityId: null },
    { entityId: sat?.id, amount: 320, dueInDays: 1, description: "Multa de tránsito demo", municipalityId: null },
    { entityId: arbitrios?.id, amount: 540, dueInDays: 5, description: "Arbitrios municipales demo", municipalityId: muni1.id },
  ];

  for (const debt of demoDebts) {
    if (!debt.entityId) continue;
    const existing = await prisma.debt.findFirst({
      where: { userId: demoCitizen.id, entityId: debt.entityId, description: debt.description },
    });
    if (!existing) {
      await prisma.debt.create({
        data: {
          userId: demoCitizen.id,
          entityId: debt.entityId,
          amount: debt.amount,
          status: "PENDING",
          dueDate: new Date(Date.now() + debt.dueInDays * 86400000),
          description: debt.description,
          municipalityId: debt.municipalityId,
        },
      });
    }
  }

  console.log("Seed completed");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
