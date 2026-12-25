import { z } from "zod";
import { addWeeksISO, diffDaysISO, formatDDMMYYYY } from "./dates";
import { round2, toCents } from "./engine";

export const crearPrestamoSchema = z.object({
  numeroId: z.number().int().positive("Debes seleccionar un número válido."),
  capital: z
    .number()
    .positive("El capital debe ser mayor a S/ 0.00.")
    .max(1060, "El capital no puede superar el tope por número (S/ 1,060.00)."),
  plazoSemanas: z
    .number()
    .int("El plazo debe ser un número entero de semanas.")
    .min(1, "El plazo mínimo es 1 semana.")
    .max(52, "El plazo máximo es 52 semanas."),
  fechaDesembolso: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe estar en formato YYYY-MM-DD."),
  ignorarAlertaLiquidez: z.boolean().optional().default(false),
});

export interface ValidacionPrestamoContexto {
  capitalSolicitado: number;
  plazoSemanas: number;
  fechaDesembolso: string;
  fechaCierreCiclo: string;
  capitalVigenteNumero: number;
  topeNumero: number;
  efectivoDisponibleCaja: number;
  permitirSinLiquidez?: boolean;
}

export interface ResultadoValidacionPrestamo {
  valido: boolean;
  errores: string[];
  advertencias: string[];
  maxSemanasPermitidas: number;
  disponibleNumero: number;
  fechaUltimaCuota: string;
}

/**
 * Ejecuta las validaciones obligatorias antes de aprobar y congelar un préstamo.
 */
export function validarSolicitudPrestamo(
  ctx: ValidacionPrestamoContexto
): ResultadoValidacionPrestamo {
  const errores: string[] = [];
  const advertencias: string[] = [];

  const disponibleNumero = round2(ctx.topeNumero - ctx.capitalVigenteNumero);
  const diasHastaCierre = diffDaysISO(ctx.fechaDesembolso, ctx.fechaCierreCiclo);
  const maxSemanasPermitidas = Math.max(0, Math.floor(diasHastaCierre / 7));
  const fechaUltimaCuota = addWeeksISO(ctx.fechaDesembolso, ctx.plazoSemanas);

  // 1. Tope por Número
  if (toCents(ctx.capitalVigenteNumero + ctx.capitalSolicitado) > toCents(ctx.topeNumero)) {
    errores.push(
      `El número excede su tope máximo de S/ ${ctx.topeNumero.toFixed(2)}. ` +
        `Capital vigente actual: S/ ${ctx.capitalVigenteNumero.toFixed(2)}. ` +
        `Disponible máximo: S/ ${Math.max(0, disponibleNumero).toFixed(2)}.`
    );
  }

  // 2. Fecha de Cierre (ninguna cuota puede vencer después del 19/12/2027)
  if (diasHastaCierre < 7) {
    errores.push(
      `La fecha de desembolso (${formatDDMMYYYY(ctx.fechaDesembolso)}) está demasiado cerca del cierre ` +
        `(${formatDDMMYYYY(ctx.fechaCierreCiclo)}). No quedan semanas disponibles para préstamos.`
    );
  } else if (ctx.plazoSemanas > maxSemanasPermitidas) {
    errores.push(
      `La última cuota vencería el ${formatDDMMYYYY(fechaUltimaCuota)}, posterior al cierre del ciclo ` +
        `(${formatDDMMYYYY(ctx.fechaCierreCiclo)}). Máximo permitido desde esta fecha: ${maxSemanasPermitidas} semana(s).`
    );
  }

  // 3. Liquidez en Caja
  if (toCents(ctx.efectivoDisponibleCaja) < toCents(ctx.capitalSolicitado)) {
    const msg =
      `Liquidez insuficiente en caja. Disponible actual: S/ ${ctx.efectivoDisponibleCaja.toFixed(2)}, ` +
      `solicitado: S/ ${ctx.capitalSolicitado.toFixed(2)}.`;
    if (ctx.permitirSinLiquidez) {
      advertencias.push(msg);
    } else {
      errores.push(msg);
    }
  }

  return {
    valido: errores.length === 0,
    errores,
    advertencias,
    maxSemanasPermitidas,
    disponibleNumero: Math.max(0, disponibleNumero),
    fechaUltimaCuota,
  };
}
