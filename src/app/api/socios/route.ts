import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { dateToISO, generarDomingosCiclo, isoToUTCDate } from "@/lib/finance/dates";
import { round2 } from "@/lib/finance/engine";
import { getCicloActivo } from "@/lib/finance/ledger";
import { decimalToNumber } from "@/lib/utils";

const crearSocioSchema = z.object({
  nombreCompleto: z.string().trim().min(2, "Ingresa el nombre completo del socio."),
  telefonoWhatsapp: z.string().trim().optional().nullable(),
  cantidadNumeros: z.number().int().min(1).max(10).default(1),
});

export async function GET() {
  try {
    const ciclo = await getCicloActivo();

    const titulares = await prisma.titular.findMany({
      include: {
        numeros: {
          where: { cicloId: ciclo.id },
          orderBy: { id: "asc" },
          include: {
            aportes: {
              where: { estado: "PAGADO" },
              select: { monto: true },
            },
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
    });

    const data = titulares.map((t) => {
      const numeros = t.numeros.map((n) => {
        const aportesPagadosCount = n.aportes.length;
        const aportesPagadosMonto = n.aportes.reduce(
          (s, a) => round2(s + decimalToNumber(a.monto)),
          0
        );
        const capitalVigente = n.prestamos.reduce(
          (ps, p) =>
            round2(
              ps +
                p.cuotas.reduce(
                  (cs, c) => round2(cs + decimalToNumber(c.amortizacion)),
                  0
                )
            ),
          0
        );
        const tope = decimalToNumber(n.topePrestamo);
        return {
          id: n.id,
          codigo: n.codigo,
          etiqueta: n.etiqueta,
          activo: n.activo,
          topePrestamo: tope,
          capitalVigente,
          disponiblePrestamo: round2(tope - capitalVigente),
          aportesPagadosCount,
          aportesPagadosMonto,
        };
      });

      return {
        id: t.id,
        nombreCompleto: t.nombreCompleto,
        telefonoWhatsapp: t.telefonoWhatsapp,
        activo: t.activo,
        cantidadNumeros: numeros.filter((n) => n.activo).length,
        aporteSemanalTotal: round2(
          numeros.filter((n) => n.activo).length * decimalToNumber(ciclo.aporteSemanal)
        ),
        numeros,
      };
    });

    const totalNumerosActivos = data.reduce((s, t) => s + t.cantidadNumeros, 0);

    return NextResponse.json({
      cicloNombre: ciclo.nombre,
      totalNumerosActivos,
      titulares: data,
    });
  } catch (error) {
    console.error("Error en GET /api/socios:", error);
    return NextResponse.json(
      { error: "Error al obtener el padrón de socios y números." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = crearSocioSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const ciclo = await getCicloActivo(tx);
      const fechaInicioISO = dateToISO(ciclo.fechaInicio);
      const domingos = generarDomingosCiclo(fechaInicioISO, ciclo.totalSemanas);

      const nombreUpper = parsed.data.nombreCompleto.toUpperCase();
      const titular = await tx.titular.create({
        data: {
          nombreCompleto: nombreUpper,
          telefonoWhatsapp: parsed.data.telefonoWhatsapp || null,
          activo: true,
        },
      });

      const existingCount = await tx.numero.count({
        where: { cicloId: ciclo.id },
      });

      const nuevosNumeros = [];
      for (let i = 1; i <= parsed.data.cantidadNumeros; i++) {
        const nextIdx = existingCount + i;
        const codigo = `N-${String(nextIdx).padStart(2, "0")}`;
        const etiqueta =
          parsed.data.cantidadNumeros > 1 ? `${nombreUpper} ${i}` : nombreUpper;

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

        await tx.aporteSemanal.createMany({
          data: domingos.map((d) => ({
            numeroId: numero.id,
            semanaNro: d.semanaNro,
            fechaDomingo: isoToUTCDate(d.fechaDomingo),
            monto: ciclo.aporteSemanal,
            estado: "PENDIENTE",
          })),
        });

        nuevosNumeros.push(numero);
      }

      return { titular, nuevosNumeros };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("Error en POST /api/socios:", error);
    return NextResponse.json(
      { error: "No se pudo registrar el nuevo socio." },
      { status: 500 }
    );
  }
}
