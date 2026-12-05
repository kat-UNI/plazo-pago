"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ExcelJS from "exceljs";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { AlertIcon, DownloadIcon, ReceiptIcon } from "@/components/ui/Icons";

type Debt = {
  id: string;
  amount: string | number;
  remaining: number;
  paidAmount: number;
  status: string;
  dueDate: string;
  description?: string;
  entity: { name: string; type: string };
  cuotaCount: number;
  nextCuota: { cuota: number; monto: number; vencimiento: string } | null;
};

const entityColor = (type: string): "indigo" | "amber" | "green" => {
  if (type === "SUNAT") return "indigo";
  if (type === "SAT") return "amber";
  return "green";
};

const statusLabel = (s: string) =>
  s === "PAID" ? "Pagada" : s === "OVERDUE" ? "Vencida" : s === "INSTALLMENT" ? "Fraccionada" : "Pendiente";

const selectClass =
  "w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-accent focus:ring-4 focus:ring-[var(--accent-soft)]";

export default function DebtsPage() {
  const [debts, setDebts] = useState<Debt[]>([]);
  const [loading, setLoading] = useState(true);
  const [entity, setEntity] = useState("");
  const [status, setStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [queryTime, setQueryTime] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const router = useRouter();

  const load = useCallback(() => {
    setLoading(true);
    const start = performance.now();
    const params = new URLSearchParams();
    if (entity) params.set("entity", entity);
    if (status) params.set("status", status);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    if (minAmount) params.set("minAmount", minAmount);
    if (maxAmount) params.set("maxAmount", maxAmount);
    fetch(`/api/debts?${params}`)
      .then((r) => r.json())
      .then((d) => {
        setDebts(d.debts || []);
        setQueryTime(Math.round((performance.now() - start) * 10) / 10);
      })
      .finally(() => setLoading(false));
  }, [entity, status, dateFrom, dateTo, minAmount, maxAmount]);

  useEffect(() => {
    const id = setTimeout(load, 0);
    return () => clearTimeout(id);
  }, [load]);

  const pending = debts.filter((d) => d.status !== "PAID" && d.remaining > 0);
  const totalPending = pending.reduce((s, d) => s + d.remaining, 0);
  const totalPaid = debts.reduce((s, d) => s + d.paidAmount, 0);

  const exportToExcel = async () => {
    if (debts.length === 0) return;
    setExporting(true);
    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "PlazoPago";
      workbook.created = new Date();
      const worksheet = workbook.addWorksheet("Mis deudas", {
        views: [{ state: "frozen", ySplit: 4 }],
        properties: { defaultRowHeight: 20 },
      });

      worksheet.mergeCells("A1:E1");
      const title = worksheet.getCell("A1");
      title.value = "Reporte de deudas - PlazoPago";
      title.font = { name: "Calibri", size: 16, bold: true, color: { argb: "FFFFFFFF" } };
      title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } };
      title.alignment = { vertical: "middle", horizontal: "left" };

      worksheet.mergeCells("A2:E2");
      const subtitle = worksheet.getCell("A2");
      subtitle.value = "Descarga tu reporte para tu propio control";
      subtitle.font = { name: "Calibri", size: 11, italic: true, color: { argb: "FF475569" } };
      subtitle.alignment = { vertical: "middle", horizontal: "left" };

      worksheet.mergeCells("A3:E3");
      const meta = worksheet.getCell("A3");
      meta.value = `Generado: ${new Date().toLocaleString("es-PE")}  ·  Registros: ${debts.length}`;
      meta.font = { name: "Calibri", size: 10, color: { argb: "FF64748B" } };
      meta.alignment = { vertical: "middle", horizontal: "left" };

      worksheet.getRow(1).height = 28;
      worksheet.getRow(2).height = 20;
      worksheet.getRow(3).height = 18;

      worksheet.columns = [
        { key: "entidad", width: 34 },
        { key: "concepto", width: 34 },
        { key: "monto", width: 16 },
        { key: "vencimiento", width: 16 },
        { key: "estado", width: 16 },
      ];

      const headerRow = worksheet.addRow(["Entidad", "Concepto", "Monto", "Vencimiento", "Estado"]);
      headerRow.height = 22;
      headerRow.eachCell((cell) => {
        cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
        cell.alignment = { vertical: "middle", horizontal: "center" };
        cell.border = {
          top: { style: "thin", color: { argb: "FFCBD5E1" } },
          left: { style: "thin", color: { argb: "FFCBD5E1" } },
          bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
          right: { style: "thin", color: { argb: "FFCBD5E1" } },
        };
      });

      const statusColors: Record<string, { fill: string; font: string }> = {
        Pagada: { fill: "FFDCFCE7", font: "FF166534" },
        Pendiente: { fill: "FFFEF3C7", font: "FF92400E" },
        Vencida: { fill: "FFFEE2E2", font: "FF991B1B" },
        Fraccionada: { fill: "FFDBEAFE", font: "FF1D4ED8" },
      };

      debts.forEach((d, index) => {
        const monto = d.remaining > 0 ? d.remaining : Number(d.amount);
        const estado = statusLabel(d.status);
        const row = worksheet.addRow([
          `${d.entity.name} (${d.entity.type})`,
          d.description || d.entity.name,
          monto,
          new Date(d.dueDate).toLocaleDateString("es-PE", { timeZone: "UTC" }),
          estado,
        ]);
        row.height = 20;
        const zebra = index % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";
        row.eachCell((cell, colNumber) => {
          cell.font = { name: "Calibri", size: 11, color: { argb: "FF0F172A" } };
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } };
          cell.alignment = {
            vertical: "middle",
            horizontal: colNumber === 3 ? "right" : colNumber === 4 || colNumber === 5 ? "center" : "left",
          };
          cell.border = {
            top: { style: "thin", color: { argb: "FFE2E8F0" } },
            left: { style: "thin", color: { argb: "FFE2E8F0" } },
            bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
            right: { style: "thin", color: { argb: "FFE2E8F0" } },
          };
        });
        row.getCell(3).numFmt = '"S/ "#,##0.00';
        const st = statusColors[estado];
        if (st) {
          const statusCell = row.getCell(5);
          statusCell.font = { name: "Calibri", size: 11, bold: true, color: { argb: st.font } };
          statusCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: st.fill } };
        }
      });

      worksheet.autoFilter = { from: "A4", to: "E4" };

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "Reporte_Deudas_PlazoPago.xlsx";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Mis deudas</h1>
          <p className="mt-1 text-sm text-muted">Descarga tu reporte para tu propio control</p>
        </div>
        <Button variant="success" onClick={exportToExcel} disabled={debts.length === 0 || exporting} loading={exporting} className="sm:shrink-0">
          <DownloadIcon width={16} height={16} />
          Exportar a Excel
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Card className="p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Pendiente</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-foreground">S/ {totalPending.toFixed(2)}</p>
          <p className="mt-0.5 text-[11px] text-muted">{pending.length} obligaciones por pagar</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Pagado</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-[var(--success)]">S/ {totalPaid.toFixed(2)}</p>
          <p className="mt-0.5 text-[11px] text-muted">Incluye cuotas canceladas</p>
        </Card>
      </div>

      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-muted">Entidad</label>
          <select className={selectClass} value={entity} onChange={(e) => setEntity(e.target.value)}>
            <option value="">Todas las entidades</option>
            <option value="SUNAT">SUNAT</option>
            <option value="SAT">SAT</option>
            <option value="MUNI">Municipalidad</option>
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-muted">Estado</label>
          <select className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Todos los estados</option>
            <option value="PENDING">Pendiente</option>
            <option value="PAID">Pagada</option>
            <option value="OVERDUE">Vencida</option>
            <option value="INSTALLMENT">Fraccionada</option>
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-muted">Vence desde</label>
          <input type="date" className={selectClass} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-muted">Vence hasta</label>
          <input type="date" className={selectClass} value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-muted">Monto mínimo</label>
          <input type="number" step="0.01" className={selectClass} value={minAmount} onChange={(e) => setMinAmount(e.target.value)} placeholder="0.00" />
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-muted">Monto máximo</label>
          <input type="number" step="0.01" className={selectClass} value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} placeholder="0.00" />
        </div>
      </Card>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-surface" />
          ))}
        </div>
      ) : debts.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-2 py-14 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-muted">
            <ReceiptIcon width={20} height={20} />
          </span>
          <p className="text-sm font-medium text-foreground">No hay deudas con estos filtros</p>
          <p className="text-xs text-muted">Prueba cambiando la entidad o el estado.</p>
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-slate-100 dark:bg-slate-800">
                <tr className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <th className="px-4 py-3 text-left">Entidad</th>
                  <th className="px-4 py-3 text-left">Concepto</th>
                  <th className="px-4 py-3 text-left">Monto</th>
                  <th className="px-4 py-3 text-left">Vencimiento</th>
                  <th className="px-4 py-3 text-left">Estado</th>
                  <th className="px-4 py-3 text-left">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border">
                {debts.map((d) => (
                  <tr
                    key={d.id}
                    className={`transition-colors hover:bg-surface/60 ${d.status !== "PAID" && d.remaining > 0 ? "cursor-pointer" : ""}`}
                    onClick={() => {
                      if (d.status !== "PAID" && d.remaining > 0) router.push(`/pagar/${d.id}`);
                    }}
                  >
                    <td className="px-4 py-3">
                      <Badge color={entityColor(d.entity.type)}>{d.entity.type}</Badge>
                      <span className="ml-2 text-xs text-muted">{d.entity.name}</span>
                    </td>
                    <td className="px-4 py-3 text-foreground">{d.description || d.entity.name}</td>
                    <td className="px-4 py-3 font-semibold text-foreground">
                      S/ {(d.remaining > 0 ? d.remaining : Number(d.amount)).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-muted">{new Date(d.dueDate).toLocaleDateString("es-PE", { timeZone: "UTC" })}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
                        {statusLabel(d.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {d.status !== "PAID" && d.remaining > 0 && (
                        <Button size="sm" onClick={(e) => { e.stopPropagation(); router.push(`/pagar/${d.id}`); }}>
                          Pagar
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {queryTime !== null && (
        <div className="flex items-center justify-between rounded-xl border border-card-border bg-card px-4 py-3 text-sm">
          <span className="font-medium text-foreground">Última consulta</span>
          <span className="text-muted">Respondió en {queryTime} segundos</span>
        </div>
      )}
      <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted">
        <AlertIcon width={13} height={13} />
        Los pagos son simulados para fines demostrativos.
      </p>
    </div>
  );
}
