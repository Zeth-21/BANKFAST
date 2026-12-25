"use client";

import React, { useRef, useState } from "react";
import { toBlob, toPng } from "html-to-image";
import { Copy, Download, FileSpreadsheet, Check } from "lucide-react";
import { formatCabeceraPrestamo, formatDDMMYYYY } from "@/lib/finance/dates";

export interface PrestamoExportCardProps {
  prestamoId?: number;
  codigo?: string;
  titularNombre: string;
  fechaDesembolso: string;
  capital: number;
  tasaSemanal: number;
  cuotas: Array<{
    nroCuota: number;
    saldoInicial: number;
    amortizacion: number;
    interesCobrado: number;
    cuotaCobrar: number;
    fechaVencimiento: string;
  }>;
  showExportButtons?: boolean;
}

function fmt2(n: number): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Renderiza el formato visual EXACTO de 6 columnas (fondo #5B9BD5, bordes negros)
 * requerido para la captura PNG de WhatsApp con html-to-image.
 */
export function PrestamoCardPng({
  prestamoId,
  codigo = "SIMULACION",
  titularNombre,
  fechaDesembolso,
  capital,
  tasaSemanal,
  cuotas,
  showExportButtons = true,
}: PrestamoExportCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  const totalAmort = cuotas.reduce((s, c) => s + c.amortizacion, 0);
  const totalInteres = cuotas.reduce((s, c) => s + c.interesCobrado, 0);
  const totalCuota = cuotas.reduce((s, c) => s + c.cuotaCobrar, 0);

  async function handleCopyPng() {
    if (!cardRef.current) return;
    setExporting(true);
    try {
      const blob = await toBlob(cardRef.current, {
        pixelRatio: 3,
        backgroundColor: "#ffffff",
      });
      if (!blob) throw new Error("No se pudo generar la imagen.");
      if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": blob }),
        ]);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } else {
        // Fallback: descargar PNG si el navegador bloquea ClipboardItem
        await handleDownloadPng();
      }
    } catch {
      await handleDownloadPng();
    } finally {
      setExporting(false);
    }
  }

  async function handleDownloadPng() {
    if (!cardRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(cardRef.current, {
        pixelRatio: 3,
        backgroundColor: "#ffffff",
      });
      const link = document.createElement("a");
      link.download = `${codigo}_${titularNombre.replace(/\s+/g, "_")}.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-3">
      {showExportButtons && (
        <div className="flex flex-wrap items-center gap-2">
          {prestamoId && (
            <a
              href={`/api/prestamos/${prestamoId}/excel`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Descargar Excel (.xlsx)
            </a>
          )}
          <button
            type="button"
            disabled={exporting}
            onClick={handleCopyPng}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "¡Copiado para WhatsApp!" : "Copiar PNG (WhatsApp)"}
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Descargar PNG
          </button>
        </div>
      )}

      {/* Área exacta de captura PNG */}
      <div className="overflow-x-auto">
        <div
          ref={cardRef}
          className="inline-block min-w-[520px] bg-white p-5 border border-slate-300 text-black font-sans"
        >
          {/* Filas 1 a 4: Cabecera obligatoria */}
          <div className="mb-3 space-y-0.5 text-sm">
            <div className="font-bold text-base uppercase tracking-tight">
              {formatCabeceraPrestamo(fechaDesembolso)}
            </div>
            <div className="grid grid-cols-[110px_110px] font-bold">
              <span>PRESTAMO</span>
              <span className="text-right tabular-nums">{fmt2(capital)}</span>
            </div>
            <div className="grid grid-cols-[110px_110px] font-bold">
              <span>INTERES</span>
              <span className="text-right tabular-nums">
                {(tasaSemanal * 100).toFixed(2)}%
              </span>
            </div>
            <div className="font-bold text-base uppercase pt-0.5">
              {titularNombre}
            </div>
          </div>

          {/* Tabla de 6 columnas exactas */}
          <table className="w-full border-collapse text-sm tabular-nums">
            <thead>
              <tr style={{ backgroundColor: "#5B9BD5" }} className="text-white">
                <th className="border border-black px-2.5 py-1.5 text-center font-bold">
                  N°
                </th>
                <th className="border border-black px-2.5 py-1.5 text-center font-bold">
                  SALDO
                </th>
                <th className="border border-black px-2.5 py-1.5 text-center font-bold">
                  AMORT
                </th>
                <th className="border border-black px-2.5 py-1.5 text-center font-bold">
                  INTERES
                </th>
                <th className="border border-black px-2.5 py-1.5 text-center font-bold">
                  CUOTA
                </th>
                <th className="border border-black px-2.5 py-1.5 text-center font-bold">
                  FECHA
                </th>
              </tr>
            </thead>
            <tbody>
              {cuotas.map((c) => (
                <tr key={c.nroCuota} className="bg-white">
                  <td className="border border-black px-2.5 py-1 text-center">
                    {c.nroCuota}
                  </td>
                  <td className="border border-black px-2.5 py-1 text-right">
                    {fmt2(c.saldoInicial)}
                  </td>
                  <td className="border border-black px-2.5 py-1 text-right">
                    {fmt2(c.amortizacion)}
                  </td>
                  <td className="border border-black px-2.5 py-1 text-right">
                    {fmt2(c.interesCobrado)}
                  </td>
                  <td className="border border-black px-2.5 py-1 text-right font-semibold">
                    {fmt2(c.cuotaCobrar)}
                  </td>
                  <td className="border border-black px-2.5 py-1 text-center">
                    {formatDDMMYYYY(c.fechaVencimiento)}
                  </td>
                </tr>
              ))}
              {/* Fila TOTAL */}
              <tr style={{ backgroundColor: "#D9E1F2" }} className="font-bold">
                <td className="border border-black px-2.5 py-1.5 text-center">
                  TOTAL
                </td>
                <td className="border border-black px-2.5 py-1.5 text-right">
                  0.00
                </td>
                <td className="border border-black px-2.5 py-1.5 text-right">
                  {fmt2(totalAmort)}
                </td>
                <td className="border border-black px-2.5 py-1.5 text-right">
                  {fmt2(totalInteres)}
                </td>
                <td className="border border-black px-2.5 py-1.5 text-right">
                  {fmt2(totalCuota)}
                </td>
                <td className="border border-black px-2.5 py-1.5 text-center" />
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
