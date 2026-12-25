"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  PlusCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { generarCronogramaPrestamo } from "@/lib/finance/engine";
import { validarSolicitudPrestamo } from "@/lib/finance/validators";
import { formatDDMMYYYY } from "@/lib/finance/dates";
import { formatSoles } from "@/lib/utils";
import { PrestamoCardPng } from "@/components/prestamo-card-png";

interface NumeroOption {
  id: number;
  codigo: string;
  etiqueta: string;
  titularNombre: string;
  topePrestamo: number;
  capitalVigente: number;
  disponible: number;
}

interface PrestamoItem {
  id: number;
  codigo: string;
  numeroCodigo: string;
  etiqueta: string;
  titularNombre: string;
  fechaDesembolso: string;
  capital: number;
  plazoSemanas: number;
  tasaAplicada: number;
  interesExactoTotal: number;
  interesCobradoTotal: number;
  totalADevolver: number;
  difRedondeoTotal: number;
  estado: "VIGENTE" | "CANCELADO";
  cuotasPagadas: number;
  cuotas: Array<{
    id: number;
    nroCuota: number;
    fechaVencimiento: string;
    saldoInicial: number;
    amortizacion: number;
    interesExacto: number;
    interesCobrado: number;
    cuotaCobrar: number;
    difRedondeo: number;
    estado: "PENDIENTE" | "PAGADA";
  }>;
}

interface PrestamosResponse {
  ciclo: {
    fechaInicio: string;
    fechaCierre: string;
    tasaSemanal: number;
    domingos: Array<{ semanaNro: number; fechaDomingo: string }>;
  };
  efectivoCaja: number;
  numeros: NumeroOption[];
  prestamos: PrestamoItem[];
}

