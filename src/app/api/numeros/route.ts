import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { dateToISO, generarDomingosCiclo, isoToUTCDate } from "@/lib/finance/dates";
import { getCicloActivo } from "@/lib/finance/ledger";

const agregarNumeroSchema = z.object({
  titularId: z.number().int().positive("Selecciona un titular válido."),
});

/**
 * Incorpora un nuevo Número (ej. N-27, N-28...) a un titular existente
 * y genera automáticamente sus 53 semanas de aportes en una transacción ACID.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = agregarNumeroSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const nuevoNumero = await prisma.$transaction(async (tx) => {
      const ciclo = await getCicloActivo(tx);
      const titular = await tx.titular.findUnique({
        where: { id: parsed.data.titularId },
        include: { numeros: { where: { cicloId: ciclo.id } } },
      });
      if (!titular) {
        throw new Error("El titular especificado no existe.");
      }

      const totalActual = await tx.numero.count({ where: { cicloId: ciclo.id } });
      const nextIdx = totalActual + 1;
      const codigo = `N-${String(nextIdx).padStart(2, "0")}`;
      const numDelTitular = titular.numeros.length + 1;
      const etiqueta = `${titular.nombreCompleto} ${numDelTitular}`;

      // Si antes tenía 1 solo número sin sufijo, lo renombramos a "<NOMBRE> 1"
      if (titular.numeros.length === 1) {
        await tx.numero.update({
          where: { id: titular.numeros[0].id },
          data: { etiqueta: `${titular.nombreCompleto} 1` },
        });
      }

      const numero = await tx.numero.create({
        data: {
          cicloId: ciclo.id,
          titularId: titular.id,
          codigo,
          etiqueta,
          topePrestamo: ciclo.topePorNumero,
          activo: true,
        },
      });

      const domingos = generarDomingosCiclo(
        dateToISO(ciclo.fechaInicio),
        ciclo.totalSemanas
      );

      await tx.aporteSemanal.createMany({
        data: domingos.map((d) => ({
          numeroId: numero.id,
          semanaNro: d.semanaNro,
          fechaDomingo: isoToUTCDate(d.fechaDomingo),
          monto: ciclo.aporteSemanal,
          estado: "PENDIENTE",
        })),
      });

      return numero;
    });

    return NextResponse.json({ numero: nuevoNumero }, { status: 201 });
  } catch (error) {
    console.error("Error en POST /api/numeros:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo agregar el número." },
      { status: 500 }
    );
  }
}
