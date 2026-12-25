import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { generarExcelLiquidacion } from "@/lib/export/prestamo-excel";
import { calcularLiquidacionFinal, round2 } from "@/lib/finance/engine";
import { getCicloActivo } from "@/lib/finance/ledger";
import { decimalToNumber } from "@/lib/utils";

export async function GET() {
  try {
    const ciclo = await getCicloActivo();

    const [numeros, cuotasPagadasAgg] = await Promise.all([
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
    ]);

    const totalInteresesCobrados = cuotasPagadasAgg._sum.interesCobrado
      ? decimalToNumber(cuotasPagadasAgg._sum.interesCobrado)
      : 0;

    const inputs = numeros.map((n) => ({
      numeroId: n.id,
      codigo: n.codigo,
      etiqueta: n.etiqueta,
      titularId: n.titularId,
      titularNombre: n.titular.nombreCompleto,
      aportesAcumulados: n.aportes.reduce(
        (s, a) => round2(s + decimalToNumber(a.monto)),
        0
      ),
      deudaPendiente: n.prestamos.reduce(
        (ps, p) =>
          round2(
            ps +
              p.cuotas.reduce(
                (cs, c) => round2(cs + decimalToNumber(c.cuotaCobrar)),
                0
              )
          ),
        0
      ),
    }));

    const resultado = calcularLiquidacionFinal({
      numeros: inputs,
      totalInteresesCobrados,
    });

    const buffer = await generarExcelLiquidacion({
      cicloNombre: ciclo.nombre,
      totalInteresesCobrados,
      totalNumerosActivos: resultado.totalNumerosActivos,
      utilidadPorNumero: resultado.utilidadPorNumero,
      porNumero: resultado.porNumero,
      porTitular: resultado.porTitular,
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Liquidacion_Final_Junta_53_Semanas.xlsx"`,
      },
    });
  } catch (error) {
    console.error("Error en GET /api/liquidacion/excel:", error);
    return NextResponse.json(
      { error: "Error exportando la sábana de liquidación." },
      { status: 500 }
    );
  }
}
