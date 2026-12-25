import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  dateToISO,
  generarDomingosCiclo,
  isoToUTCDate,
} from "@/lib/finance/dates";
import { round2 } from "@/lib/finance/engine";
import { getCicloActivo } from "@/lib/finance/ledger";
import { decimalToNumber } from "@/lib/utils";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ciclo = await getCicloActivo();
    const fechaInicioISO = dateToISO(ciclo.fechaInicio);
    const domingos = generarDomingosCiclo(fechaInicioISO, ciclo.totalSemanas);

    const semanaParam = Number(searchParams.get("semana") || "1");
    const semanaNro =
      Number.isInteger(semanaParam) &&
      semanaParam >= 1 &&
      semanaParam <= ciclo.totalSemanas
        ? semanaParam
        : 1;

    const domingoSeleccionado = domingos[semanaNro - 1];
    const fechaDomingoDate = isoToUTCDate(domingoSeleccionado.fechaDomingo);

    const [aportes, cuotasDelDia] = await Promise.all([
      prisma.aporteSemanal.findMany({
        where: {
          semanaNro,
          numero: { cicloId: ciclo.id, activo: true },
        },
        include: {
          numero: {
            include: {
              titular: true,
            },
          },
        },
        orderBy: { numero: { id: "asc" } },
      }),
      prisma.cuotaPrestamo.findMany({
        where: {
          OR: [
            // Cuotas que vencen exactamente este domingo (pagadas o pendientes)
            { fechaVencimiento: fechaDomingoDate },
            // Cuotas vencidas de domingos anteriores aún pendientes
            {
              fechaVencimiento: { lt: fechaDomingoDate },
              estado: "PENDIENTE",
            },
          ],
          prestamo: {
            numero: { cicloId: ciclo.id },
          },
        },
        include: {
          prestamo: {
            include: {
              numero: {
                include: {
                  titular: true,
                },
              },
            },
          },
        },
        orderBy: [{ estado: "asc" }, { fechaVencimiento: "asc" }, { id: "asc" }],
      }),
    ]);

    const aportesFormateados = aportes.map((a) => ({
      id: a.id,
      numeroId: a.numeroId,
      codigo: a.numero.codigo,
      etiqueta: a.numero.etiqueta,
      titularId: a.numero.titularId,
      titularNombre: a.numero.titular.nombreCompleto,
      semanaNro: a.semanaNro,
      fechaDomingo: dateToISO(a.fechaDomingo),
      monto: decimalToNumber(a.monto),
      estado: a.estado,
      pagadoEn: a.pagadoEn ? a.pagadoEn.toISOString() : null,
    }));

    const cuotasFormateadas = cuotasDelDia.map((c) => ({
      id: c.id,
      prestamoId: c.prestamoId,
      prestamoCodigo: c.prestamo.codigo,
      plazoSemanas: c.prestamo.plazoSemanas,
      numeroCodigo: c.prestamo.numero.codigo,
      etiqueta: c.prestamo.numero.etiqueta,
      titularNombre: c.prestamo.numero.titular.nombreCompleto,
      nroCuota: c.nroCuota,
      fechaVencimiento: dateToISO(c.fechaVencimiento),
      amortizacion: decimalToNumber(c.amortizacion),
      interesCobrado: decimalToNumber(c.interesCobrado),
      cuotaCobrar: decimalToNumber(c.cuotaCobrar),
      estado: c.estado,
      vencida:
        c.estado === "PENDIENTE" &&
        dateToISO(c.fechaVencimiento) < domingoSeleccionado.fechaDomingo,
      pagadoEn: c.pagadoEn ? c.pagadoEn.toISOString() : null,
    }));

    const totalAportesPagados = aportesFormateados
      .filter((a) => a.estado === "PAGADO")
      .reduce((s, a) => round2(s + a.monto), 0);
    const totalAportesPendientes = aportesFormateados
      .filter((a) => a.estado === "PENDIENTE")
      .reduce((s, a) => round2(s + a.monto), 0);
    const totalCuotasPagadas = cuotasFormateadas
      .filter((c) => c.estado === "PAGADA")
      .reduce((s, c) => round2(s + c.cuotaCobrar), 0);

    return NextResponse.json({
      semanaNro,
      fechaDomingo: domingoSeleccionado.fechaDomingo,
      domingos,
      aportes: aportesFormateados,
      cuotas: cuotasFormateadas,
      resumen: {
        aportesPagadosCount: aportesFormateados.filter((a) => a.estado === "PAGADO").length,
        aportesTotalCount: aportesFormateados.length,
        totalAportesPagados,
        totalAportesPendientes,
        totalCuotasPagadas,
        totalRecaudadoDomingo: round2(totalAportesPagados + totalCuotasPagadas),
      },
    });
  } catch (error) {
    console.error("Error en GET /api/domingo:", error);
    return NextResponse.json(
      { error: "Error al cargar el Modo Domingo." },
      { status: 500 }
    );
  }
}
