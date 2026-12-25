import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { dateToISO, generarDomingosCiclo, isoToUTCDate } from "@/lib/finance/dates";
import { generarCronogramaPrestamo, round2 } from "@/lib/finance/engine";
import {
  getCapitalVigenteNumeroTx,
  getCicloActivo,
  getSaldoCajaTx,
  registrarMovimientoCajaTx,
} from "@/lib/finance/ledger";
import {
  crearPrestamoSchema,
  validarSolicitudPrestamo,
} from "@/lib/finance/validators";
import { decimalToNumber } from "@/lib/utils";

export async function GET() {
  try {
    const ciclo = await getCicloActivo();
    const fechaInicioISO = dateToISO(ciclo.fechaInicio);
    const fechaCierreISO = dateToISO(ciclo.fechaCierre);

    const [efectivoCaja, numeros, prestamos] = await Promise.all([
      getSaldoCajaTx(),
      prisma.numero.findMany({
        where: { cicloId: ciclo.id, activo: true },
        include: {
          titular: true,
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
        orderBy: { id: "asc" },
      }),
      prisma.prestamo.findMany({
        where: { numero: { cicloId: ciclo.id } },
        include: {
          numero: { include: { titular: true } },
          cuotas: { orderBy: { nroCuota: "asc" } },
        },
        orderBy: { id: "desc" },
      }),
    ]);

    const numerosDisponibles = numeros.map((n) => {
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
        titularNombre: n.titular.nombreCompleto,
        topePrestamo: tope,
        capitalVigente,
        disponible: round2(tope - capitalVigente),
      };
    });

    const prestamosFormateados = prestamos.map((p) => ({
      id: p.id,
      codigo: p.codigo,
      numeroId: p.numeroId,
      numeroCodigo: p.numero.codigo,
      etiqueta: p.numero.etiqueta,
      titularNombre: p.numero.titular.nombreCompleto,
      fechaDesembolso: dateToISO(p.fechaDesembolso),
      capital: decimalToNumber(p.capital),
      plazoSemanas: p.plazoSemanas,
      tasaAplicada: decimalToNumber(p.tasaAplicada),
      interesExactoTotal: decimalToNumber(p.interesExactoTotal),
      interesCobradoTotal: decimalToNumber(p.interesCobradoTotal),
      totalADevolver: decimalToNumber(p.totalADevolver),
      difRedondeoTotal: round2(
        decimalToNumber(p.interesCobradoTotal) - decimalToNumber(p.interesExactoTotal)
      ),
      estado: p.estado,
      cuotasPagadas: p.cuotas.filter((c) => c.estado === "PAGADA").length,
      cuotas: p.cuotas.map((c) => ({
        id: c.id,
        nroCuota: c.nroCuota,
        fechaVencimiento: dateToISO(c.fechaVencimiento),
        saldoInicial: decimalToNumber(c.saldoInicial),
        amortizacion: decimalToNumber(c.amortizacion),
        interesExacto: decimalToNumber(c.interesExacto),
        interesCobrado: decimalToNumber(c.interesCobrado),
        cuotaCobrar: decimalToNumber(c.cuotaCobrar),
        difRedondeo: decimalToNumber(c.difRedondeo),
        estado: c.estado,
      })),
    }));

    return NextResponse.json({
      ciclo: {
        fechaInicio: fechaInicioISO,
        fechaCierre: fechaCierreISO,
        tasaSemanal: decimalToNumber(ciclo.tasaSemanal),
        domingos: generarDomingosCiclo(fechaInicioISO, ciclo.totalSemanas),
      },
      efectivoCaja,
      numeros: numerosDisponibles,
      prestamos: prestamosFormateados,
    });
  } catch (error) {
    console.error("Error en GET /api/prestamos:", error);
    return NextResponse.json(
      { error: "Error al cargar los préstamos." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = crearPrestamoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Datos de préstamo inválidos." },
        { status: 400 }
      );
    }

    const { numeroId, capital, plazoSemanas, fechaDesembolso, ignorarAlertaLiquidez } =
      parsed.data;

    const created = await prisma.$transaction(async (tx) => {
      const ciclo = await getCicloActivo(tx);
      const numero = await tx.numero.findUnique({
        where: { id: numeroId },
        include: { titular: true },
      });

      if (!numero || !numero.activo) {
        throw new Error("El número seleccionado no existe o no está activo.");
      }

      const [capitalVigenteNumero, efectivoCaja] = await Promise.all([
        getCapitalVigenteNumeroTx(tx, numero.id),
        getSaldoCajaTx(tx),
      ]);

      const validacion = validarSolicitudPrestamo({
        capitalSolicitado: capital,
        plazoSemanas,
        fechaDesembolso,
        fechaCierreCiclo: dateToISO(ciclo.fechaCierre),
        capitalVigenteNumero,
        topeNumero: decimalToNumber(numero.topePrestamo),
        efectivoDisponibleCaja: efectivoCaja,
        permitirSinLiquidez: ignorarAlertaLiquidez,
      });

      if (!validacion.valido) {
        throw new Error(validacion.errores.join(" "));
      }

      const tasaSemanal = decimalToNumber(ciclo.tasaSemanal);
      const cronograma = generarCronogramaPrestamo({
        capital,
        plazoSemanas,
        fechaDesembolso,
        tasaSemanal,
      });

      const totalPrestamos = await tx.prestamo.count();
      const codigo = `PR-${String(totalPrestamos + 1).padStart(3, "0")}`;

      const prestamo = await tx.prestamo.create({
        data: {
          codigo,
          numeroId: numero.id,
          fechaDesembolso: isoToUTCDate(fechaDesembolso),
          capital: cronograma.capital.toFixed(2),
          plazoSemanas: cronograma.plazoSemanas,
          tasaAplicada: cronograma.tasaSemanal.toFixed(4),
          interesExactoTotal: cronograma.totales.interesExacto.toFixed(2),
          interesCobradoTotal: cronograma.totales.interesCobrado.toFixed(2),
          totalADevolver: cronograma.totales.cuotaTotal.toFixed(2),
          estado: "VIGENTE",
          cuotas: {
            create: cronograma.cuotas.map((c) => ({
              nroCuota: c.nroCuota,
              fechaVencimiento: isoToUTCDate(c.fechaVencimiento),
              saldoInicial: c.saldoInicial.toFixed(2),
              amortizacion: c.amortizacion.toFixed(2),
              interesExacto: c.interesExacto.toFixed(2),
              interesCobrado: c.interesCobrado.toFixed(2),
              cuotaCobrar: c.cuotaCobrar.toFixed(2),
              difRedondeo: c.difRedondeo.toFixed(2),
              estado: "PENDIENTE",
            })),
          },
        },
        include: { cuotas: true },
      });

      await registrarMovimientoCajaTx(tx, {
        fechaISO: fechaDesembolso,
        tipo: "DESEMBOLSO",
        referenciaId: prestamo.codigo,
        descripcion: `Desembolso préstamo ${prestamo.codigo} — ${numero.codigo} (${numero.titular.nombreCompleto})`,
        montoEntrada: 0,
        montoSalida: cronograma.capital,
      });

      return prestamo;
    });

    return NextResponse.json({ prestamo: created }, { status: 201 });
  } catch (error) {
    console.error("Error en POST /api/prestamos:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al crear préstamo." },
      { status: 400 }
    );
  }
}
