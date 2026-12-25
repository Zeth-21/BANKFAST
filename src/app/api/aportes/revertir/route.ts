import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { dateToISO } from "@/lib/finance/dates";
import { registrarMovimientoCajaTx } from "@/lib/finance/ledger";
import { decimalToNumber } from "@/lib/utils";

const revertirSchema = z.object({
  aporteId: z.number().int().positive(),
});

/**
 * Revierte un aporte marcado por error sin borrar el historial del Libro Mayor:
 * registra un contra-asiento inmutable de tipo AJUSTE en movimientos_caja.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = revertirSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Aporte inválido." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const aporte = await tx.aporteSemanal.findUnique({
        where: { id: parsed.data.aporteId },
        include: { numero: { include: { titular: true } } },
      });

      if (!aporte || aporte.estado !== "PAGADO") {
        throw new Error("El aporte no está en estado PAGADO.");
      }

      await tx.aporteSemanal.update({
        where: { id: aporte.id },
        data: { estado: "PENDIENTE", pagadoEn: null },
      });

      const monto = decimalToNumber(aporte.monto);
      await registrarMovimientoCajaTx(tx, {
        fechaISO: dateToISO(aporte.fechaDomingo),
        tipo: "AJUSTE",
        referenciaId: `REV-S${String(aporte.semanaNro).padStart(2, "0")}-${aporte.numero.codigo}`,
        descripcion: `Reversión aporte Sem ${aporte.semanaNro} — ${aporte.numero.codigo} (${aporte.numero.titular.nombreCompleto})`,
        montoEntrada: 0,
        montoSalida: monto,
      });

      return { ok: true };
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Error en POST /api/aportes/revertir:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al revertir aporte." },
      { status: 400 }
    );
  }
}
