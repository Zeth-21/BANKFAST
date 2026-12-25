import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { dateToISO, diffDaysISO, todayLimaISO } from "@/lib/finance/dates";
import { round2 } from "@/lib/finance/engine";
import { getCicloActivo, getSaldoCajaTx } from "@/lib/finance/ledger";
import { decimalToNumber } from "@/lib/utils";

export async function GET() {
  try {
    const ciclo = await getCicloActivo();
    const fechaInicioISO = dateToISO(ciclo.fechaInicio);
    const fechaCierreISO = dateToISO(ciclo.fechaCierre);

    const [
      efectivoCaja,
      numerosActivos,
      cuotasPendientesAgg,
      cuotasPagadasAgg,
      movimientos,
      titulares,
    ] = await Promise.all([
      getSaldoCajaTx(),
      prisma.numero.count({ where: { cicloId: ciclo.id, activo: true } }),
      prisma.cuotaPrestamo.aggregate({
        where: { estado: "PENDIENTE", prestamo: { estado: "VIGENTE" } },
        _sum: { amortizacion: true },
      }),
      prisma.cuotaPrestamo.aggregate({
        where: { estado: "PAGADA" },
        _sum: { interesCobrado: true, difRedondeo: true },
      }),
      prisma.movimientoCaja.findMany({
        orderBy: { fecha: "asc" },
      }),
      prisma.titular.findMany({
        where: { activo: true },
        include: {
          numeros: {
            where: { cicloId: ciclo.id, activo: true },
            include: {
              prestamos: {
                where: { estado: "VIGENTE" },
                include: {
                  cuotas: {
                    where: { estado: "PENDIENTE" },
                    select: { amortizacion: true },
                  },
                },
              },
            },
          },
        },
        orderBy: { id: "asc" },
      }),
    ]);

    const capitalVigente = cuotasPendientesAgg._sum.amortizacion
      ? decimalToNumber(cuotasPendientesAgg._sum.amortizacion)
      : 0;
    const interesesCobrados = cuotasPagadasAgg._sum.interesCobrado
      ? decimalToNumber(cuotasPagadasAgg._sum.interesCobrado)
      : 0;
    const excedenteRedondeo = cuotasPagadasAgg._sum.difRedondeo
      ? decimalToNumber(cuotasPagadasAgg._sum.difRedondeo)
      : 0;

    const utilidadPorNumero =
      numerosActivos > 0 ? round2(interesesCobrados / numerosActivos) : 0;

    // Calcular semana actual del ciclo en base a la fecha en America/Lima
    const hoyISO = todayLimaISO();
    const diasDesdeInicio = diffDaysISO(fechaInicioISO, hoyISO);
    const semanaActual = Math.min(
      ciclo.totalSemanas,
      Math.max(1, Math.floor(diasDesdeInicio / 7) + 1)
    );

    // Flujo de caja agrupado por fecha
    const flujoMap = new Map<string, { fecha: string; entradas: number; salidas: number }>();
    for (const m of movimientos) {
      const f = dateToISO(m.fecha);
      const curr = flujoMap.get(f) ?? { fecha: f, entradas: 0, salidas: 0 };
      curr.entradas = round2(curr.entradas + decimalToNumber(m.montoEntrada));
      curr.salidas = round2(curr.salidas + decimalToNumber(m.montoSalida));
      flujoMap.set(f, curr);
    }

    // Uso de tope de crédito por titular
    const usoCreditoPorTitular = titulares
      .filter((t) => t.numeros.length > 0)
      .map((t) => {
        const topeTotal = t.numeros.reduce(
          (sum, n) => round2(sum + decimalToNumber(n.topePrestamo)),
          0
        );
        const usado = t.numeros.reduce((sum, n) => {
          const deudaNum = n.prestamos.reduce(
            (pSum, p) =>
              round2(
                pSum +
                  p.cuotas.reduce(
                    (cSum, c) => round2(cSum + decimalToNumber(c.amortizacion)),
                    0
                  )
              ),
            0
          );
          return round2(sum + deudaNum);
        }, 0);

        return {
          titular: t.nombreCompleto,
          numeros: t.numeros.length,
          topeTotal,
          usado,
          disponible: round2(topeTotal - usado),
        };
      });

    return NextResponse.json({
      ciclo: {
        id: ciclo.id,
        nombre: ciclo.nombre,
        fechaInicio: fechaInicioISO,
        fechaCierre: fechaCierreISO,
        totalSemanas: ciclo.totalSemanas,
        aporteSemanal: decimalToNumber(ciclo.aporteSemanal),
        tasaSemanal: decimalToNumber(ciclo.tasaSemanal),
        topePorNumero: decimalToNumber(ciclo.topePorNumero),
      },
      kpis: {
        efectivoCaja,
        capitalVigente,
        interesesCobrados,
        excedenteRedondeo,
        utilidadPorNumero,
        totalNumerosActivos: numerosActivos,
        semanaActual,
        totalSemanas: ciclo.totalSemanas,
      },
      flujoSemanal: Array.from(flujoMap.values()),
      usoCreditoPorTitular,
    });
  } catch (error) {
    console.error("Error en GET /api/dashboard:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error cargando el dashboard." },
      { status: 500 }
    );
  }
}
