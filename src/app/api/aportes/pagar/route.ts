import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { dateToISO } from "@/lib/finance/dates";
import { round2 } from "@/lib/finance/engine";
import { registrarMovimientoCajaTx } from "@/lib/finance/ledger";
import { decimalToNumber } from "@/lib/utils";

const pagarAportesSchema = z.object({
  aporteIds: z.array(z.number().int().positive()).min(1),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = pagarAportesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Debes indicar al menos un aporte válido." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const aportes = await tx.aporteSemanal.findMany({
        where: {
          id: { in: parsed.data.aporteIds },
          estado: "PENDIENTE",
        },
        include: {
          numero: {
            include: { titular: true },
          },
        },
        orderBy: { numero: { id: "asc" } },
      });

      if (aportes.length === 0) {
        throw new Error("Los aportes seleccionados ya fueron pagados anteriormente.");
      }

      const now = new Date();
      let totalCobrado = 0;

      for (const a of aportes) {
        const updated = await tx.aporteSemanal.updateMany({
          where: { id: a.id, estado: "PENDIENTE" },
          data: { estado: "PAGADO", pagadoEn: now },
        });
        if (updated.count === 0) continue;

        const monto = decimalToNumber(a.monto);
        totalCobrado = round2(totalCobrado + monto);

        await registrarMovimientoCajaTx(tx, {
          fechaISO: dateToISO(a.fechaDomingo),
          tipo: "APORTE",
          referenciaId: `AP-S${String(a.semanaNro).padStart(2, "0")}-${a.numero.codigo}`,
          descripcion: `Aporte Sem ${a.semanaNro} — ${a.numero.codigo} (${a.numero.titular.nombreCompleto})`,
          montoEntrada: monto,
          montoSalida: 0,
        });
      }

      return { pagados: aportes.length, totalCobrado };
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Error en POST /api/aportes/pagar:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al registrar el pago." },
      { status: 400 }
    );
  }
}
