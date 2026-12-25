import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { generarDomingosCiclo, isoToUTCDate } from "../src/lib/finance/dates";
import { generarCronogramaPrestamo } from "../src/lib/finance/engine";

const prisma = new PrismaClient();

const TITULARES_SEED: Array<{
  nombre: string;
  cantidad: number;
  pendienteSemana1?: boolean;
}> = [
  { nombre: "INGRID", cantidad: 5 },
  { nombre: "DARIO", cantidad: 2 },
  { nombre: "JHUNIOR", cantidad: 2 },
  { nombre: "ZENAIDA", cantidad: 2 },
  { nombre: "MARLENI GUTIERREZ", cantidad: 2 },
  { nombre: "IRMA", cantidad: 2 },
  { nombre: "LIZ LEON", cantidad: 2 },
  { nombre: "JHIMI", cantidad: 1 },
  { nombre: "ENDOCIA", cantidad: 1 },
  { nombre: "PAULINA", cantidad: 1 },
  { nombre: "VLADY", cantidad: 1 },
  { nombre: "MARLENI DIAZ", cantidad: 1 },
  { nombre: "YORDI", cantidad: 1 },
  { nombre: "XIOMARA", cantidad: 1 },
  { nombre: "NILMA", cantidad: 1 },
  // Número 26 incorporado (editable desde el módulo Socios y Números)
  { nombre: "SOCIO 26 (POR ASIGNAR)", cantidad: 1, pendienteSemana1: true },
];

async function main() {
  console.log("Iniciando seed de la Junta Vecinal (53 semanas, 26 números)...");

  // 1. Usuario Tesorero / Administrador por defecto
  const adminEmail = process.env.ADMIN_EMAIL || "tesorero@junta.local";
  const adminPassword = process.env.ADMIN_PASSWORD || "Junta2026!";
  const adminName = process.env.ADMIN_NAME || "Tesorero Principal";

  const existingAdmin = await prisma.usuario.findUnique({
    where: { email: adminEmail },
  });

  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    await prisma.usuario.create({
      data: {
        nombre: adminName,
        email: adminEmail,
        passwordHash,
        rol: "ADMIN",
        activo: true,
      },
    });
    console.log(`Usuario administrador creado: ${adminEmail}`);
  }

  // Verificar si ya existe el ciclo para hacer el seed idempotente
  const existingCiclo = await prisma.cicloJunta.findFirst({
    where: { activo: true },
  });

  if (existingCiclo) {
    console.log("Ya existe un ciclo activo en la base de datos. Seed omitido para preservar datos.");
    return;
  }

  // 2. Crear Ciclo 2026-2027 (53 semanas: 20/12/2026 al 19/12/2027)
  const fechaInicioISO = "2026-12-20";
  const fechaCierreISO = "2027-12-19";

  const ciclo = await prisma.cicloJunta.create({
    data: {
      nombre: "Junta Vecinal 2026 - 2027 (53 Semanas)",
      aporteSemanal: "20.00",
      totalSemanas: 53,
      tasaSemanal: "0.0075",
      multiploRedondeo: "0.50",
      topePorNumero: "1060.00",
      fechaInicio: isoToUTCDate(fechaInicioISO),
      fechaCierre: isoToUTCDate(fechaCierreISO),
      activo: true,
    },
  });

  const domingos = generarDomingosCiclo(fechaInicioISO, 53);

  // 3. Crear Titulares, sus 26 Números y las 53 semanas de aportes por cada número
  let correlativo = 1;
  let numeroN01Id: number | null = null;
  let totalPagadoSemana1 = 0;

  for (const item of TITULARES_SEED) {
    const titular = await prisma.titular.create({
      data: {
        nombreCompleto: item.nombre,
        activo: true,
      },
    });

    for (let i = 1; i <= item.cantidad; i++) {
      const codigo = `N-${String(correlativo).padStart(2, "0")}`;
      const etiqueta =
        item.cantidad > 1 ? `${item.nombre} ${i}` : item.nombre;

      const numero = await prisma.numero.create({
        data: {
          cicloId: ciclo.id,
          titularId: titular.id,
          codigo,
          etiqueta,
          topePrestamo: "1060.00",
          activo: true,
        },
      });

      if (codigo === "N-01") {
        numeroN01Id = numero.id;
      }

      const pagarSemana1 = !item.pendienteSemana1;
      if (pagarSemana1) {
        totalPagadoSemana1 += 20;
      }

      await prisma.aporteSemanal.createMany({
        data: domingos.map((d) => ({
          numeroId: numero.id,
          semanaNro: d.semanaNro,
          fechaDomingo: isoToUTCDate(d.fechaDomingo),
          monto: "20.00",
          estado: d.semanaNro === 1 && pagarSemana1 ? "PAGADO" : "PENDIENTE",
          pagadoEn:
            d.semanaNro === 1 && pagarSemana1
              ? isoToUTCDate(fechaInicioISO)
              : null,
        })),
      });

      correlativo += 1;
    }
  }

  // 4. Registrar ingreso de Semana 1 en el Libro Mayor (S/ 500.00 de N-01 a N-25)
  await prisma.movimientoCaja.create({
    data: {
      fecha: isoToUTCDate(fechaInicioISO),
      tipo: "APORTE",
      referenciaId: "SEM-01-INICIAL",
      descripcion: `Aportes Semana 1 (25 números pagados: N-01 a N-25)`,
      montoEntrada: totalPagadoSemana1.toFixed(2),
      montoSalida: "0.00",
      saldoResultante: totalPagadoSemana1.toFixed(2),
    },
  });

  // 5. Crear Préstamo PR-001 (N-01 INGRID, S/ 500.00, 5 semanas, 20/12/2026)
  if (!numeroN01Id) {
    throw new Error("No se encontró el número N-01 para crear PR-001.");
  }

  const cronograma = generarCronogramaPrestamo({
    capital: 500,
    plazoSemanas: 5,
    fechaDesembolso: fechaInicioISO,
    tasaSemanal: 0.0075,
  });

  const prestamo = await prisma.prestamo.create({
    data: {
      codigo: "PR-001",
      numeroId: numeroN01Id,
      fechaDesembolso: isoToUTCDate(fechaInicioISO),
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
  });

  const saldoPostDesembolso = totalPagadoSemana1 - cronograma.capital;
  await prisma.movimientoCaja.create({
    data: {
      fecha: isoToUTCDate(fechaInicioISO),
      tipo: "DESEMBOLSO",
      referenciaId: prestamo.codigo,
      descripcion: `Desembolso préstamo ${prestamo.codigo} — N-01 (INGRID)`,
      montoEntrada: "0.00",
      montoSalida: cronograma.capital.toFixed(2),
      saldoResultante: saldoPostDesembolso.toFixed(2),
    },
  });

  console.log(
    `Seed completado: 26 números creados, Semana 1 registrada (S/ ${totalPagadoSemana1.toFixed(
      2
    )}), préstamo PR-001 creado (Total a devolver S/ ${cronograma.totales.cuotaTotal.toFixed(
      2
    )}, Saldo en caja S/ ${saldoPostDesembolso.toFixed(2)}).`
  );
}

main()
  .catch((e) => {
    console.error("Error en seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
