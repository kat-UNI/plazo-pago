import { headers, cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export type RequestUser = {
  userId: string;
  role: "CITIZEN" | "ADMIN";
  municipalityId: string | null;
};

export async function getRequestUser(): Promise<RequestUser | null> {
  const h = await headers();
  const userId = h.get("x-user-id");
  const role = h.get("x-user-role") as RequestUser["role"] | null;
  const municipalityId = h.get("x-municipality-id");
  if (userId && role) {
    return { userId, role, municipalityId: municipalityId || null };
  }
  const store = await cookies();
  const token = store.get("plazopago_token")?.value;
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload) return null;
  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, role: true, municipalityId: true, sessionVersion: true },
  });
  if (!user || user.sessionVersion !== payload.sessionVersion) return null;
  return { userId: user.id, role: user.role as "CITIZEN" | "ADMIN", municipalityId: user.municipalityId };
}
