import { NextResponse } from "next/server";
import { lookupTaxpayer } from "@/lib/reniec";

export async function GET(_req: Request, { params }: { params: Promise<{ dniRuc: string }> }) {
  const { dniRuc } = await params;
  if (!/^\d{8}$|^\d{11}$/.test(dniRuc)) {
    return NextResponse.json({ error: "DNI/RUC inválido" }, { status: 400 });
  }
  const info = await lookupTaxpayer(dniRuc);
  if (!info) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  return NextResponse.json({ data: info });
}