export default function PrestamosPage() {
  const [data, setData] = useState<PrestamosResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [numeroId, setNumeroId] = useState<number>(0);
  const [capital, setCapital] = useState<string>("500");
  const [plazoSemanas, setPlazoSemanas] = useState<string>("5");
  const [fechaDesembolso, setFechaDesembolso] = useState<string>("2026-12-20");
  const [ignorarLiquidez, setIgnorarLiquidez] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch("/api/prestamos");
      const json: PrestamosResponse = await res.json();
      if (res.ok) {
        setData(json);
        if (numeroId === 0 && json.numeros.length > 0) {
          setNumeroId(json.numeros[0].id);
        }
        if (json.prestamos.length > 0 && expandedId === null) {
          setExpandedId(json.prestamos[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const numeroSeleccionado = useMemo(
    () => data?.numeros.find((n) => n.id === numeroId) ?? null,
    [data, numeroId]
  );

  const capitalNum = Number(capital);
  const plazoNum = Number(plazoSemanas);

  const validacion = useMemo(() => {
    if (!data || !numeroSeleccionado || !Number.isFinite(capitalNum) || capitalNum <= 0 || !Number.isInteger(plazoNum) || plazoNum < 1) {
      return null;
    }
    return validarSolicitudPrestamo({
      capitalSolicitado: capitalNum,
      plazoSemanas: plazoNum,
      fechaDesembolso,
      fechaCierreCiclo: data.ciclo.fechaCierre,
      capitalVigenteNumero: numeroSeleccionado.capitalVigente,
      topeNumero: numeroSeleccionado.topePrestamo,
      efectivoDisponibleCaja: data.efectivoCaja,
      permitirSinLiquidez: ignorarLiquidez,
    });
  }, [data, numeroSeleccionado, capitalNum, plazoNum, fechaDesembolso, ignorarLiquidez]);

  const previewCronograma = useMemo(() => {
    if (!data || !Number.isFinite(capitalNum) || capitalNum <= 0 || !Number.isInteger(plazoNum) || plazoNum < 1) {
      return null;
    }
    try {
      return generarCronogramaPrestamo({
        capital: capitalNum,
        plazoSemanas: plazoNum,
        fechaDesembolso,
        tasaSemanal: data.ciclo.tasaSemanal,
      });
    } catch {
      return null;
    }
  }, [data, capitalNum, plazoNum, fechaDesembolso]);

  async function handleCrearPrestamo(e: React.FormEvent) {
    e.preventDefault();
    if (!validacion?.valido) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/prestamos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          numeroId,
          capital: capitalNum,
          plazoSemanas: plazoNum,
          fechaDesembolso,
          ignorarAlertaLiquidez: ignorarLiquidez,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error al crear préstamo.");
      setExpandedId(json.prestamo.id);
      await loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error al registrar préstamo.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading || !data) {
    return (
      <div className="py-12 text-center text-slate-500 text-sm">
        Cargando módulo de préstamos...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Préstamos y Simulador en Vivo
        </h1>
        <p className="text-sm text-slate-500">
          Método Alemán (0.75% semanal al rebatir) · Redondeo superior a S/ 0.50 ·
          Liquidez en caja:{" "}
          <span className="font-bold text-emerald-700">
            {formatSoles(data.efectivoCaja)}
          </span>
        </p>
      </div>

      {/* Formulario + Vista Previa en Vivo */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <form
          onSubmit={handleCrearPrestamo}
          className="xl:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4 h-fit"
        >
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-sky-600" />
            Nuevo Préstamo
          </h2>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
              Número (Unidad Contable)
            </label>
            <select
              value={numeroId}
              onChange={(e) => setNumeroId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {data.numeros.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.codigo} — {n.etiqueta} (Disp: {formatSoles(n.disponible)})
                </option>
              ))}
            </select>
            {numeroSeleccionado && (
              <p className="text-xs text-slate-500 mt-1">
                Vigente: {formatSoles(numeroSeleccionado.capitalVigente)} / Tope:{" "}
                {formatSoles(numeroSeleccionado.topePrestamo)} ·{" "}
                <strong className="text-slate-700">
                  Disponible: {formatSoles(numeroSeleccionado.disponible)}
                </strong>
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Capital (S/)
              </label>
              <input
                type="number"
                step="0.50"
                min="10"
                max="1060"
                required
                value={capital}
                onChange={(e) => setCapital(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Plazo (Semanas)
              </label>
              <input
                type="number"
                min="1"
                max="52"
                required
                value={plazoSemanas}
                onChange={(e) => setPlazoSemanas(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
              Fecha de Desembolso (Domingo)
            </label>
            <select
              value={fechaDesembolso}
              onChange={(e) => setFechaDesembolso(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {data.ciclo.domingos.slice(0, -1).map((d) => (
                <option key={d.semanaNro} value={d.fechaDomingo}>
                  Sem {d.semanaNro} — {formatDDMMYYYY(d.fechaDomingo)}
                </option>
              ))}
            </select>
            {validacion && (
              <p className="text-xs text-slate-500 mt-1">
                Última cuota: {formatDDMMYYYY(validacion.fechaUltimaCuota)} · Máx.
                permitido: {validacion.maxSemanasPermitidas} sem.
              </p>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={ignorarLiquidez}
              onChange={(e) => setIgnorarLiquidez(e.target.checked)}
              className="rounded border-slate-300"
            />
            Permitir desembolso aunque la caja muestre liquidez insuficiente (solo advertencia)
          </label>

          {/* Errores de validación */}
          {validacion && validacion.errores.length > 0 && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 space-y-1 text-xs text-rose-700">
              {validacion.errores.map((err, i) => (
                <div key={i} className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}

          {validacion && validacion.advertencias.length > 0 && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-1 text-xs text-amber-800">
              {validacion.advertencias.map((adv, i) => (
                <div key={i} className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{adv}</span>
                </div>
              ))}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !validacion?.valido}
            className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold text-sm shadow-sm disabled:opacity-50"
          >
            {submitting
              ? "Registrando y congelando cuotas..."
              : "Aprobar y Congelar Préstamo"}
          </button>
        </form>

        {/* Vista Previa en Vivo */}
        <div className="xl:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-slate-900">
              Vista Previa del Cronograma
            </h2>
            {previewCronograma && (
              <span className="text-xs text-slate-500">
                Int. Exacto: {formatSoles(previewCronograma.totales.interesExacto)} ·
                Excedente Redondeo:{" "}
                <strong className="text-emerald-700">
                  +{formatSoles(previewCronograma.totales.difRedondeo)}
                </strong>
              </span>
            )}
          </div>

          {previewCronograma && numeroSeleccionado ? (
            <PrestamoCardPng
              titularNombre={numeroSeleccionado.titularNombre}
              fechaDesembolso={fechaDesembolso}
              capital={previewCronograma.capital}
              tasaSemanal={previewCronograma.tasaSemanal}
              cuotas={previewCronograma.cuotas}
              showExportButtons={false}
            />
          ) : (
            <p className="text-sm text-slate-400 py-8 text-center">
              Ingresa un capital y plazo válido para simular el cronograma.
            </p>
          )}
        </div>
      </div>

      {/* Historial de Préstamos Guardados con Exportación en 1 Clic */}
      <div className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          Préstamos Registrados ({data.prestamos.length})
        </h2>

        {data.prestamos.map((p) => {
          const isOpen = expandedId === p.id;
          return (
            <div
              key={p.id}
              className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
            >
              <div
                onClick={() => setExpandedId(isOpen ? null : p.id)}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-slate-50"
              >
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-mono text-sm font-bold px-2.5 py-1 rounded bg-sky-100 text-sky-900">
                    {p.codigo}
                  </span>
                  <div>
                    <p className="font-bold text-slate-900">
                      {p.titularNombre}{" "}
                      <span className="font-mono text-xs font-normal text-slate-500">
                        ({p.numeroCodigo})
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">
                      Desembolso: {formatDDMMYYYY(p.fechaDesembolso)} ·{" "}
                      {p.cuotasPagadas}/{p.plazoSemanas} cuotas pagadas · Dif.
                      redondeo: +{formatSoles(p.difRedondeoTotal)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right tabular-nums">
                    <p className="text-xs text-slate-500">
                      Capital {formatSoles(p.capital)}
                    </p>
                    <p className="text-sm font-bold text-slate-900">
                      Total: {formatSoles(p.totalADevolver)}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      p.estado === "VIGENTE"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {p.estado}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="h-5 w-5 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-slate-400" />
                  )}
                </div>
              </div>

              {isOpen && (
                <div className="border-t border-slate-200 p-5 bg-slate-50/60">
                  <PrestamoCardPng
                    prestamoId={p.id}
                    codigo={p.codigo}
                    titularNombre={p.titularNombre}
                    fechaDesembolso={p.fechaDesembolso}
                    capital={p.capital}
                    tasaSemanal={p.tasaAplicada}
                    cuotas={p.cuotas}
                    showExportButtons={true}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
