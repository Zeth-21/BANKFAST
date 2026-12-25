import { addWeeksISO } from "./dates";

/**
 * Motor financiero determinista para la Junta Vecinal (53 semanas).
 * Todas las operaciones de dinero usan céntimos enteros para eliminar errores IEEE 754.
 */

export const TASA_SEMANAL_DEFAULT = 0.0075; // 3% mensual / 4 semanas
export const APORTE_SEMANAL_DEFAULT = 20.0;
export const TOPE_POR_NUMERO_DEFAULT = 1060.0;
export const MULTIPLO_REDONDEO_DEFAULT = 0.5;

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function toCents(val: number): number {
  return Math.round((val + Number.EPSILON) * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

/**
 * Redondeo HACIA ARRIBA al múltiplo de S/ 0.50 más cercano (cobros de préstamos).
 * Ej: 0.25 -> 0.50, 0.75 -> 1.00, 2.25 -> 2.50, 3.75 -> 4.00
 */
export function ceilHalf(val: number): number {
  const cents = toCents(val);
  return Math.ceil(cents / 50) * 0.5;
}

/**
 * Redondeo HACIA ABAJO al múltiplo de S/ 0.50 más cercano (liquidación final por número).
 * Ej: 1189.60 -> 1189.50, 1189.49 -> 1189.00, 1189.50 -> 1189.50
 */
export function floorHalf(val: number): number {
  const cents = toCents(val);
  return Math.floor(cents / 50) * 0.5;
}

export interface CuotaCalculada {
  nroCuota: number;
  fechaVencimiento: string; // YYYY-MM-DD
  saldoInicial: number;
  amortizacion: number;
  interesExacto: number;
  interesCobrado: number;
  cuotaCobrar: number;
  difRedondeo: number;
}

export interface CronogramaPrestamo {
  capital: number;
  plazoSemanas: number;
  tasaSemanal: number;
  fechaDesembolso: string;
  fechaUltimaCuota: string;
  cuotas: CuotaCalculada[];
  totales: {
    amortizacion: number;
    interesExacto: number;
    interesCobrado: number;
    cuotaTotal: number;
    difRedondeo: number;
  };
}

/**
 * Genera el cronograma bajo Método Alemán (amortización de capital constante, interés al rebatir).
 * Regla de redondeo: cuota a cobrar e interés cobrado redondeados hacia arriba a múltiplos de S/ 0.50,
 * garantizando cuadre exacto: amortizacion + interesCobrado === cuotaCobrar.
 */
export function generarCronogramaPrestamo(params: {
  capital: number;
  plazoSemanas: number;
  fechaDesembolso: string; // YYYY-MM-DD
  tasaSemanal?: number;
}): CronogramaPrestamo {
  const { capital, plazoSemanas, fechaDesembolso } = params;
  const tasaSemanal = params.tasaSemanal ?? TASA_SEMANAL_DEFAULT;

  if (!Number.isFinite(capital) || capital <= 0) {
    throw new Error("El capital del préstamo debe ser mayor a 0.");
  }
  if (!Number.isInteger(plazoSemanas) || plazoSemanas < 1) {
    throw new Error("El plazo en semanas debe ser un entero mayor o igual a 1.");
  }
  if (!Number.isFinite(tasaSemanal) || tasaSemanal < 0) {
    throw new Error("La tasa semanal no puede ser negativa.");
  }

  const capitalCents = toCents(capital);
  const amortBaseCents = Math.floor(capitalCents / plazoSemanas);
  let saldoCents = capitalCents;

  const cuotas: CuotaCalculada[] = [];
  let sumAmortCents = 0;
  let sumIntExactoCents = 0;
  let sumIntCobradoCents = 0;
  let sumCuotaCents = 0;
  let sumDifCents = 0;

  for (let k = 1; k <= plazoSemanas; k++) {
    const isLast = k === plazoSemanas;
    // La última cuota ajusta céntimos para cerrar el saldo en 0.00 exactos
    const amortCents = isLast ? saldoCents : amortBaseCents;

    const saldoInicial = fromCents(saldoCents);
    const amortizacion = fromCents(amortCents);

    const interesExacto = round2(saldoInicial * tasaSemanal);
    const intExactoCents = toCents(interesExacto);

    // Redondeo hacia arriba al múltiplo de S/ 0.50 para la cuota total;
    // el interés cobrado absorbe cualquier excedente de redondeo de forma transparente
    // asegurando que AMORT + INTERES === CUOTA en el cronograma.
    const cuotaCobrar = ceilHalf(fromCents(amortCents + intExactoCents));
    const cuotaCents = toCents(cuotaCobrar);
    const intCobradoCents = cuotaCents - amortCents;
    const interesCobrado = fromCents(intCobradoCents);
    const difCents = intCobradoCents - intExactoCents;
    const difRedondeo = fromCents(difCents);

    const fechaVencimiento = addWeeksISO(fechaDesembolso, k);

    cuotas.push({
      nroCuota: k,
      fechaVencimiento,
      saldoInicial,
      amortizacion,
      interesExacto,
      interesCobrado,
      cuotaCobrar,
      difRedondeo,
    });

    saldoCents -= amortCents;
    sumAmortCents += amortCents;
    sumIntExactoCents += intExactoCents;
    sumIntCobradoCents += intCobradoCents;
    sumCuotaCents += cuotaCents;
    sumDifCents += difCents;
  }

  return {
    capital: fromCents(capitalCents),
    plazoSemanas,
    tasaSemanal,
    fechaDesembolso,
    fechaUltimaCuota: cuotas[cuotas.length - 1].fechaVencimiento,
    cuotas,
    totales: {
      amortizacion: fromCents(sumAmortCents),
      interesExacto: fromCents(sumIntExactoCents),
      interesCobrado: fromCents(sumIntCobradoCents),
      cuotaTotal: fromCents(sumCuotaCents),
      difRedondeo: fromCents(sumDifCents),
    },
  };
}

export interface LiquidacionNumeroInput {
  numeroId: number;
  codigo: string;
  etiqueta: string;
  titularId: number;
  titularNombre: string;
  aportesAcumulados: number;
  deudaPendiente: number;
}

export interface LiquidacionNumeroResultado extends LiquidacionNumeroInput {
  utilidadAsignada: number;
  netoExacto: number;
  netoEntregar: number; // Redondeo inferior a S/ 0.50 POR CADA NÚMERO
  sobranteRedondeo: number;
}

export interface LiquidacionTitularResultado {
  titularId: number;
  titularNombre: string;
  cantidadNumeros: number;
  codigos: string[];
  aportesAcumulados: number;
  utilidadAsignada: number;
  deudaPendiente: number;
  netoExacto: number;
  netoEntregar: number; // Suma de netoEntregar de cada uno de sus números
  sobranteRedondeo: number;
}

/**
 * Calcula la liquidación final por cada número de manera dinámica según el total de números activos.
 * El redondeo inferior a S/ 0.50 se aplica individualmente por cada número.
 */
export function calcularLiquidacionFinal(params: {
  numeros: LiquidacionNumeroInput[];
  totalInteresesCobrados: number;
}): {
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
} {
  const { numeros, totalInteresesCobrados } = params;
  const totalNumerosActivos = numeros.length;

  const utilidadPorNumero =
    totalNumerosActivos > 0 ? round2(totalInteresesCobrados / totalNumerosActivos) : 0;

  const porNumero: LiquidacionNumeroResultado[] = numeros.map((n) => {
    const netoExacto = round2(n.aportesAcumulados + utilidadPorNumero - n.deudaPendiente);
    const netoEntregar = netoExacto > 0 ? floorHalf(netoExacto) : netoExacto;
    const sobranteRedondeo =
      netoExacto > 0 ? round2(netoExacto - netoEntregar) : 0;

    return {
      ...n,
      utilidadAsignada: utilidadPorNumero,
      netoExacto,
      netoEntregar,
      sobranteRedondeo,
    };
  });

  const titularMap = new Map<number, LiquidacionTitularResultado>();
  for (const item of porNumero) {
    const existing = titularMap.get(item.titularId);
    if (!existing) {
      titularMap.set(item.titularId, {
        titularId: item.titularId,
        titularNombre: item.titularNombre,
        cantidadNumeros: 1,
        codigos: [item.codigo],
        aportesAcumulados: item.aportesAcumulados,
        utilidadAsignada: item.utilidadAsignada,
        deudaPendiente: item.deudaPendiente,
        netoExacto: item.netoExacto,
        netoEntregar: item.netoEntregar,
        sobranteRedondeo: item.sobranteRedondeo,
      });
    } else {
      existing.cantidadNumeros += 1;
      existing.codigos.push(item.codigo);
      existing.aportesAcumulados = round2(existing.aportesAcumulados + item.aportesAcumulados);
      existing.utilidadAsignada = round2(existing.utilidadAsignada + item.utilidadAsignada);
      existing.deudaPendiente = round2(existing.deudaPendiente + item.deudaPendiente);
      existing.netoExacto = round2(existing.netoExacto + item.netoExacto);
      existing.netoEntregar = round2(existing.netoEntregar + item.netoEntregar);
      existing.sobranteRedondeo = round2(existing.sobranteRedondeo + item.sobranteRedondeo);
    }
  }

  const porTitular = Array.from(titularMap.values());

  const totales = porNumero.reduce(
    (acc, item) => ({
      aportesAcumulados: round2(acc.aportesAcumulados + item.aportesAcumulados),
      utilidadAsignada: round2(acc.utilidadAsignada + item.utilidadAsignada),
      deudaPendiente: round2(acc.deudaPendiente + item.deudaPendiente),
      netoExacto: round2(acc.netoExacto + item.netoExacto),
      netoEntregar: round2(acc.netoEntregar + item.netoEntregar),
      sobranteRedondeo: round2(acc.sobranteRedondeo + item.sobranteRedondeo),
    }),
    {
      aportesAcumulados: 0,
      utilidadAsignada: 0,
      deudaPendiente: 0,
      netoExacto: 0,
      netoEntregar: 0,
      sobranteRedondeo: 0,
    }
  );

  return {
    totalNumerosActivos,
    utilidadPorNumero,
    porNumero,
    porTitular,
    totales,
  };
}
