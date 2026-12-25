import { Prisma, TipoMovimientoCaja } from "@prisma/client";
import { prisma } from "../db";
import { isoToUTCDate } from "./dates";
import { round2 } from "./engine";
import { decimalToNumber } from "../utils";

export type PrismaTx = Prisma.TransactionClient;

export async function getCicloActivo(tx: PrismaTx | typeof prisma = prisma) {
  const ciclo = await tx.cicloJunta.findFirst({
    where: { activo: true },
    orderBy: { id: "desc" },
  });
  if (!ciclo) {
    throw new Error(
      "No existe un ciclo de junta activo. Ejecuta el seed inicial (npm run db:seed)."
    );
  }
  return ciclo;
}

/**
 * Obtiene el saldo real actual en caja a partir del último asiento del Libro Mayor.
 */
export async function getSaldoCajaTx(tx: PrismaTx | typeof prisma = prisma): Promise<number> {
  const ultimo = await tx.movimientoCaja.findFirst({
    orderBy: { id: "desc" },
    select: { saldoResultante: true },
  });
  return ultimo ? decimalToNumber(ultimo.saldoResultante) : 0;
}

/**
 * Registra un movimiento inmutable en el Libro Mayor (movimientos_caja)
 * calculando automáticamente el saldo resultante dentro de la transacción ACID.
 */
export async function registrarMovimientoCajaTx(
  tx: PrismaTx,
  params: {
    fechaISO: string;
    tipo: TipoMovimientoCaja;
    referenciaId: string;
    descripcion: string;
    montoEntrada?: number;
    montoSalida?: number;
  }
) {
  const entrada = round2(params.montoEntrada ?? 0);
  const salida = round2(params.montoSalida ?? 0);
  const saldoActual = await getSaldoCajaTx(tx);
  const nuevoSaldo = round2(saldoActual + entrada - salida);

  return tx.movimientoCaja.create({
    data: {
      fecha: isoToUTCDate(params.fechaISO),
      tipo: params.tipo,
      referenciaId: params.referenciaId,
      descripcion: params.descripcion,
      montoEntrada: entrada.toFixed(2),
      montoSalida: salida.toFixed(2),
      saldoResultante: nuevoSaldo.toFixed(2),
    },
  });
}

/**
 * Calcula el capital vigente pendiente de un número sumando las amortizaciones de cuotas PENDIENTES.
 */
export async function getCapitalVigenteNumeroTx(
  tx: PrismaTx | typeof prisma,
  numeroId: number
): Promise<number> {
  const agg = await tx.cuotaPrestamo.aggregate({
    where: {
      estado: "PENDIENTE",
      prestamo: {
        numeroId,
        estado: "VIGENTE",
      },
    },
    _sum: {
      amortizacion: true,
    },
  });
  return agg._sum.amortizacion ? decimalToNumber(agg._sum.amortizacion) : 0;
}
