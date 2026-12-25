import ExcelJS from "exceljs";
import { formatCabeceraPrestamo, formatDDMMYYYY } from "../finance/dates";
import type {
  LiquidacionNumeroResultado,
  LiquidacionTitularResultado,
} from "../finance/engine";

export interface PrestamoExportData {
  codigo: string;
  titularNombre: string;
  numeroCodigo: string;
  fechaDesembolsoISO: string;
  capital: number;
  tasaSemanal: number; // ej. 0.0075
  cuotas: Array<{
    nroCuota: number;
    saldoInicial: number;
    amortizacion: number;
    interesCobrado: number;
    cuotaCobrar: number;
    fechaVencimientoISO: string;
  }>;
}

const THIN_BLACK_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FF000000" } },
  left: { style: "thin", color: { argb: "FF000000" } },
  bottom: { style: "thin", color: { argb: "FF000000" } },
  right: { style: "thin", color: { argb: "FF000000" } },
};

/**
 * Genera el archivo .xlsx de un préstamo respetando EXACTAMENTE la estructura visual obligatoria:
 * - Filas 1 a 4: Cabecera
 * - Fila 5: Encabezado azul #5B9BD5 con 6 columnas exactas (N°, SALDO, AMORT, INTERES, CUOTA, FECHA)
 * - Filas 6..(5+n): Cuotas con formato #,##0.00 y DD/MM/YYYY
 * - Fila final: TOTAL | 0.00 | SUM(AMORT) | SUM(INTERES) | SUM(CUOTA) | vacío
 */
