"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Wallet,
  HandCoins,
  TrendingUp,
  PiggyBank,
  CalendarClock,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { formatSoles } from "@/lib/utils";
import { formatDDMMYYYY } from "@/lib/finance/dates";

interface DashboardData {
  ciclo: {
    nombre: string;
    fechaInicio: string;
    fechaCierre: string;
    totalSemanas: number;
    aporteSemanal: number;
    tasaSemanal: number;
    topePorNumero: number;
  };
  kpis: {
    efectivoCaja: number;
    capitalVigente: number;
    interesesCobrados: number;
    excedenteRedondeo: number;
    utilidadPorNumero: number;
    totalNumerosActivos: number;
    semanaActual: number;
    totalSemanas: number;
  };
  flujoSemanal: Array<{ fecha: string; entradas: number; salidas: number }>;
  usoCreditoPorTitular: Array<{
    titular: string;
    numeros: number;
    topeTotal: number;
    usado: number;
    disponible: number;
  }>;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadDashboard() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Error cargando datos.");
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de conexión.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-500 text-sm">
        Cargando resumen ejecutivo...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl bg-rose-50 border border-rose-200 p-6 text-rose-800">
        <p className="font-semibold">No se pudo cargar el dashboard</p>
        <p className="text-sm mt-1">{error}</p>
        <button
          onClick={loadDashboard}
          className="mt-3 px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-medium"
        >
          Reintentar
        </button>
      </div>
    );
  }

  const progresoPct = Math.round(
    (data.kpis.semanaActual / data.kpis.totalSemanas) * 100
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Resumen Ejecutivo
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {data.ciclo.nombre} · Del {formatDDMMYYYY(data.ciclo.fechaInicio)} al{" "}
            {formatDDMMYYYY(data.ciclo.fechaCierre)} ·{" "}
            <span className="font-semibold text-slate-700">
              {data.kpis.totalNumerosActivos} números activos
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            Actualizar
          </button>
          <Link
            href="/domingo"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold shadow-sm"
          >
            Ir a Modo Domingo
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* 5 KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Efectivo en Caja
            </span>
            <Wallet className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {formatSoles(data.kpis.efectivoCaja)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Saldo real disponible</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Capital Prestado
            </span>
            <HandCoins className="h-5 w-5 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {formatSoles(data.kpis.capitalVigente)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Vigente por recuperar</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Intereses Cobrados
            </span>
            <TrendingUp className="h-5 w-5 text-sky-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {formatSoles(data.kpis.interesesCobrados)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Incluye {formatSoles(data.kpis.excedenteRedondeo)} por redondeo
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Utilidad / Número
            </span>
            <PiggyBank className="h-5 w-5 text-indigo-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {formatSoles(data.kpis.utilidadPorNumero)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Dividido entre {data.kpis.totalNumerosActivos} números
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Progreso Ciclo
            </span>
            <CalendarClock className="h-5 w-5 text-slate-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            Sem {data.kpis.semanaActual} / {data.kpis.totalSemanas}
          </p>
          <div className="w-full bg-slate-100 rounded-full h-2 mt-2">
            <div
              className="bg-sky-600 h-2 rounded-full transition-all"
              style={{ width: `${progresoPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Gráficos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-1">
            Flujo de Caja por Fecha
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Entradas (aportes y cuotas) vs. Salidas (desembolsos de préstamos)
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.flujoSemanal.map((f) => ({
                  ...f,
                  fechaLabel: formatDDMMYYYY(f.fecha),
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="fechaLabel" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip
                  formatter={(value: number) => formatSoles(value)}
                />
                <Legend />
                <Bar dataKey="entradas" name="Entradas (S/)" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="salidas" name="Salidas (S/)" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-1">
            Uso de Tope de Crédito por Titular
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Capital vigente vs. tope acumulativo (S/ 1,060.00 por cada número)
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.usoCreditoPorTitular.slice(0, 10)}
                layout="vertical"
                margin={{ left: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" fontSize={11} />
                <YAxis dataKey="titular" type="category" width={110} fontSize={10} />
                <Tooltip formatter={(value: number) => formatSoles(value)} />
                <Legend />
                <Bar dataKey="usado" name="Usado (S/)" stackId="a" fill="#f59e0b" />
                <Bar dataKey="disponible" name="Disponible (S/)" stackId="a" fill="#cbd5e1" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
