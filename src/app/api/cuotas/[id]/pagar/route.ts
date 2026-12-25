import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { dateToISO } from "@/lib/finance/dates";
import { registrarMovimientoCajaTx } from "@/lib/finance/ledger";
import { decimalToNumber } from "@/lib/utils";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const cuotaId = Number(id);
    if (!Number.isInteger(cuotaId) || cuotaId <= 0) {
      return NextResponse.json({ error: "ID de cuota inválido." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const cuota = await tx.cuotaPrestamo.findUnique({
        where: { id: cuotaId },
        include: {
          prestamo: {
            include: {
              numero: { include: { titular: true } },
            },
          },
        },
      });

      if (!cuota) {
        throw new Error("Cuota no encontrada.");
      }

      // Actualización atómica para protección contra doble clic / concurrencia
      const updated = await tx.cuotaPrestamo.updateMany({
        where: { id: cuotaId, estado: "PENDIENTE" },
        data: { estado: "PAGADA", pagadoEn: new Date() },
      });

      if (updated.count === 0) {
        throw new Error("Esta cuota ya fue pagada previamente.");
      }

      const cuotaCobrar = decimalToNumber(cuota.cuotaCobrar);
      const amortizacion = decimalToNumber(cuota.amortizacion);
      const interesCobrado = decimalToNumber(cuota.interesCobrado);

      await registrarMovimientoCajaTx(tx, {
        fechaISO: dateToISO(cuota.fechaVencimiento),
        tipo: "PAGO_CUOTA",
        referenciaId: `${cuota.prestamo.codigo}-C${cuota.nroCuota}`,
        descripcion: `Cuota ${cuota.nroCuota}/${cuota.prestamo.plazoSemanas} ${cuota.prestamo.codigo} — ${cuota.prestamo.numero.codigo} (${cuota.prestamo.numero.titular.nombreCompleto}) [Cap ${amortizacion.toFixed(2)} + Int ${interesCobrado.toFixed(2)}]`,
        montoEntrada: cuotaCobrar,
        montoSalida: 0,
      });

      // Verificar si todas las cuotas del préstamo están pagadas para marcarlo CANCELADO
      const pendientesRestantes = await tx.cuotaPrestamo.count({
        where: { prestamoId: cuota.prestamoId, estado: "PENDIENTE" },
      });

      let prestamoCancelado = false;
      if (pendientesRestantes === 0) {
        await tx.prestamo.update({
          where: { id: cuota.prestamoId },
          data: { estado: "CANCELADO" },
        });
        prestamoCancelado = true;
      }

      return { ok: true, cuotaCobrar, prestamoCancelado };
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Error en POST /api/cuotas/[id]/pagar:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al cobrar cuota." },
      { status: 400 }
    );
  }
}
