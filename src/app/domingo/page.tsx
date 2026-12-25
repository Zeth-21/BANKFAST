"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Undo2,
  CheckCheck,
} from "lucide-react";
import { formatSoles } from "@/lib/utils";
import { formatDDMMYYYY } from "@/lib/finance/dates";

interface AporteItem {
  id: number;
  numeroId: number;
  codigo: string;
  etiqueta: string;
  titularId: number;
  titularNombre: string;
  semanaNro: number;
  fechaDomingo: string;
  monto: number;
  estado: "PAGADO" | "PENDIENTE";
}

interface CuotaDiaItem {
  id: number;
  prestamoCodigo: string;
  plazoSemanas: number;
  numeroCodigo: string;
  titularNombre: string;
  nroCuota: number;
  fechaVencimiento: string;
  amortizacion: number;
  interesCobrado: number;
  cuotaCobrar: number;
  estado: "PENDIENTE" | "PAGADA";
  vencida: boolean;
}

interface DomingoResponse {
  semanaNro: number;
  fechaDomingo: string;
  domingos: Array<{ semanaNro: number; fechaDomingo: string }>;
  aportes: AporteItem[];
  cuotas: CuotaDiaItem[];
  resumen: {
    aportesPagadosCount: number;
    aportesTotalCount: number;
    totalAportesPagados: number;
    totalAportesPendientes: number;
    totalCuotasPagadas: number;
    totalRecaudadoDomingo: number;
  };
}

