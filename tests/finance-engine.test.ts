import { describe, expect, it } from "vitest";
import {
  calcularLiquidacionFinal,
  ceilHalf,
  floorHalf,
  generarCronogramaPrestamo,
  round2,
} from "../src/lib/finance/engine";
import {
  formatCabeceraPrestamo,
  formatDDMMYYYY,
  generarDomingosCiclo,
} from "../src/lib/finance/dates";
import { validarSolicitudPrestamo } from "../src/lib/finance/validators";

describe("Utilidades de redondeo", () => {
  it("redondea hacia arriba a múltiplos de S/ 0.50 correctamente (ceilHalf)", () => {
    expect(ceilHalf(0.0)).toBe(0.0);
    expect(ceilHalf(0.25)).toBe(0.5);
    expect(ceilHalf(0.5)).toBe(0.5);
    expect(ceilHalf(0.75)).toBe(1.0);
    expect(ceilHalf(2.25)).toBe(2.5);
    expect(ceilHalf(3.75)).toBe(4.0);
    expect(ceilHalf(104.0)).toBe(104.0);
    expect(ceilHalf(104.01)).toBe(104.5);
  });

  it("redondea hacia abajo a múltiplos de S/ 0.50 correctamente (floorHalf)", () => {
    expect(floorHalf(1189.6)).toBe(1189.5);
    expect(floorHalf(1189.5)).toBe(1189.5);
    expect(floorHalf(1189.49)).toBe(1189.0);
    expect(floorHalf(1060.99)).toBe(1060.5);
  });
});

describe("Calendario de 53 semanas sin desfase horario", () => {
  it("genera exactamente 53 domingos del 20/12/2026 al 19/12/2027", () => {
    const domingos = generarDomingosCiclo("2026-12-20", 53);
    expect(domingos).toHaveLength(53);
    expect(domingos[0]).toEqual({ semanaNro: 1, fechaDomingo: "2026-12-20" });
    expect(domingos[52]).toEqual({ semanaNro: 53, fechaDomingo: "2027-12-19" });
    expect(formatDDMMYYYY(domingos[0].fechaDomingo)).toBe("20/12/2026");
    expect(formatDDMMYYYY(domingos[52].fechaDomingo)).toBe("19/12/2027");
    expect(formatCabeceraPrestamo("2026-12-20")).toBe("PRESTAMO DICIEMBRE 20");
  });
});

describe("Motor de Préstamos — Caso Real PR-001", () => {
  it("calcula PR-001 (S/ 500.00 a 5 semanas desde 20/12/2026) con exactitud", () => {
    const res = generarCronogramaPrestamo({
      capital: 500,
      plazoSemanas: 5,
      fechaDesembolso: "2026-12-20",
      tasaSemanal: 0.0075,
    });

    expect(res.cuotas).toHaveLength(5);
    expect(res.cuotas[0]).toEqual({
      nroCuota: 1,
      fechaVencimiento: "2026-12-27",
      saldoInicial: 500,
      amortizacion: 100,
      interesExacto: 3.75,
      interesCobrado: 4,
      cuotaCobrar: 104,
      difRedondeo: 0.25,
    });
    expect(res.cuotas[1]).toEqual({
      nroCuota: 2,
      fechaVencimiento: "2027-01-03",
      saldoInicial: 400,
      amortizacion: 100,
      interesExacto: 3,
      interesCobrado: 3,
      cuotaCobrar: 103,
      difRedondeo: 0,
    });
    expect(res.cuotas[2]).toEqual({
      nroCuota: 3,
      fechaVencimiento: "2027-01-10",
      saldoInicial: 300,
      amortizacion: 100,
      interesExacto: 2.25,
      interesCobrado: 2.5,
      cuotaCobrar: 102.5,
      difRedondeo: 0.25,
    });
    expect(res.cuotas[3]).toEqual({
      nroCuota: 4,
      fechaVencimiento: "2027-01-17",
      saldoInicial: 200,
      amortizacion: 100,
      interesExacto: 1.5,
      interesCobrado: 1.5,
      cuotaCobrar: 101.5,
      difRedondeo: 0,
    });
    expect(res.cuotas[4]).toEqual({
      nroCuota: 5,
      fechaVencimiento: "2027-01-24",
      saldoInicial: 100,
      amortizacion: 100,
      interesExacto: 0.75,
      interesCobrado: 1,
      cuotaCobrar: 101,
      difRedondeo: 0.25,
    });

    expect(res.totales).toEqual({
      amortizacion: 500,
      interesExacto: 11.25,
      interesCobrado: 12,
      cuotaTotal: 512,
      difRedondeo: 0.75,
    });
  });

  it("ajusta céntimos en última cuota para capitales no divisibles y mantiene cuadre contable", () => {
    const res = generarCronogramaPrestamo({
      capital: 100,
      plazoSemanas: 3,
      fechaDesembolso: "2026-12-20",
    });

    expect(res.totales.amortizacion).toBe(100);
    for (const c of res.cuotas) {
      // Cada cuota a cobrar debe ser múltiplo exacto de 0.50
      expect(Math.round(c.cuotaCobrar * 100) % 50).toBe(0);
      // Cuadre exacto: amort + interesCobrado === cuotaCobrar
      expect(round2(c.amortizacion + c.interesCobrado)).toBe(c.cuotaCobrar);
      // Cuadre de redondeo: interesCobrado - interesExacto === difRedondeo
      expect(round2(c.interesCobrado - c.interesExacto)).toBe(c.difRedondeo);
    }
  });
});

