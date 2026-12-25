import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { calcularLiquidacionFinal, round2 } from "@/lib/finance/engine";
import { getCicloActivo, getSaldoCajaTx } from "@/lib/finance/ledger";
import { decimalToNumber } from "@/lib/utils";

async function buildLiquidacionData() {
  const ciclo = await getCicloActivo();

  const [numeros, cuotasPagadasAgg, efectivoCaja] = await Promise.all([
    prisma.numero.findMany({
      where: { cicloId: ciclo.id, activo: true },
      include: {
        titular: true,
        aportes: {
          where: { estado: "PAGADO" },
          select: { monto: true },
        },
        prestamos: {
          where: { estado: "VIGENTE" },
          include: {
            cuotas: {
              where: { estado: "PENDIENTE" },
              select: { cuotaCobrar: true },
            },
          },
        },
      },
      orderBy: { id: "asc" },
    }),
    prisma.cuotaPrestamo.aggregate({
      where: {
        estado: "PAGADA",
        prestamo: { numero: { cicloId: ciclo.id } },
      },
      _sum: { interesCobrado: true },
    }),
    getSaldoCajaTx(),
  ]);

  const totalInteresesCobrados = cuotasPagadasAgg._sum.interesCobrado
    ? decimalToNumber(cuotasPagadasAgg._sum.interesCobrado)
    : 0;

  const inputs = numeros.map((n) => {
    const aportesAcumulados = n.aportes.reduce(
      (s, a) => round2(s + decimalToNumber(a.monto)),
      0
    );
    const deudaPendiente = n.prestamos.reduce(
      (ps, p) =>
        round2(
          ps +
            p.cuotas.reduce(
              (cs, c) => round2(cs + decimalToNumber(c.cuotaCobrar)),
              0
            )
        ),
      0
    );

    return {
      numeroId: n.id,
      codigo: n.codigo,
      etiqueta: n.etiqueta,
      titularId: n.titularId,
      titularNombre: n.titular.nombreCompleto,
      aportesAcumulados,
      deudaPendiente,
    };
  });

  const resultado = calcularLiquidacionFinal({
    numeros: inputs,
    totalInteresesCobrados,
  });

  return {
    cicloNombre: ciclo.nombre,
    efectivoCaja,
    totalInteresesCobrados,
    ...resultado,
  };
}

export async function GET() {
  try {
    const data = await buildLiquidacionData();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Error en GET /api/liquidacion:", error);
    return NextResponse.json(
      { error: "Error al calcular la liquidación final." },
      { status: 500 }
    );
  }
}