export async function generarExcelPrestamo(data: PrestamoExportData): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Sistema Administrativo de Junta Vecinal";
  wb.created = new Date();

  const ws = wb.addWorksheet(data.codigo);
  ws.views = [{ showGridLines: true }];

  ws.columns = [
    { width: 10 }, // A: N°
    { width: 14 }, // B: SALDO
    { width: 14 }, // C: AMORT
    { width: 14 }, // D: INTERES
    { width: 14 }, // E: CUOTA
    { width: 16 }, // F: FECHA
  ];

  // Fila 1: PRESTAMO [MES EN MAYÚSCULAS] [DÍA]
  ws.mergeCells("A1:F1");
  const cell1 = ws.getCell("A1");
  cell1.value = formatCabeceraPrestamo(data.fechaDesembolsoISO);
  cell1.font = { name: "Calibri", size: 12, bold: true, color: { argb: "FF000000" } };
  cell1.alignment = { horizontal: "left", vertical: "middle" };
  ws.getRow(1).height = 22;

  // Fila 2: PRESTAMO | [Monto con 2 decimales]
  ws.getCell("A2").value = "PRESTAMO";
  ws.getCell("A2").font = { name: "Calibri", size: 11, bold: true };
  ws.getCell("B2").value = data.capital;
  ws.getCell("B2").numFmt = "#,##0.00";
  ws.getCell("B2").font = { name: "Calibri", size: 11, bold: true };
  ws.getCell("B2").alignment = { horizontal: "right" };
  ws.getRow(2).height = 20;

  // Fila 3: INTERES | 0.75%
  ws.getCell("A3").value = "INTERES";
  ws.getCell("A3").font = { name: "Calibri", size: 11, bold: true };
  ws.getCell("B3").value = data.tasaSemanal;
  ws.getCell("B3").numFmt = "0.00%";
  ws.getCell("B3").font = { name: "Calibri", size: 11, bold: true };
  ws.getCell("B3").alignment = { horizontal: "right" };
  ws.getRow(3).height = 20;

  // Fila 4: [Nombre del Titular]
  ws.mergeCells("A4:F4");
  const cell4 = ws.getCell("A4");
  cell4.value = data.titularNombre.toUpperCase();
  cell4.font = { name: "Calibri", size: 12, bold: true, color: { argb: "FF000000" } };
  cell4.alignment = { horizontal: "left", vertical: "middle" };
  ws.getRow(4).height = 22;

  // Fila 5: Encabezado de tabla (6 columnas exactas, fondo #5B9BD5)
  const headers = ["N°", "SALDO", "AMORT", "INTERES", "CUOTA", "FECHA"];
  const headerRow = ws.getRow(5);
  headerRow.height = 22;
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF5B9BD5" },
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = THIN_BLACK_BORDER;
  });

  // Filas de cuotas
  const startDataRow = 6;
  data.cuotas.forEach((c, idx) => {
    const r = ws.getRow(startDataRow + idx);
    r.height = 20;

    const c1 = r.getCell(1);
    c1.value = c.nroCuota;
    c1.alignment = { horizontal: "center", vertical: "middle" };

    const c2 = r.getCell(2);
    c2.value = c.saldoInicial;
    c2.numFmt = "#,##0.00";
    c2.alignment = { horizontal: "right", vertical: "middle" };

    const c3 = r.getCell(3);
    c3.value = c.amortizacion;
    c3.numFmt = "#,##0.00";
    c3.alignment = { horizontal: "right", vertical: "middle" };

    const c4 = r.getCell(4);
    c4.value = c.interesCobrado;
    c4.numFmt = "#,##0.00";
    c4.alignment = { horizontal: "right", vertical: "middle" };

    const c5 = r.getCell(5);
    c5.value = c.cuotaCobrar;
    c5.numFmt = "#,##0.00";
    c5.alignment = { horizontal: "right", vertical: "middle" };

    const c6 = r.getCell(6);
    c6.value = formatDDMMYYYY(c.fechaVencimientoISO);
    c6.alignment = { horizontal: "center", vertical: "middle" };

    for (let col = 1; col <= 6; col++) {
      const cell = r.getCell(col);
      cell.font = { name: "Calibri", size: 11, color: { argb: "FF000000" } };
      cell.border = THIN_BLACK_BORDER;
    }
  });

  // Fila TOTAL
  const endDataRow = startDataRow + data.cuotas.length - 1;
  const totalRowNum = endDataRow + 1;
  const totalRow = ws.getRow(totalRowNum);
  totalRow.height = 22;

  totalRow.getCell(1).value = "TOTAL";
  totalRow.getCell(1).alignment = { horizontal: "center", vertical: "middle" };

  totalRow.getCell(2).value = 0;
  totalRow.getCell(2).numFmt = "#,##0.00";
  totalRow.getCell(2).alignment = { horizontal: "right", vertical: "middle" };

  totalRow.getCell(3).value = {
    formula: `SUM(C${startDataRow}:C${endDataRow})`,
    result: data.cuotas.reduce((s, c) => s + c.amortizacion, 0),
  };
  totalRow.getCell(3).numFmt = "#,##0.00";
  totalRow.getCell(3).alignment = { horizontal: "right", vertical: "middle" };

  totalRow.getCell(4).value = {
    formula: `SUM(D${startDataRow}:D${endDataRow})`,
    result: data.cuotas.reduce((s, c) => s + c.interesCobrado, 0),
  };
  totalRow.getCell(4).numFmt = "#,##0.00";
  totalRow.getCell(4).alignment = { horizontal: "right", vertical: "middle" };

  totalRow.getCell(5).value = {
    formula: `SUM(E${startDataRow}:E${endDataRow})`,
    result: data.cuotas.reduce((s, c) => s + c.cuotaCobrar, 0),
  };
  totalRow.getCell(5).numFmt = "#,##0.00";
  totalRow.getCell(5).alignment = { horizontal: "right", vertical: "middle" };

  totalRow.getCell(6).value = "";

  for (let col = 1; col <= 6; col++) {
    const cell = totalRow.getCell(col);
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FF000000" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFD9E1F2" },
    };
    cell.border = THIN_BLACK_BORDER;
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Genera la sábana general de Liquidación Final (Semana 53) con 2 hojas:
 * - "Por Número" (detalle individual con redondeo inferior a S/ 0.50 por cada número)
 * - "Por Titular" (resumen agrupado sumando los netos ya redondeados por número)
 */
