"use client";

import React, { useEffect, useState } from "react";
import { UserPlus, Plus, Pencil, Check, X } from "lucide-react";
import { formatSoles } from "@/lib/utils";

interface NumeroInfo {
  id: number;
  codigo: string;
  etiqueta: string;
  topePrestamo: number;
  capitalVigente: number;
  disponiblePrestamo: number;
  aportesPagadosCount: number;
  aportesPagadosMonto: number;
}

interface TitularInfo {
  id: number;
  nombreCompleto: string;
  telefonoWhatsapp: string | null;
  cantidadNumeros: number;
  aporteSemanalTotal: number;
  numeros: NumeroInfo[];
}

export default function SociosPage() {
  const [titulares, setTitulares] = useState<TitularInfo[]>([]);
  const [totalNumeros, setTotalNumeros] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Form nuevo socio
  const [nombreNuevo, setNombreNuevo] = useState("");
  const [whatsappNuevo, setWhatsappNuevo] = useState("");
  const [cantidadNueva, setCantidadNueva] = useState("1");

  // Edición en línea de titular (útil para renombrar SOCIO 26)
  const [editId, setEditId] = useState<number | null>(null);
  const [editNombre, setEditNombre] = useState("");
  const [editWhatsapp, setEditWhatsapp] = useState("");

  async function loadSocios() {
    setLoading(true);
    try {
      const res = await fetch("/api/socios");
      const json = await res.json();
      if (res.ok) {
        setTitulares(json.titulares);
        setTotalNumeros(json.totalNumerosActivos);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSocios();
  }, []);

  async function handleCrearSocio(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/socios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombreCompleto: nombreNuevo,
          telefonoWhatsapp: whatsappNuevo || null,
          cantidadNumeros: Number(cantidadNueva),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setNombreNuevo("");
      setWhatsappNuevo("");
      setCantidadNueva("1");
      await loadSocios();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error al crear socio.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAgregarNumero(titularId: number, titularNombre: string) {
    if (
      !confirm(
        `¿Agregar un nuevo Número (con 53 semanas de aportes) a ${titularNombre}?`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/numeros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titularId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      await loadSocios();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error al agregar número.");
    } finally {
      setBusy(false);
    }
  }

  async function handleGuardarEdicion(titularId: number) {
    setBusy(true);
    try {
      const res = await fetch(`/api/socios/${titularId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombreCompleto: editNombre,
          telefonoWhatsapp: editWhatsapp || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setEditId(null);
      await loadSocios();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error al actualizar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Socios y Números ({totalNumeros} activos)
        </h1>
        <p className="text-sm text-slate-500">
          Padrón dinámico: puedes renombrar titulares o incorporar nuevos socios
          y números en cualquier momento (se generan sus 53 semanas automáticamente).
        </p>
      </div>

      {/* Formulario incorporar nuevo socio + número(s) */}
      <form
        onSubmit={handleCrearSocio}
        className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-5">
          <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
            Nuevo Socio / Titular
          </label>
          <input
            type="text"
            required
            placeholder="Ej. CARLOS MENDOZA"
            value={nombreNuevo}
            onChange={(e) => setNombreNuevo(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
            WhatsApp (Opcional)
          </label>
          <input
            type="text"
            placeholder="999 888 777"
            value={whatsappNuevo}
            onChange={(e) => setWhatsappNuevo(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
            Cant. Números
          </label>
          <input
            type="number"
            min="1"
            max="10"
            required
            value={cantidadNueva}
            onChange={(e) => setCantidadNueva(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            Incorporar
          </button>
        </div>
      </form>

      {/* Lista de Titulares */}
      {loading ? (
        <div className="py-12 text-center text-slate-500 text-sm">
          Cargando padrón...
        </div>
      ) : (
        <div className="space-y-3">
          {titulares.map((t) => {
            const isEditing = editId === t.id;
            return (
              <div
                key={t.id}
                className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <input
                        value={editNombre}
                        onChange={(e) => setEditNombre(e.target.value)}
                        className="rounded-md border border-slate-300 px-2.5 py-1.5 text-sm font-semibold"
                      />
                      <input
                        value={editWhatsapp}
                        onChange={(e) => setEditWhatsapp(e.target.value)}
                        placeholder="WhatsApp"
                        className="rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleGuardarEdicion(t.id)}
                        className="p-1.5 rounded-md bg-emerald-600 text-white"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditId(null)}
                        className="p-1.5 rounded-md bg-slate-200 text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900">
                          {t.nombreCompleto}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setEditId(t.id);
                            setEditNombre(t.nombreCompleto);
                            setEditWhatsapp(t.telefonoWhatsapp ?? "");
                          }}
                          className="p-1 text-slate-400 hover:text-sky-600"
                          title="Editar nombre o WhatsApp"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-slate-500">
                        {t.cantidadNumeros} número(s) · Aporte semanal:{" "}
                        <strong>{formatSoles(t.aporteSemanalTotal)}</strong>
                        {t.telefonoWhatsapp ? ` · WhatsApp: ${t.telefonoWhatsapp}` : ""}
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAgregarNumero(t.id, t.nombreCompleto)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar Número
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {t.numeros.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-slate-800">
                          {n.codigo}
                        </span>
                        <span className="text-slate-500">
                          {n.aportesPagadosCount}/53 sem ({formatSoles(n.aportesPagadosMonto)})
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-600">
                        <span>Vigente: {formatSoles(n.capitalVigente)}</span>
                        <span className="font-semibold text-emerald-700">
                          Disp: {formatSoles(n.disponiblePrestamo)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
