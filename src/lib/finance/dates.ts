/**
 * Utilidades puras de fechas calendario (ISO YYYY-MM-DD) sin desfase horario.
 * Evita que fechas de domingos en America/Lima (UTC-5) retrocedan a sábado.
 */

const MESES_ES_MAYUS = [
  "ENERO",
  "FEBRERO",
  "MARZO",
  "ABRIL",
  "MAYO",
  "JUNIO",
  "JULIO",
  "AGOSTO",
  "SEPTIEMBRE",
  "OCTUBRE",
  "NOVIEMBRE",
  "DICIEMBRE",
] as const;

export function parseISODate(iso: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) {
    throw new Error(`Fecha ISO inválida (se esperaba YYYY-MM-DD): ${iso}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Fecha calendario inexistente: ${iso}`);
  }
  return { year, month, day };
}

export function dateToISO(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Convierte un YYYY-MM-DD a Date UTC medianoche seguro para columnas PostgreSQL DATE.
 */
export function isoToUTCDate(iso: string): Date {
  const { year, month, day } = parseISODate(iso);
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
}

/**
 * Suma `days` días calendario a una fecha ISO YYYY-MM-DD.
 */
export function addDaysISO(iso: string, days: number): string {
  const { year, month, day } = parseISODate(iso);
  const utc = Date.UTC(year, month - 1, day + days);
  return dateToISO(new Date(utc));
}

export function addWeeksISO(iso: string, weeks: number): string {
  return addDaysISO(iso, weeks * 7);
}

/**
 * Diferencia entera en días: (isoB - isoA).
 */
export function diffDaysISO(isoA: string, isoB: string): number {
  const a = isoToUTCDate(isoA).getTime();
  const b = isoToUTCDate(isoB).getTime();
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

/**
 * Formatea YYYY-MM-DD -> DD/MM/YYYY
 */
export function formatDDMMYYYY(iso: string): string {
  const { year, month, day } = parseISODate(iso);
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
}

/**
 * Formatea cabecera obligatoria de préstamo: "PRESTAMO DICIEMBRE 20"
 */
export function formatCabeceraPrestamo(iso: string): string {
  const { month, day } = parseISODate(iso);
  const mes = MESES_ES_MAYUS[month - 1];
  return `PRESTAMO ${mes} ${day}`;
}

/**
 * Genera los N domingos consecutivos del ciclo (Semana 1..totalSemanas).
 */
export function generarDomingosCiclo(
  fechaInicioISO: string,
  totalSemanas = 53
): Array<{ semanaNro: number; fechaDomingo: string }> {
  const domingos: Array<{ semanaNro: number; fechaDomingo: string }> = [];
  for (let i = 0; i < totalSemanas; i++) {
    domingos.push({
      semanaNro: i + 1,
      fechaDomingo: addWeeksISO(fechaInicioISO, i),
    });
  }
  return domingos;
}

/**
 * Retorna la fecha de hoy en America/Lima (UTC-5) en formato YYYY-MM-DD.
 */
export function todayLimaISO(): string {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}