export async function generarExcelLiquidacion(params: {
  cicloNombre: string;
  totalInteresesCobrados: number;
  totalNumerosActivos: number;
  utilidadPorNumero: number;
  porNumero: LiquidacionNumeroResultado[];
  porTitular: LiquidacionTitularResultado[];
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Sistema Administrativo de Junta Vecinal";
  wb.created = new Date();

  // Hoja 1: Por Número
  const wsNum = wb.addWorksheet("Liquidacion Por Numero");
  wsNum.columns = [
    { width: 10 },
    { width: 22 },
    { width: 24 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 14 },
  ];

  wsNum.mergeCells("A1:I1");
  wsNum.getCell("A1").value = `LIQUIDACIÓN FINAL — ${params.cicloNombre.toUpperCase()}`;
  wsNum.getCell("A1").font = { name: "Calibri", size: 13, bold: true };
  wsNum.getRow(1).height = 24;

  wsNum.mergeCells("A2:I2");
  wsNum.getCell("A2").value =
    `Números Activos: ${params.totalNumerosActivos}  |  ` +
    `Total Intereses Cobrados: S/ ${params.totalInteresesCobrados.toFixed(2)}  |  ` +
    `Utilidad por Número: S/ ${params.utilidadPorNumero.toFixed(2)}`;
  wsNum.getCell("A2").font = { name: "Calibri", size: 10, italic: true };

  const headersNum = [
    "CÓDIGO",
    "ETIQUETA",
    "TITULAR",
    "APORTES (S/)",
    "UTILIDAD (S/)",
    "DEUDA (S/)",
    "NETO EXACTO",
    "NETO ENTREGAR",
    "SOBRANTE",
  ];
  const hRow = wsNum.getRow(4);
  hRow.height = 22;
  headersNum.forEach((h, i) => {
    const c = hRow.getCell(i + 1);
    c.value = h;
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    c.border = THIN_BLACK_BORDER;
  });

  params.porNumero.forEach((item, idx) => {
    const r = wsNum.getRow(5 + idx);
    r.values = [
      item.codigo,
      item.etiqueta,
      item.titularNombre,
      item.aportesAcumulados,
      item.utilidadAsignada,
      item.deudaPendiente,
      item.netoExacto,
      item.netoEntregar,
      item.sobranteRedondeo,
    ];
    for (let col = 1; col <= 9; col++) {
      const cell = r.getCell(col);
      cell.font = { name: "Calibri", size: 10 };
      cell.border = THIN_BLACK_BORDER;
      if (col >= 4) {
        cell.numFmt = "#,##0.00";
        cell.alignment = { horizontal: "right" };
      }
    }
  });

  // Hoja 2: Por Titular
  const wsTit = wb.addWorksheet("Liquidacion Por Titular");
  wsTit.columns = [
    { width: 26 },
    { width: 10 },
    { width: 26 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 14 },
  ];

  wsTit.mergeCells("A1:I1");
  wsTit.getCell("A1").value = `RESUMEN POR TITULAR — ${params.cicloNombre.toUpperCase()}`;
  wsTit.getCell("A1").font = { name: "Calibri", size: 13, bold: true };
  wsTit.getRow(1).height = 24;

  const headersTit = [
    "TITULAR",
    "CANT.",
    "NÚMEROS",
    "APORTES (S/)",
    "UTILIDAD (S/)",
    "DEUDA (S/)",
    "NETO EXACTO",
    "NETO ENTREGAR",
    "SOBRANTE",
  ];
  const hTitRow = wsTit.getRow(3);
  hTitRow.height = 22;
  headersTit.forEach((h, i) => {
    const c = hTitRow.getCell(i + 1);
    c.value = h;
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    c.alignment = { horizontal: "center", vertical: "middle" };
    c.border = THIN_BLACK_BORDER;
  });

  params.porTitular.forEach((item, idx) => {
    const r = wsTit.getRow(4 + idx);
    r.values = [
      item.titularNombre,
      item.cantidadNumeros,
      item.codigos.join(", "),
      item.aportesAcumulados,
      item.utilidadAsignada,
      item.deudaPendiente,
      item.netoExacto,
      item.netoEntregar,
      item.sobranteRedondeo,
    ];
    for (let col = 1; col <= 9; col++) {
      const cell = r.getCell(col);
      cell.font = { name: "Calibri", size: 10 };
      cell.border = THIN_BLACK_BORDER;
      if (col >= 4) {
        cell.numFmt = "#,##0.00";
        cell.alignment = { horizontal: "right" };
      } else if (col === 2) {
        cell.alignment = { horizontal: "center" };
      }
    }
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
