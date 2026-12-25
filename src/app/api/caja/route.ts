import { NextResponse } from "next/server";
import { TipoMovimientoCaja } from "@prisma/client";
import { prisma } from "@/lib/db";
import { dateToISO } from "@/lib/finance/dates";
import { round2 } from "@/lib/finance/engine";
import { getSaldoCajaTx } from "@/lib/finance/ledger";
import { decimalToNumber } from "@/lib/utils";

const VALID_TIPOS = new Set<string>(["APORTE", "DESEMBOLSO", "PAGO_CUOTA", "AJUSTE"]);

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const tipoParam = searchParams.get("tipo");
    const where =
      tipoParam && VALID_TIPOS.has(tipoParam)
        ? { tipo: tipoParam as TipoMovimientoCaja }
        : {};

    const [movimientos, saldoActual] = await Promise.all([
      prisma.movimientoCaja.findMany({
        where,
        orderBy: { id: "desc" },
        take: 300,
      }),
      getSaldoCajaTx(),
    ]);

    const items = movimientos.map((m) => ({
      id: m.id,
      fecha: dateToISO(m.fecha),
      tipo: m.tipo,
      referenciaId: m.referenciaId,
      descripcion: m.descripcion,
      montoEntrada: decimalToNumber(m.montoEntrada),
      montoSalida: decimalToNumber(m.montoSalida),
      saldoResultante: decimalToNumber(m.saldoResultante),
      creadoEn: m.creadoEn.toISOString(),
    }));

    const totalEntradas = items.reduce((s, m) => round2(s + m.montoEntrada), 0);
    const totalSalidas = items.reduce((s, m) => round2(s + m.montoSalida), 0);

    return NextResponse.json({
      saldoActual,
      totalEntradas,
      totalSalidas,
      movimientos: items,
    });
  } catch (error) {
    console.error("Error en GET /api/caja:", error);
    return NextResponse.json(
      { error: "Error al consultar el libro mayor de caja." },
      { status: 500 }
    );
  }
}
