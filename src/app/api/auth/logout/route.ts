import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clearAuthCookie, getAuthUser } from "@/lib/auth";

export async function POST() {
  const payload = await getAuthUser();
  if (payload) {
    await prisma.user.update({
      where: { id: payload.userId },
      data: { sessionVersion: { increment: 1 } },
    }).catch(() => {});
    await prisma.auditLog.create({
      data: { userId: payload.userId, action: "LOGOUT" },
    }).catch(() => {});
  }
  await clearAuthCookie();
  return NextResponse.json({ ok: true });
}