describe("Validaciones obligatorias de préstamos", () => {
  it("bloquea si supera el tope de S/ 1,060.00 por número", () => {
    const res = validarSolicitudPrestamo({
      capitalSolicitado: 600,
      plazoSemanas: 4,
      fechaDesembolso: "2026-12-27",
      fechaCierreCiclo: "2027-12-19",
      capitalVigenteNumero: 500,
      topeNumero: 1060,
      efectivoDisponibleCaja: 1000,
    });
    expect(res.valido).toBe(false);
    expect(res.disponibleNumero).toBe(560);
    expect(res.errores[0]).toContain("excede su tope máximo");
  });

  it("bloquea si la última cuota supera el 19/12/2027 e indica máximo de semanas", () => {
    const res = validarSolicitudPrestamo({
      capitalSolicitado: 200,
      plazoSemanas: 5,
      fechaDesembolso: "2027-11-28", // quedan exactamente 3 domingos hasta 19/12/2027
      fechaCierreCiclo: "2027-12-19",
      capitalVigenteNumero: 0,
      topeNumero: 1060,
      efectivoDisponibleCaja: 1000,
    });
    expect(res.valido).toBe(false);
    expect(res.maxSemanasPermitidas).toBe(3);
    expect(res.errores[0]).toContain("Máximo permitido desde esta fecha: 3 semana(s)");
  });

  it("valida liquidez en caja y permite advertencia opcional", () => {
    const bloqueado = validarSolicitudPrestamo({
      capitalSolicitado: 500,
      plazoSemanas: 4,
      fechaDesembolso: "2026-12-27",
      fechaCierreCiclo: "2027-12-19",
      capitalVigenteNumero: 0,
      topeNumero: 1060,
      efectivoDisponibleCaja: 300,
      permitirSinLiquidez: false,
    });
    expect(bloqueado.valido).toBe(false);

    const advertido = validarSolicitudPrestamo({
      capitalSolicitado: 500,
      plazoSemanas: 4,
      fechaDesembolso: "2026-12-27",
      fechaCierreCiclo: "2027-12-19",
      capitalVigenteNumero: 0,
      topeNumero: 1060,
      efectivoDisponibleCaja: 300,
      permitirSinLiquidez: true,
    });
    expect(advertido.valido).toBe(true);
    expect(advertido.advertencias).toHaveLength(1);
  });
});

describe("Liquidación Final Dinámica (26 números, redondeo por número)", () => {
  it("divide utilidades entre total dinámico de números y redondea hacia abajo por cada número", () => {
    const numeros = Array.from({ length: 26 }, (_, i) => ({
      numeroId: i + 1,
      codigo: `N-${String(i + 1).padStart(2, "0")}`,
      etiqueta: i < 5 ? `INGRID ${i + 1}` : `SOCIO ${i + 1}`,
      titularId: i < 5 ? 1 : i + 1,
      titularNombre: i < 5 ? "INGRID" : `SOCIO ${i + 1}`,
      aportesAcumulados: 1060,
      deudaPendiente: 0,
    }));

    // 2600 / 26 = 100.00? Probemos con 2606.24 -> 100.24 por número
    const liq = calcularLiquidacionFinal({
      numeros,
      totalInteresesCobrados: 2606.24,
    });

    expect(liq.totalNumerosActivos).toBe(26);
    expect(liq.utilidadPorNumero).toBe(100.24);
    // Cada número: 1060 + 100.24 = 1160.24 -> floorHalf = 1160.00 (sobrante 0.24 por número)
    expect(liq.porNumero[0].netoExacto).toBe(1160.24);
    expect(liq.porNumero[0].netoEntregar).toBe(1160.0);
    expect(liq.porNumero[0].sobranteRedondeo).toBe(0.24);

    // INGRID tiene 5 números: 5 * 1160.00 = 5800.00 (redondeado por cada número)
    const ingrid = liq.porTitular.find((t) => t.titularNombre === "INGRID");
    expect(ingrid?.cantidadNumeros).toBe(5);
    expect(ingrid?.netoExacto).toBe(5801.2);
    expect(ingrid?.netoEntregar).toBe(5800.0);
    expect(ingrid?.sobranteRedondeo).toBe(1.2);
  });
});
