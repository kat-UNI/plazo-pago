import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/getUser";

export async function GET() {
  const user = await getRequestUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const cards = await prisma.savedCard.findMany({
    where: { userId: user.userId },
    select: { id: true, brand: true, last4: true, expMonth: true, expYear: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ cards });
}

export async function DELETE(req: Request) {
  const user = await getRequestUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id requerido" }, { status: 400 });
  await prisma.savedCard.deleteMany({ where: { id, userId: user.userId } });
  return NextResponse.json({ ok: true });
}
