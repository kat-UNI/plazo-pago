export type ReceiptPdfData = {
  receiptCode: string;
  amount: number;
  method: string;
  createdAt: string;
  cuotaNumber?: number | null;
  entityName: string;
  entityType?: string;
  concept?: string;
  userName: string;
  userDni: string;
  originalAmount?: number | null;
  discountAmount?: number | null;
  discountPercent?: number | null;
  couponCode?: string | null;
};

type PdfDoc = InstanceType<typeof import("jspdf").jsPDF>;

const ACCENT: [number, number, number] = [37, 99, 235];
const NAVY: [number, number, number] = [15, 23, 42];
const MUTED: [number, number, number] = [100, 116, 139];
const BORDER: [number, number, number] = [226, 232, 240];

export function maskDni(dni: string): string {
  const value = (dni || "").trim();
  if (!value) return "—";
  if (value.length <= 4) return "*".repeat(value.length);
  return `${"*".repeat(value.length - 4)}${value.slice(-4)}`;
}

export function formatCurrency(amount: number | string): string {
  return `S/ ${Number(amount || 0).toFixed(2)}`;
}

export function formatDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getFullYear()}`;
}

export function formatDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${formatDate(date)} ${hours}:${minutes}:${seconds}`;
}

export function methodLabel(method: string): string {
  if (method === "YAPE") return "Yape";
  if (method === "PLIN") return "Plin";
  if (method === "CARD") return "Tarjeta";
  return "Transferencia";
}

export function receiptFileName(receiptCode: string): string {
  const safeCode = (receiptCode || "SIN_NUMERO").replace(/[^A-Za-z0-9_-]/g, "_");
  return `Constancia_${safeCode}.pdf`;
}

function wrapped(doc: PdfDoc, value: string, width: number): string[] {
  const lines = doc.splitTextToSize(value || "—", width) as string[];
  if (lines.length <= 2) return lines;
  return [lines[0], `${lines[1].replace(/\s+$/, "")}...`];
}

function drawRow(doc: PdfDoc, label: string, value: string, x: number, y: number, width: number): number {
  const labelWidth = 38;
  const valueWidth = width - labelWidth - 10;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text(label, x, y);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  const lines = wrapped(doc, value, valueWidth);
  doc.text(lines, x + labelWidth, y);
  return y + Math.max(8, lines.length * 5 + 3);
}

export async function buildReceiptPdfDocument(
  data: ReceiptPdfData,
  origin?: string,
): Promise<PdfDoc> {
  const [{ jsPDF }, { generateQrDataUrl }] = await Promise.all([import("jspdf"), import("./qr")]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  const baseUrl = origin ?? (typeof window === "undefined" ? "" : window.location.origin);
  const verificationUrl = `${baseUrl.replace(/\/$/, "")}/validar/${encodeURIComponent(data.receiptCode)}`;
  const qr = await generateQrDataUrl(verificationUrl);

  doc.setFillColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.rect(0, 0, pageWidth, 40, "F");
  doc.setFillColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.rect(0, 40, pageWidth, 2, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("PlazoPago", margin, 19);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Constancia de pago verificable", margin, 27);
  doc.setFontSize(8);
  doc.text(`Emitida el ${formatDateTime(new Date())}`, pageWidth - margin, 18, { align: "right" });
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.4);
  doc.roundedRect(pageWidth - margin - 34, 22, 34, 10, 2, 2, "S");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("PAGADO", pageWidth - margin - 17, 28.5, { align: "center" });

  const y = 54;
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text("NÚMERO DE OPERACIÓN", margin, y);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(data.receiptCode, margin, y + 7);

  const hasDiscount = Boolean(data.originalAmount && data.couponCode);
  const detailTop = y + 14;
  const detailHeight = hasDiscount ? 82 : 66;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]);
  doc.roundedRect(margin, detailTop, contentWidth, detailHeight, 3, 3, "FD");

  const rows: [string, string][] = [
    ["Entidad", data.entityName],
    ["Concepto", data.concept || data.entityName],
  ];
  if (hasDiscount) {
    rows.push(["Monto de la deuda", formatCurrency(data.originalAmount || 0)]);
    rows.push([`Descuento (${data.couponCode})`, `- ${formatCurrency(data.discountAmount || 0)}`]);
  }
  if (data.cuotaNumber) rows.push(["Cuota", `Cuota ${data.cuotaNumber}`]);
  rows.push(["Fecha y hora", formatDateTime(data.createdAt)]);
  rows.push(["Método de pago", methodLabel(data.method)]);
  rows.push(["Titular", `${data.userName || "-"} · DNI ${maskDni(data.userDni)}`]);

  let rowY = detailTop + 9;
  for (const [label, value] of rows) {
    rowY = drawRow(doc, label, value, margin + 6, rowY, contentWidth - 12);
  }

  const amountTop = detailTop + detailHeight + 8;
  doc.setFillColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.roundedRect(margin, amountTop, contentWidth, 26, 3, 3, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text("MONTO PAGADO", margin + 6, amountTop + 9);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(formatCurrency(data.amount), margin + 6, amountTop + 19);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text("Pago registrado y verificado en PlazoPago", pageWidth - margin - 6, amountTop + 19, { align: "right" });

  const verifyTop = amountTop + 34;
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Verificación de pago", margin, verifyTop);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text("Escanea el QR o abre la URL para validar esta constancia.", margin, verifyTop + 6);
  doc.addImage(qr, "PNG", margin, verifyTop + 12, 32, 32);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(data.receiptCode, margin + 38, verifyTop + 18);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.text(wrapped(doc, verificationUrl, 80), margin + 38, verifyTop + 25);

  const sealX = pageWidth - margin - 20;
  const sealY = verifyTop + 28;
  doc.setDrawColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.setLineWidth(1.1);
  doc.circle(sealX, sealY, 16, "S");
  doc.setLineWidth(0.5);
  doc.circle(sealX, sealY, 12.5, "S");
  doc.setLineWidth(1.5);
  doc.line(sealX - 5, sealY, sealX - 1, sealY + 4);
  doc.line(sealX - 1, sealY + 4, sealX + 6, sealY - 5);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text("VERIFICADO", sealX, sealY + 22, { align: "center" });

  doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]);
  doc.setLineWidth(0.3);
  doc.line(margin, pageHeight - 24, pageWidth - margin, pageHeight - 24);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text("PlazoPago · Constancia generada electrónicamente", margin, pageHeight - 16);
  doc.text(receiptFileName(data.receiptCode), pageWidth - margin, pageHeight - 16, { align: "right" });
  doc.text("Este documento confirma el registro del pago en el sistema PlazoPago.", margin, pageHeight - 10);

  return doc;
}

export async function downloadReceiptPdf(data: ReceiptPdfData): Promise<void> {
  const doc = await buildReceiptPdfDocument(data);
  doc.save(receiptFileName(data.receiptCode));
}
