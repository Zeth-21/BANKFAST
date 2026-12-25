import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

const editarSocioSchema = z.object({
  nombreCompleto: z.string().trim().min(2, "Ingresa un nombre válido."),
  telefonoWhatsapp: z.string().trim().optional().nullable(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const titularId = Number(id);
    if (!Number.isInteger(titularId) || titularId <= 0) {
      return NextResponse.json({ error: "ID de titular inválido." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = editarSocioSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const nombreUpper = parsed.data.nombreCompleto.toUpperCase();

    const updated = await prisma.$transaction(async (tx) => {
      const titular = await tx.titular.update({
        where: { id: titularId },
        data: {
          nombreCompleto: nombreUpper,
          telefonoWhatsapp: parsed.data.telefonoWhatsapp || null,
        },
        include: { numeros: { orderBy: { id: "asc" } } },
      });

      // Actualizar etiquetas de sus números para mantener coherencia visual
      for (let i = 0; i < titular.numeros.length; i++) {
        const n = titular.numeros[i];
        const nuevaEtiqueta =
          titular.numeros.length > 1 ? `${nombreUpper} ${i + 1}` : nombreUpper;
        await tx.numero.update({
          where: { id: n.id },
          data: { etiqueta: nuevaEtiqueta },
        });
      }

      return titular;
    });

    return NextResponse.json({ titular: updated });
  } catch (error) {
    console.error("Error en PATCH /api/socios/[id]:", error);
    return NextResponse.json(
      { error: "No se pudo actualizar el titular." },
      { status: 500 }
    );
  }
}
