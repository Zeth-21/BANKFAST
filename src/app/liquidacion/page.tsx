"use client";

import React, { useEffect, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { formatSoles } from "@/lib/utils";
import type {
  LiquidacionNumeroResultado,
  LiquidacionTitularResultado,
} from "@/lib/finance/engine";

interface LiquidacionResponse {
  cicloNombre: string;
  efectivoCaja: number;
  totalInteresesCobrados: number;
  totalNumerosActivos: number;
  utilidadPorNumero: number;
  porNumero: LiquidacionNumeroResultado[];
  porTitular: LiquidacionTitularResultado[];
  totales: {
    aportesAcumulados: number;
    utilidadAsignada: number;
    deudaPendiente: number;
    netoExacto: number;
    netoEntregar: number;
    sobranteRedondeo: number;
  };
}

export default function LiquidacionPage() {
  const [data, setData] = useState<LiquidacionResponse | null>(null);
  const [vista, setVista] = useState<"numero" | "titular">("numero");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/liquidacion")
      .then((r) => r.json())
      .then((json) => setData(json))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="py-12 text-center text-slate-500 text-sm">
        Calculando sábana de liquidación...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Liquidación Final (Cierre Semana 53)
          </h1>
          <p className="text-sm text-slate-500">
            Fórmula dinámica: Aportes + (Intereses / {data.totalNumerosActivos} números) −
            Deuda Pendiente · Redondeo inferior a S/ 0.50 aplicado por cada número.
          </p>
        </div>

        <a
          href="/api/liquidacion/excel"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm w-fit"
        >
          <FileSpreadsheet className="h-4 w-4" />
          Exportar Sábana Excel (.xlsx)
        </a>
      </div>

      {/* KPIs de Cierre */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <span className="text-xs font-semibold uppercase text-slate-500">
            Intereses Totales / Números
          </span>
          <p className="text-xl font-bold text-sky-700 mt-1 tabular-nums">
            {formatSoles(data.totalInteresesCobrados)}{" "}
            <span className="text-xs font-normal text-slate-500">
              ÷ {data.totalNumerosActivos}
            </span>
          </p>
          <p className="text-xs text-slate-500">
            Utilidad/número: {formatSoles(data.utilidadPorNumero)}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <span className="text-xs font-semibold uppercase text-slate-500">
            Total Aportes Acumulados
          </span>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatSoles(data.totales.aportesAcumulados)}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <span className="text-xs font-semibold uppercase text-slate-500">
            Neto Total a Entregar
          </span>
          <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
            {formatSoles(data.totales.netoEntregar)}
          </p>
          <p className="text-xs text-slate-500">
            Exacto: {formatSoles(data.totales.netoExacto)}
          </p>
        </div>

        <div className="bg-slate-900 text-white rounded-xl p-4 shadow-sm">
          <span className="text-xs font-semibold uppercase text-slate-400">
            Sobrante por Redondeo (S/ 0.50)
          </span>
          <p className="text-xl font-bold text-emerald-400 mt-1 tabular-nums">
            {formatSoles(data.totales.sobranteRedondeo)}
          </p>
          <p className="text-xs text-slate-400">
            Evita faltantes físicos en efectivo
          </p>
        </div>
      </div>

      {/* Selector de vista */}
      <div className="flex gap-2">
        <button
          onClick={() => setVista("numero")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold ${
            vista === "numero"
              ? "bg-sky-600 text-white"
              : "bg-white border border-slate-200 text-slate-600"
          }`}
        >
          Por Número ({data.porNumero.length})
        </button>
        <button
          onClick={() => setVista("titular")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold ${
            vista === "titular"
              ? "bg-sky-600 text-white"
              : "bg-white border border-slate-200 text-slate-600"
          }`}
        >
          Agrupado por Titular ({data.porTitular.length})
        </button>
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        {vista === "numero" ? (
          <table className="w-full text-sm text-left tabular-nums">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Código</th>
                <th className="px-4 py-3">Titular</th>
                <th className="px-4 py-3 text-right">Aportes</th>
                <th className="px-4 py-3 text-right">Utilidad</th>
                <th className="px-4 py-3 text-right">Deuda</th>
                <th className="px-4 py-3 text-right">Neto Exacto</th>
                <th className="px-4 py-3 text-right">Neto Entregar</th>
                <th className="px-4 py-3 text-right">Sobrante</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.porNumero.map((item) => (
                <tr key={item.numeroId} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-mono font-bold text-slate-800">
                    {item.codigo}
                  </td>
                  <td className="px-4 py-2.5">{item.titularNombre}</td>
                  <td className="px-4 py-2.5 text-right">
                    {formatSoles(item.aportesAcumulados)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-sky-700">
                    {formatSoles(item.utilidadAsignada)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-rose-700">
                    {item.deudaPendiente > 0
                      ? formatSoles(item.deudaPendiente)
                      : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-600">
                    {formatSoles(item.netoExacto)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                    {formatSoles(item.netoEntregar)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-xs text-slate-400">
                    {formatSoles(item.sobranteRedondeo)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-sm text-left tabular-nums">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Titular</th>
                <th className="px-4 py-3">Números</th>
                <th className="px-4 py-3 text-right">Aportes</th>
                <th className="px-4 py-3 text-right">Utilidad</th>
                <th className="px-4 py-3 text-right">Deuda</th>
                <th className="px-4 py-3 text-right">Neto Exacto</th>
                <th className="px-4 py-3 text-right">Neto Entregar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.porTitular.map((t) => (
                <tr key={t.titularId} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-bold text-slate-900">
                    {t.titularNombre}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                    {t.codigos.join(", ")} ({t.cantidadNumeros})
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {formatSoles(t.aportesAcumulados)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-sky-700">
                    {formatSoles(t.utilidadAsignada)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-rose-700">
                    {t.deudaPendiente > 0 ? formatSoles(t.deudaPendiente) : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-600">
                    {formatSoles(t.netoExacto)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                    {formatSoles(t.netoEntregar)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
