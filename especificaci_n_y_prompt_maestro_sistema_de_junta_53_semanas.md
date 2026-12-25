# Prompt Maestro y Especificación Técnica: Sistema Administrativo de Junta Vecinal (53 Semanas)

> **Instrucción para la IA desarrolladora:** Actúa como un Arquitecto de Software Full-Stack Senior y Especialista en Sistemas Financieros. Tu objetivo es construir desde cero una aplicación web de producción para la gestión integral de una **Junta de Ahorros y Préstamos Vecinal de 53 semanas**, cumpliendo estrictamente con las reglas contables, validaciones, modelo de datos, diseño de dashboard y formatos de exportación descritos en este documento.

---

## 1. Contexto y Reglas de Negocio (Inmutables)

El sistema administra una junta vecinal en soles peruanos (**S/**) con las siguientes reglas financieras exactas:

1. **Unidad Contable = El "Número":**
   * La contabilidad se lleva estrictamente por **Número** (`N-01` al `N-26`), no por persona.
   * Una persona (Titular) puede ser dueña de 1 o varios números. Su nombre es informativo/agrupador, pero los aportes, topes de préstamo y liquidaciones se controlan individualmente por cada número.
2. **Ciclo y Frecuencia:**
   * Duración total: **53 semanas** (53 domingos consecutivos).
   * Fecha de inicio (Semana 1): **20/12/2026**.
   * Fecha de cierre (Semana 53): **19/12/2027**.
   * Aporte semanal fijo: **S/ 20.00** por número cada domingo.
3. **Reglas de Préstamos:**
   * **Tope máximo por número:** **S/ 1,060.00** de capital vigente simultáneo por número. Si un titular tiene 5 números, su tope acumulativo es S/ 5,300.00, pero el sistema debe controlar el saldo vigente **por cada número**.
   * **Plazo estrictamente en semanas:** No se calcula por meses calendario (28/30/31 días). Si un préstamo se desembolsa el domingo $D$ a $n$ semanas, las cuotas vencen exactamente cada 7 días: $\text{Fecha}_k = D + (k \times 7\text{ días})$.
   * **Límite de cierre:** Ningún préstamo puede tener una fecha de última cuota posterior al domingo de cierre (**19/12/2027**).
4. **Tasa de Interés y Método de Amortización:**
   * **Tasa:** **3.0% mensual** equivalente a **0.75% semanal** ($3\% \div 4\text{ semanas}$).
   * **Método Alemán (interés al rebatir):** La amortización de capital es constante cada semana ($\text{Capital} \div n$, ajustando céntimos en la última cuota para que el saldo cierre en `0.00` exactos) y el interés semanal se calcula sobre el saldo pendiente: $\text{Interés Exacto}_k = \text{Saldo}_k \times 0.0075$.
5. **Regla de Redondeo (CRÍTICA):**
   * **En cobros de préstamos (hacia arriba a múltiplos de S/ 0.50):** Tanto el interés cobrado como la cuota a cobrar de cada semana se redondean **siempre hacia arriba al múltiplo de S/ 0.50 más cercano** (ej. `0.25` $\rightarrow$ `0.50`; `0.75` $\rightarrow$ `1.00`; `2.25` $\rightarrow$ `2.50`; `3.75` $\rightarrow$ `4.00`).
   * **Transparencia:** El sistema debe almacenar tanto el `interes_exacto` como el `interes_cobrado` y la `dif_redondeo` (`interes_cobrado - interes_exacto`). Todo excedente por redondeo suma al fondo común de utilidades.
   * **En la liquidación final (hacia abajo a múltiplos de S/ 0.50):** El monto neto a entregar en efectivo al cierre se redondea hacia abajo a múltiplos de S/ 0.50 para evitar faltantes físicos en caja.

---

## 2. Stack Tecnológico Recomendado

* **Framework Full-Stack:** Next.js (App Router) + TypeScript.
* **UI / Estilos:** Tailwind CSS + `shadcn/ui` + `lucide-react` + `recharts` (para gráficos financieros).
* **Base de Datos:** PostgreSQL (alojada en Neon o Supabase) con Prisma ORM o Drizzle ORM.
* **Exportadores (1 Clic):**
  * `exceljs`: Para generar archivos `.xlsx` con formato exacto (colores, bordes, formatos numéricos y fórmulas).
  * `html-to-image`: Para capturar el cronograma en `.png` de alta resolución y copiarlo al portapapeles o descargarlo listo para enviar por WhatsApp.
* **Despliegue:** Vercel.

---

## 3. Modelo de Base de Datos (PostgreSQL)

> **Advertencia de Rigor Financiero:** Está **PROHIBIDO** usar tipos `FLOAT`, `REAL` o `DOUBLE PRECISION` para dinero. Usar estrictamente `NUMERIC(10,2)` en PostgreSQL (o enteros en céntimos) y operaciones deterministas en el backend.

Crear las siguientes 7 tablas:

1. **`ciclos_junta`**:
   * `id`, `nombre`, `aporte_semanal` (`20.00`), `total_semanas` (`53`), `tasa_semanal` (`0.0075`), `multiplo_redondeo` (`0.50`), `tope_por_numero` (`1060.00`), `fecha_inicio` (`2026-12-20`), `fecha_cierre` (`2027-12-19`), `activo`.
2. **`titulares`**:
   * `id`, `nombre_completo`, `telefono_whatsapp` (opcional), `activo`.
3. **`numeros`**:
   * `id`, `ciclo_id`, `titular_id`, `codigo` (ej. `N-01` .. `N-25`, único por ciclo), `etiqueta` (ej. `INGRID 1`), `tope_prestamo` (`1060.00`).
4. **`aportes_semanales`**:
   * `id`, `numero_id`, `semana_nro` (`1` a `53`), `fecha_domingo`, `monto` (`20.00`), `estado` (`PAGADO` | `PENDIENTE`), `pagado_en`.
   * *Índice único:* `(numero_id, semana_nro)`.
5. **`prestamos`**:
   * `id`, `codigo` (ej. `PR-001`), `numero_id`, `fecha_desembolso`, `capital`, `plazo_semanas`, `tasa_aplicada`, `interes_exacto_total`, `interes_cobrado_total`, `total_a_devolver`, `estado` (`VIGENTE` | `CANCELADO`), `creado_en`.
6. **`cuotas_prestamo`** *(Cronograma congelado al momento de aprobar)*:
   * `id`, `prestamo_id`, `nro_cuota`, `fecha_vencimiento`, `saldo_inicial`, `amortizacion`, `interes_exacto`, `interes_cobrado`, `cuota_cobrar`, `dif_redondeo`, `estado` (`PENDIENTE` | `PAGADA`), `pagado_en`.
7. **`movimientos_caja`** *(Libro Mayor inmutable para auditoría)*:
   * `id`, `fecha`, `tipo` (`APORTE` | `DESEMBOLSO` | `PAGO_CUOTA` | `AJUSTE`), `referencia_id`, `descripcion`, `monto_entrada`, `monto_salida`, `saldo_resultante`, `creado_en`.

---

## 4. Datos Iniciales (Seed Obligatorio)

El script de inicialización (`seed.ts`) debe cargar exactamente estos datos reales:

### A. Padrón de 15 Titulares y 25 Números (`N-01` al `N-25`)
| Titular | Cantidad de Números | Códigos Asignados | Aporte Semanal Total |
| :--- | :---: | :--- | :---: |
| INGRID | 5 | `N-01` a `N-05` | S/ 100.00 |
| DARIO | 2 | `N-06`, `N-07` | S/ 40.00 |
| JHUNIOR | 2 | `N-08`, `N-09` | S/ 40.00 |
| ZENAIDA | 2 | `N-10`, `N-11` | S/ 40.00 |
| MARLENI GUTIERREZ | 2 | `N-12`, `N-13` | S/ 40.00 |
| IRMA | 2 | `N-14`, `N-15` | S/ 40.00 |
| LIZ LEON | 2 | `N-16`, `N-17` | S/ 40.00 |
| JHIMI | 1 | `N-18` | S/ 20.00 |
| ENDOCIA | 1 | `N-19` | S/ 20.00 |
| PAULINA | 1 | `N-20` | S/ 20.00 |
| VLADY | 1 | `N-21` | S/ 20.00 |
| MARLENI DIAZ | 1 | `N-22` | S/ 20.00 |
| YORDI | 1 | `N-23` | S/ 20.00 |
| XIOMARA | 1 | `N-24` | S/ 20.00 |
| NILMA | 1 | `N-25` | S/ 20.00 |

### B. Estado Inicial de Caja y Préstamo `PR-001`
* **Semana 1 (`20/12/2026`):** Los 25 números figuran como `PAGADO` (S/ 500.00 ingresados a caja).
* **Préstamo `PR-001`:**
  * Número: `N-01` (**INGRID**)
  * Fecha desembolso: `20/12/2026`
  * Capital: `S/ 500.00` | Plazo: `5 semanas` | Tasa: `0.75% semanal`
  * Cronograma esperado:
    * Cuota 1 (`27/12/2026`): Saldo `500.00`, Amort `100.00`, Int. Exacto `3.75`, Int. Cobrado `4.00`, Cuota `104.00`
    * Cuota 2 (`03/01/2027`): Saldo `400.00`, Amort `100.00`, Int. Exacto `3.00`, Int. Cobrado `3.00`, Cuota `103.00`
    * Cuota 3 (`10/01/2027`): Saldo `300.00`, Amort `100.00`, Int. Exacto `2.25`, Int. Cobrado `2.50`, Cuota `102.50`
    * Cuota 4 (`17/01/2027`): Saldo `200.00`, Amort `100.00`, Int. Exacto `1.50`, Int. Cobrado `1.50`, Cuota `101.50`
    * Cuota 5 (`24/01/2027`): Saldo `100.00`, Amort `100.00`, Int. Exacto `0.75`, Int. Cobrado `1.00`, Cuota `101.00`
    * **Totales:** Amort `500.00`, Int. Exacto `11.25`, Int. Cobrado `12.00`, Cuota Total `512.00`, Dif. Redondeo `0.75`.

---

## 5. Motor de Cálculo y Validaciones (Backend)

Todo registro de préstamo (`POST /api/prestamos`) y pago (`POST /api/pagos`) debe ejecutarse dentro de una **transacción ACID** de PostgreSQL.

### Función de Redondeo Exacto (TypeScript)
```ts
export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function ceilHalf(val: number): number {
  const cents = Math.round((val + Number.EPSILON) * 100);
  return Math.ceil(cents / 50) * 0.5;
}
```

### 4 Validaciones Obligatorias al Crear un Préstamo
1. **Tope por Número:** Verificar que `capital_vigente_del_numero + nuevo_capital <= 1060.00`. Mostrar alerta clara si excede.
2. **Fecha de Cierre:** Verificar que `fecha_desembolso + (plazo_semanas * 7 días) <= 2027-12-19`. Si excede, bloquear el envío e indicar el máximo de semanas permitidas.
3. **Liquidez en Caja:** Verificar que `efectivo_disponible_actual >= nuevo_capital` (con opción de advertencia o bloqueo configurable).
4. **Congelamiento de Cuotas:** Guardar todas las cuotas generadas en `cuotas_prestamo` y registrar el desembolso en `movimientos_caja`.

---

## 6. Vistas del Dashboard Administrativo

1. **Resumen Ejecutivo (Home):**
   * **KPIs en tiempo real:** Efectivo Real en Caja, Capital Prestado Vigente, Intereses Cobrados (Utilidad Acumulada), Utilidad Proyectada por Número, Progreso del Ciclo (`Semana X / 53`).
   * **Gráficos:** Flujo de caja semanal (Entradas vs. Salidas) y Uso de tope de crédito por titular.
2. **Modo Domingo (Operación Rápida):**
   * Selector de domingo (Semana 1 a 53).
   * **Tab 1 — Aportes:** Checklist rápido de los 25 números para marcar S/ 20.00 pagados (con botón "Marcar todos los números de un titular").
   * **Tab 2 — Cuotas del Día:** Lista automática de cuotas de préstamos que vencen ese domingo (ej. *INGRID — PR-001 — Cuota 1/5 — S/ 104.00*) con botón **Confirmar Pago**.
3. **Módulo de Préstamos + Simulador + Exportación en 1 Clic:**
   * Formulario: Seleccionar `Número`, `Monto`, `Plazo (semanas)` y `Fecha de desembolso`.
   * **Vista previa en vivo** del cronograma.
   * **Botones de 1 clic** en cada préstamo guardado:
     * **[Descargar Excel (.xlsx)]**
     * **[Copiar / Descargar Captura PNG (WhatsApp)]**
4. **Liquidación Final (Cierre Semana 53):**
   * Sábana completa por número (`N-01` a `N-25`) y vista agrupada por titular.
   * Fórmula: `Aportes Acumulados + (Total Intereses Cobrados / 25) - Deuda Pendiente = Neto a Entregar` (con columna de redondeo inferior a S/ 0.50).
   * Botón para exportar la sábana general a Excel.

---

## 7. Formato Obligatorio de Entrega de Préstamos (Excel y PNG)

Tanto el archivo `.xlsx` generado por `exceljs` como la captura `.png` generada por `html-to-image` **DEBEN respetar exactamente esta estructura visual**:

* **Cabecera (Filas 1 a 4):**
  * Fila 1: `PRESTAMO [MES EN MAYÚSCULAS] [DÍA]` (ej. `PRESTAMO DICIEMBRE 20`)
  * Fila 2: `PRESTAMO` | `[Monto con 2 decimales, ej. 500.00]`
  * Fila 3: `INTERES` | `0.75%`
  * Fila 4: `[Nombre del Titular]` (ej. `INGRID`)
* **Tabla de Cuotas (6 columnas exactas):**
  * Encabezado con fondo azul `#5B9BD5`, texto blanco/negro en negrita y bordes negros delgados:
    `N°` | `SALDO` | `AMORT` | `INTERES` | `CUOTA` | `FECHA`
  * Filas de datos: Numeración `1..n`, montos con formato `#,##0.00`, fechas `DD/MM/YYYY`.
  * Fila final `TOTAL`: `TOTAL` | `0.00` | `[Suma Amort]` | `[Suma Interés Cobrado]` | `[Suma Cuota]` | *(vacío)*.

---

## 8. Ruta de Implementación por Fases

* **Fase 1 (Base y Motor):** Configurar Next.js + Prisma/Drizzle + PostgreSQL, crear migraciones, ejecutar `seed.ts` con los 25 números y `PR-001`, y escribir pruebas unitarias del motor de cálculo (verificando que `PR-001` dé exactamente `512.00` y `0.75` de diferencia de redondeo).
* **Fase 2 (Operación y Dashboard):** Construir el layout administrativo, la vista de Resumen Ejecutivo, el Modo Domingo (aportes y cobro de cuotas) y el CRUD de préstamos con validaciones.
* **Fase 3 (Exportadores y Cierre):** Implementar `exceljs` y `html-to-image` con el formato exacto de 6 columnas, construir la vista de Liquidación Final y probar el flujo completo de punta a punta.

---

## 9. Advertencias Técnicas y Pasos Manuales del Usuario

### Advertencias para la IA
* **No recalcular cuotas pasadas:** Si un préstamo ya fue creado, sus cuotas quedan congeladas en `cuotas_prestamo`.
* **Evitar `NaN` o desfases de zona horaria:** Manejar las fechas de domingos en formato ISO `YYYY-MM-DD` sin conversión horaria UTC que desplace el domingo a sábado en zona horaria `America/Lima (UTC-5)`.
* **Protección de concurrencia:** Impedir doble clic en "Confirmar Pago" o "Crear Préstamo" deshabilitando el botón mientras la petición está en curso y usando claves únicas en BD.

### Pasos que el usuario realizará manualmente
1. Crear la base de datos PostgreSQL en **Neon** o **Supabase** y copiar la cadena de conexión (`DATABASE_URL`).
2. Configurar el archivo `.env` local con `DATABASE_URL`.
3. Ejecutar las migraciones y el script de seed (`npx prisma db push && npx prisma db seed` o equivalente).
4. Conectar el repositorio a **Vercel** para el despliegue en producción.

---
**Instrucción final para iniciar:** Empieza confirmando la arquitectura, proponiendo la estructura de carpetas del proyecto y generando el esquema completo de base de datos junto con el motor de cálculo en TypeScript.