export default function ModoDomingoPage() {
  const [semana, setSemana] = useState(1);
  const [tab, setTab] = useState<"aportes" | "cuotas">("aportes");
  const [data, setData] = useState<DomingoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  async function fetchDomingo(sem: number) {
    setLoading(true);
    try {
      const res = await fetch(`/api/domingo?semana=${sem}`);
      const json = await res.json();
      if (res.ok) setData(json);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchDomingo(semana);
  }, [semana]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  async function pagarAportes(aporteIds: number[], key: string) {
    setBusyId(key);
    try {
      const res = await fetch("/api/aportes/pagar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aporteIds }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      showToast(`Cobro registrado: ${formatSoles(json.totalCobrado)}`);
      await fetchDomingo(semana);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error al registrar pago.");
    } finally {
      setBusyId(null);
    }
  }

  async function revertirAporte(aporteId: number) {
    if (!confirm("¿Revertir este aporte? Se registrará un contra-asiento de AJUSTE en Caja.")) {
      return;
    }
    setBusyId(`rev-${aporteId}`);
    try {
      const res = await fetch("/api/aportes/revertir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aporteId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      showToast("Aporte revertido con contra-asiento en Caja.");
      await fetchDomingo(semana);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error al revertir.");
    } finally {
      setBusyId(null);
    }
  }

  async function pagarCuota(cuotaId: number) {
    setBusyId(`cuota-${cuotaId}`);
    try {
      const res = await fetch(`/api/cuotas/${cuotaId}/pagar`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      showToast(
        json.prestamoCancelado
          ? `Cuota pagada (${formatSoles(json.cuotaCobrar)}). ¡Préstamo CANCELADO!`
          : `Cuota confirmada: ${formatSoles(json.cuotaCobrar)}`
      );
      await fetchDomingo(semana);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Error al cobrar cuota.");
    } finally {
      setBusyId(null);
    }
  }

  // Agrupar aportes por titular para el botón rápido "Marcar todos"
  const aportesPorTitular = useMemo(() => {
    if (!data) return [];
    const map = new Map<
      number,
      { titularId: number; titularNombre: string; items: AporteItem[] }
    >();
    for (const a of data.aportes) {
      const existing = map.get(a.titularId);
      if (!existing) {
        map.set(a.titularId, {
          titularId: a.titularId,
          titularNombre: a.titularNombre,
          items: [a],
        });
      } else {
        existing.items.push(a);
      }
    }
    return Array.from(map.values());
  }, [data]);

  const cuotasPendientesCount =
    data?.cuotas.filter((c) => c.estado === "PENDIENTE").length ?? 0;

  return (
    <div className="space-y-6">
      {/* Header + Selector de Domingo */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Modo Domingo</h1>
          <p className="text-sm text-slate-500">
            Cobro rápido semanal de aportes (S/ 20.00) y cuotas de préstamos
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-slate-700">Domingo:</label>
          <select
            value={semana}
            onChange={(e) => setSemana(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            {(data?.domingos ?? []).map((d) => (
              <option key={d.semanaNro} value={d.semanaNro}>
                Semana {d.semanaNro} — {formatDDMMYYYY(d.fechaDomingo)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {toast && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-800">
          {toast}
        </div>
      )}

      {/* Resumen del Domingo */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <span className="text-xs font-semibold uppercase text-slate-500">
              Aportes Cobrados
            </span>
            <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
              {formatSoles(data.resumen.totalAportesPagados)}{" "}
              <span className="text-xs font-normal text-slate-500">
                ({data.resumen.aportesPagadosCount}/{data.resumen.aportesTotalCount} números)
              </span>
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <span className="text-xs font-semibold uppercase text-slate-500">
              Cuotas Cobradas
            </span>
            <p className="text-xl font-bold text-sky-700 mt-1 tabular-nums">
              {formatSoles(data.resumen.totalCuotasPagadas)}
            </p>
          </div>
          <div className="bg-slate-900 text-white rounded-xl p-4 shadow-sm">
            <span className="text-xs font-semibold uppercase text-slate-400">
              Total Recaudado Domingo {data.semanaNro}
            </span>
            <p className="text-xl font-bold mt-1 tabular-nums">
              {formatSoles(data.resumen.totalRecaudadoDomingo)}
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-2">
        <button
          onClick={() => setTab("aportes")}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            tab === "aportes"
              ? "border-sky-600 text-sky-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          Tab 1 — Aportes ({data?.resumen.aportesPagadosCount ?? 0}/
          {data?.resumen.aportesTotalCount ?? 0})
        </button>
        <button
          onClick={() => setTab("cuotas")}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
            tab === "cuotas"
              ? "border-sky-600 text-sky-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <span>Tab 2 — Cuotas del Día</span>
          {cuotasPendientesCount > 0 && (
            <span className="px-2 py-0.5 text-xs rounded-full bg-amber-100 text-amber-800 font-bold">
              {cuotasPendientesCount}
            </span>
          )}
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-500 text-sm">
          Cargando registros de la Semana {semana}...
        </div>
      ) : tab === "aportes" ? (
        <div className="space-y-3">
          {aportesPorTitular.map((grupo) => {
            const pendientes = grupo.items.filter((i) => i.estado === "PENDIENTE");
            const todosPagados = pendientes.length === 0;
            const totalPendienteTitular = pendientes.reduce((s, i) => s + i.monto, 0);

            return (
              <div
                key={grupo.titularId}
                className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="font-bold text-slate-900">
                      {grupo.titularNombre}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {grupo.items.length} número(s) · Aporte semanal:{" "}
                      {formatSoles(grupo.items.length * 20)}
                    </p>
                  </div>

                  {!todosPagados && grupo.items.length > 1 && (
                    <button
                      disabled={busyId !== null}
                      onClick={() =>
                        pagarAportes(
                          pendientes.map((p) => p.id),
                          `tit-${grupo.titularId}`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      <CheckCheck className="h-4 w-4" />
                      {busyId === `tit-${grupo.titularId}`
                        ? "Procesando..."
                        : `Marcar todos (${formatSoles(totalPendienteTitular)})`}
                    </button>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {grupo.items.map((a) => {
                    const isPaid = a.estado === "PAGADO";
                    return (
                      <div
                        key={a.id}
                        className={`flex items-center justify-between rounded-lg border px-3 py-2.5 ${
                          isPaid
                            ? "bg-emerald-50/70 border-emerald-200"
                            : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div>
                          <span className="font-mono text-xs font-bold text-slate-700">
                            {a.codigo}
                          </span>
                          <p className="text-xs text-slate-500">{a.etiqueta}</p>
                        </div>

                        {isPaid ? (
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="h-4 w-4" />
                              Pagado
                            </span>
                            <button
                              type="button"
                              title="Revertir aporte (genera contra-asiento)"
                              disabled={busyId !== null}
                              onClick={() => revertirAporte(a.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-40"
                            >
                              <Undo2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => pagarAportes([a.id], `ap-${a.id}`)}
                            className="px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold disabled:opacity-50"
                          >
                            {busyId === `ap-${a.id}`
                              ? "..."
                              : `Pagar ${formatSoles(a.monto)}`}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {!data || data.cuotas.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500 text-sm">
              No hay cuotas de préstamos programadas ni vencidas para este domingo.
            </div>
          ) : (
            data.cuotas.map((c) => (
              <div
                key={c.id}
                className={`bg-white rounded-xl border p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  c.estado === "PAGADA"
                    ? "border-emerald-200 bg-emerald-50/40"
                    : c.vencida
                    ? "border-rose-300 bg-rose-50/40"
                    : "border-slate-200"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900">
                      {c.titularNombre}
                    </span>
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {c.numeroCodigo}
                    </span>
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-semibold">
                      {c.prestamoCodigo}
                    </span>
                    <span className="text-xs font-medium text-slate-600">
                      Cuota {c.nroCuota}/{c.plazoSemanas}
                    </span>
                    {c.vencida && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                        <AlertTriangle className="h-3 w-3" />
                        Vencida ({formatDDMMYYYY(c.fechaVencimiento)})
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Vence: {formatDDMMYYYY(c.fechaVencimiento)} · Capital:{" "}
                    {formatSoles(c.amortizacion)} + Interés:{" "}
                    {formatSoles(c.interesCobrado)}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <span className="text-xs text-slate-500 block">Cuota</span>
                    <span className="text-lg font-bold text-slate-900 tabular-nums">
                      {formatSoles(c.cuotaCobrar)}
                    </span>
                  </div>

                  {c.estado === "PAGADA" ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-semibold">
                      <CheckCircle2 className="h-4 w-4" />
                      Pagada
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => pagarCuota(c.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
                    >
                      <Clock className="h-4 w-4" />
                      {busyId === `cuota-${c.id}`
                        ? "Confirmando..."
                        : "Confirmar Pago"}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
