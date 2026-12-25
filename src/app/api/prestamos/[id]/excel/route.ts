import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { dateToISO } from "@/lib/finance/dates";
import { generarExcelPrestamo } from "@/lib/export/prestamo-excel";
import { decimalToNumber } from "@/lib/utils";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const prestamoId = Number(id);
    if (!Number.isInteger(prestamoId) || prestamoId <= 0) {
      return NextResponse.json({ error: "ID de préstamo inválido." }, { status: 400 });
    }

    const prestamo = await prisma.prestamo.findUnique({
      where: { id: prestamoId },
      include: {
        numero: { include: { titular: true } },
        cuotas: { orderBy: { nroCuota: "asc" } },
      },
    });

    if (!prestamo) {
      return NextResponse.json({ error: "Préstamo no encontrado." }, { status: 404 });
    }

    const buffer = await generarExcelPrestamo({
      codigo: prestamo.codigo,
      titularNombre: prestamo.numero.titular.nombreCompleto,
      numeroCodigo: prestamo.numero.codigo,
      fechaDesembolsoISO: dateToISO(prestamo.fechaDesembolso),
      capital: decimalToNumber(prestamo.capital),
      tasaSemanal: decimalToNumber(prestamo.tasaAplicada),
      cuotas: prestamo.cuotas.map((c) => ({
        nroCuota: c.nroCuota,
        saldoInicial: decimalToNumber(c.saldoInicial),
        amortizacion: decimalToNumber(c.amortizacion),
        interesCobrado: decimalToNumber(c.interesCobrado),
        cuotaCobrar: decimalToNumber(c.cuotaCobrar),
        fechaVencimientoISO: dateToISO(c.fechaVencimiento),
      })),
    });

    const filename = `${prestamo.codigo}_${prestamo.numero.titular.nombreCompleto.replace(/\s+/g, "_")}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("Error en GET /api/prestamos/[id]/excel:", error);
    return NextResponse.json(
      { error: "Error generando archivo Excel." },
      { status: 500 }
    );
  }
}
