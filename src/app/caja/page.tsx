"use client";

import React, { useEffect, useState } from "react";
import { formatSoles } from "@/lib/utils";
import { formatDDMMYYYY } from "@/lib/finance/dates";

interface MovimientoItem {
  id: number;
  fecha: string;
  tipo: "APORTE" | "DESEMBOLSO" | "PAGO_CUOTA" | "AJUSTE";
  referenciaId: string;
  descripcion: string;
  montoEntrada: number;
  montoSalida: number;
  saldoResultante: number;
}

const BADGE_CLASS: Record<MovimientoItem["tipo"], string> = {
  APORTE: "bg-emerald-100 text-emerald-800",
  PAGO_CUOTA: "bg-sky-100 text-sky-800",
  DESEMBOLSO: "bg-amber-100 text-amber-800",
  AJUSTE: "bg-rose-100 text-rose-800",
};

export default function CajaPage() {
  const [tipo, setTipo] = useState<string>("");
  const [saldoActual, setSaldoActual] = useState(0);
  const [movimientos, setMovimientos] = useState<MovimientoItem[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadCaja(filtroTipo: string) {
    setLoading(true);
    try {
      const qs = filtroTipo ? `?tipo=${filtroTipo}` : "";
      const res = await fetch(`/api/caja${qs}`);
      const json = await res.json();
      if (res.ok) {
        setSaldoActual(json.saldoActual);
        setMovimientos(json.movimientos);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCaja(tipo);
  }, [tipo]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Libro Mayor de Caja
          </h1>
          <p className="text-sm text-slate-500">
            Registro inmutable de auditoría de todos los ingresos, desembolsos y ajustes
          </p>
        </div>

        <div className="bg-slate-900 text-white rounded-xl px-5 py-3 text-right">
          <span className="text-[11px] uppercase text-slate-400 block">
            Saldo Real en Caja
          </span>
          <span className="text-xl font-bold tabular-nums">
            {formatSoles(saldoActual)}
          </span>
        </div>
      </div>

      {/* Filtro por tipo */}
      <div className="flex flex-wrap gap-2">
        {[
          { value: "", label: "Todos" },
          { value: "APORTE", label: "Aportes" },
          { value: "PAGO_CUOTA", label: "Pagos de Cuota" },
          { value: "DESEMBOLSO", label: "Desembolsos" },
          { value: "AJUSTE", label: "Ajustes" },
        ].map((f) => (
          <button
            key={f.value}
            onClick={() => setTipo(f.value)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tipo === f.value
                ? "bg-sky-600 text-white"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="py-12 text-center text-slate-500 text-sm">
            Cargando movimientos...
          </div>
        ) : (
          <table className="w-full text-sm text-left tabular-nums">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Ref.</th>
                <th className="px-4 py-3">Descripción</th>
                <th className="px-4 py-3 text-right">Entrada</th>
                <th className="px-4 py-3 text-right">Salida</th>
                <th className="px-4 py-3 text-right">Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movimientos.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    {formatDDMMYYYY(m.fecha)}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        BADGE_CLASS[m.tipo]
                      }`}
                    >
                      {m.tipo}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                    {m.referenciaId}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">{m.descripcion}</td>
                  <td className="px-4 py-2.5 text-right font-medium text-emerald-700">
                    {m.montoEntrada > 0 ? formatSoles(m.montoEntrada) : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right font-medium text-rose-700">
                    {m.montoSalida > 0 ? formatSoles(m.montoSalida) : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                    {formatSoles(m.saldoResultante)}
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
