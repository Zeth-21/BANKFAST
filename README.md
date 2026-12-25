# Sistema Administrativo de Junta Vecinal (53 Semanas)

Aplicación web Full-Stack construida con **Next.js (App Router) + TypeScript + Tailwind CSS + Prisma ORM + Neon PostgreSQL** para la gestión integral de una junta de ahorros y préstamos vecinal en Soles (`S/`).

## Características Principales
- **Unidad Contable por Número (`N-01` .. `N-26+`):** Control individual de aportes (`S/ 20.00`/semana), topes de préstamo (`S/ 1,060.00`/número) y liquidación final.
- **Padrón Dinámico de Socios y Números:** Permite renombrar titulares (ej. `SOCIO 26`) o incorporar nuevos socios/números en cualquier momento generando sus 53 semanas automáticamente.
- **Motor Financiero Determinista:** Cálculos en céntimos enteros + `NUMERIC(10,2)` en PostgreSQL. Método Alemán (0.75% semanal al rebatir), redondeo superior a `S/ 0.50` en cobros de préstamos y redondeo inferior a `S/ 0.50` **por cada número** en liquidación final.
- **Autenticación Segura:** Login de Tesorería con sesiones JWT (`HttpOnly`) y protección de todas las vistas y endpoints vía `middleware.ts`.
- **Exportación en 1 Clic:** Excel (`.xlsx` con `ExcelJS`) y Captura PNG lista para WhatsApp (`html-to-image`) respetando exactamente la plantilla de 6 columnas (`#5B9BD5`).

## Puesta en Marcha Local (Con Neon PostgreSQL)

1. **Crear base de datos en Neon:**
   - Crea un proyecto en [neon.tech](https://neon.tech).
   - Copia las dos cadenas de conexión: **Pooled connection** (`DATABASE_URL`) y **Direct connection** (`DIRECT_URL`).

2. **Configurar variables de entorno:**
   - Copia `.env.example` a `.env` y pega tus credenciales de Neon y una clave segura en `AUTH_SECRET`:
     ```bash
     cp .env.example .env
     ```

3. **Instalar dependencias, sincronizar tablas y cargar datos iniciales (Seed):**
   ```bash
   npm install
   npm run db:push
   npm run db:seed
   ```
   > El seed crea el usuario tesorero (`ADMIN_EMAIL` / `ADMIN_PASSWORD`), el ciclo 2026–2027 (53 domingos), los **26 números** (`N-01` a `N-25` + `N-26` editable), los aportes de Semana 1 (`S/ 500.00`) y el préstamo `PR-001` de `INGRID` (`N-01`).

4. **Ejecutar pruebas unitarias y servidor local:**
   ```bash
   npm test
   npm run dev
   ```
   Abre `http://localhost:3000` e inicia sesión con `tesorero@junta.local` y `Junta2026!` (o las credenciales que configuraste en `.env`).

## Despliegue en Producción (Vercel)
1. Sube este repositorio a GitHub.
2. Impórtalo en [vercel.com](https://vercel.com).
3. Configura en Vercel las variables de entorno `DATABASE_URL`, `DIRECT_URL` y `AUTH_SECRET`.
4. Haz clic en **Deploy** (el comando `npm run build` ejecuta `prisma generate && next build` automáticamente).
