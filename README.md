<div align="center">

# 💠 PlazoPago

**Consulta, paga y fracciona tus deudas tributarias en un solo lugar.**

[![Framework](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind](https://img.shields.io/badge/Tailwind-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/Neon-PostgreSQL-00E599?style=for-the-badge&logo=postgresql)](https://neon.tech/)
[![PWA](https://img.shields.io/badge/PWA-Instalable-4F46E5?style=for-the-badge&logo=pwa)](#-funcionalidades)
[![Licencia](https://img.shields.io/badge/Licencia-Acad%C3%A9mica-2563EB?style=for-the-badge)](#-licencia)

</div>

---

## ✨ ¿Qué es PlazoPago?

Una **PWA de gestión tributaria y financiera** pensada para contribuyentes peruanos. Centraliza deudas de **SUNAT, SAT y municipalidades**, permite pagarlas, fraccionarlas en cuotas y obtener constancias con código QR, todo desde el celular.

> *Tus tributos al día, sin complicaciones.*

---

## 🏗️ Arquitectura

Aplicación monolítica desplegable en Vercel con Next.js (App Router).

```text
┌────────────────────────────────────────────────────────────┐
│                      NEXT.JS 16 (APP ROUTER)               │
│                                                            │
│   ┌──────────────────────┐      ┌───────────────────────┐  │
│   │  Frontend (React 19) │      │  API Routes           │  │
│   │  Tailwind + PWA      │─────▶│  Prisma + Zod + JWT   │  │
│   └──────────────────────┘      └───────────┬───────────┘  │
└─────────────────────────────────────────────┼──────────────┘
                                              │
                            ┌─────────────────┴─────────────────┐
                            │  Neon PostgreSQL                  │
                            └───────────────────────────────────┘
```

- **Frontend:** `src/app`, `src/components` → React 19, Tailwind 4, PWA instalable.
- **API:** `src/app/api` → Route Handlers serverless, Prisma 6 y PostgreSQL.
- **Autenticación:** JWT en cookie `httpOnly`, expiración de 15 minutos por inactividad.

---

## 🚀 Funcionalidades

### 👤 Autenticación y seguridad
- Inicio de sesión con DNI (8 dígitos) o RUC (11 dígitos).
- Registro con vinculación automática de deudas pendientes.
- Recuperación de contraseña por enlace temporal (15 min), sin revelar si el usuario existe.
- Bloqueo de cuenta tras 3 intentos fallidos (15 min).
- Cierre de sesión con invalidación en servidor.
- Protección anti-IDOR y pantalla de acceso denegado.
- Auditoría de accesos denegados (fecha, hora, IP, recurso).

### 📋 Deudas
- Listado unificado de obligaciones (SUNAT, SAT, Municipalidad).
- Filtros combinables por entidad, estado, rango de fechas y monto.
- Cálculo del total pendiente y pagado.
- Asignación de deudas por administradores (vinculación automática al registrarse).

### 💳 Pagos
- Pago total o por cuota con método (Tarjeta, Yape, Plin, Transferencia).
- Formulario de tarjeta en modo sandbox (sin cobro real).
- Transacciones atómicas para evitar doble cobro.
- Pantalla de resultado y constancia con código QR.
- Descarga de comprobante en PDF.
- Ruta pública `/validar/[operacion]` para verificar autenticidad sin exponer datos personales.

### 📅 Fraccionamiento
- Simulador interactivo de cuotas (2 a 24 meses).
- Cronograma detallado con fechas de cobro.
- Confirmación con modal y actualización a estado `Fraccionado`.
- Pago de cuotas en orden y pago total restante.

### 📊 Administración y auditoría
- Dashboard admin con métricas de recaudación y gráficos por entidad.
- Registro de actividad con filtros por fecha y acción.
- Roles `CITIZEN` y `ADMIN`.

### 📱 PWA y experiencia
- Instalable en Android, iOS y escritorio.
- Tema claro y oscuro sin parpadeos.
- Diseño responsive con menú lateral y navegación inferior móvil.
- Avatar con menú desplegable (nombre, DNI/RUC, cerrar sesión).

---

## 🧰 Stack Tecnológico

| Capa | Tecnologías |
|------|-------------|
| **Framework** | Next.js 16 (App Router), React 19, TypeScript 5 |
| **Estilos** | Tailwind CSS 4, Inter |
| **Backend** | Route Handlers, Prisma 6, Zod, JWT, bcryptjs |
| **Base de datos** | PostgreSQL en Neon |
| **Archivos/QR** | qrcode, jsPDF, html2canvas |
| **Calidad** | ESLint, TypeScript strict |

---

## 🛠️ Desarrollo Local

### Requisitos

- Node.js 20.9 o superior (recomendado 22 LTS)
- pnpm (o npm)
- Base de datos PostgreSQL (Neon o local)

### 1. Instalar dependencias

```bash
git clone https://github.com/kat-UNI/plazo-pago.git
cd plazo-pago
pnpm install
```

### 2. Configurar variables de entorno

Copia `.env.example` a `.env` y completa los valores:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"
JWT_SECRET="change-me-to-a-long-random-string-at-least-32-chars"
JWT_EXPIRES_IN="15m"
RENIEC_MOCK="false"
DECOLECTA_API_URL="https://api.decolecta.com"
DECOLECTA_API_KEY=""
NEXT_PUBLIC_APP_NAME="PlazoPago"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

### 3. Preparar la base de datos

```bash
pnpm db:push
pnpm db:seed
```

### 4. Levantar el proyecto

```bash
pnpm dev
```

| Servicio | URL local |
|----------|-----------|
| App | `http://localhost:3000` |
| Salud | `http://localhost:3000` |

### Cuentas demo (creadas por el seed)

```text
Contribuyente
DNI: 46027897
Contraseña: password123

Contribuyente
DNI: 12345678
Contraseña: password123

Administrador Lima
DNI: 10000000
Contraseña: Admin123!

Administrador Miraflores
DNI: 20000000
Contraseña: Admin123!
```

---

## 📜 Scripts

| Script | Descripción |
|--------|-------------|
| `pnpm dev` | Levanta el servidor de desarrollo |
| `pnpm build` | Compila la aplicación |
| `pnpm start` | Inicia en producción |
| `pnpm lint` | Ejecuta ESLint |
| `pnpm typecheck` | Verifica tipos TypeScript |
| `pnpm db:push` | Sincroniza el esquema con la base de datos |
| `pnpm db:seed` | Carga datos demo |

---

## 📁 Estructura del Proyecto

```text
plazo-pago/
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── public/
│   ├── manifest.json
│   ├── sw.js
│   └── icons/
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   ├── (dashboard)/
│   │   │   └── profile/
│   │   │       └── recordatorios/
│   │   ├── api/
│   │   ├── validar/[receiptCode]/
│   │   ├── acceso-denegado/
│   │   └── layout.tsx
│   ├── components/
│   │   ├── layout/
│   │   ├── payments/
│   │   └── ui/
│   ├── lib/
│   └── proxy.ts
├── .env.example
├── package.json
└── README.md
```

---

## 🔌 API Principal

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/api/auth/login` | Iniciar sesión |
| `POST` | `/api/auth/register` | Registrar contribuyente |
| `POST` | `/api/auth/logout` | Cerrar sesión |
| `GET` | `/api/auth/me` | Usuario actual |
| `POST` | `/api/auth/forgot-password` | Solicitar recuperación |
| `POST` | `/api/auth/reset-password` | Restablecer contraseña |
| `GET/POST` | `/api/debts` | Listar / asignar deudas |
| `GET/POST` | `/api/payments` | Listar / registrar pagos |
| `GET/POST` | `/api/installments` | Listar / crear fraccionamiento |
| `GET` | `/api/audit` | Auditoría y métricas (admin) |
| `GET` | `/api/validate/[receiptCode]` | Validar constancia (público) |
| `GET/POST/DELETE` | `/api/cards` | Tarjetas guardadas (tokenizadas) |
| `GET/POST` | `/api/reminders` | Recordatorios de vencimiento (5/1 día) |
| `GET/PUT` | `/api/reminders/preferences` | Preferencias de canal, anticipación y consentimiento |

---

## 🗄️ Modelo de Datos

Principales entidades de Prisma:

- **User** — contribuyente/administrador y credenciales.
- **Municipality** — municipalidad asociada.
- **Entity** — SUNAT, SAT o municipalidad.
- **Debt** — obligación tributaria.
- **Payment** — pago registrado con comprobante.
- **Installment** — plan de fraccionamiento.
- **AuditLog** — registro de actividad.
- **SavedCard** — token de tarjeta (sin PAN/CVV).
- **PasswordResetToken** — enlace temporal de recuperación.
- **ReminderPreference** — canal, días de anticipación, consentimiento y celular.

---

## ☁️ Deploy en Vercel

1. Importa el repositorio en [Vercel](https://vercel.com/new).
2. Configura las variables de entorno en el panel del proyecto. Mínimo:
   - `DATABASE_URL`: cadena de conexión de PostgreSQL/Neon.
   - `JWT_SECRET`: cadena aleatoria de al menos 32 caracteres.
   - `NEXT_PUBLIC_APP_URL`: URL pública del deploy (por ejemplo `https://tu-proyecto.vercel.app`), usada en los enlaces de los correos.
   - Opcional: `BREVO_API_KEY`, `SMTP_*`, `RESEND_API_KEY` para el envío real de correos.
3. Sincroniza el esquema y carga los datos demo contra la base de datos de producción (con `DATABASE_URL` apuntando a esa base):
   ```bash
   pnpm db:push
   pnpm db:seed
   ```
4. Despliega. Vercel ejecuta `pnpm build`; el script `postinstall` genera el cliente Prisma automáticamente.

---

## 🔒 Seguridad

- Contraseñas con `bcryptjs` (12 rounds).
- JWT en cookie `httpOnly`, `secure` en producción, `sameSite` configurable.
- Validación de datos con Zod en servidor.
- Protección anti-IDOR por recurso y usuario.
- Tokens de tarjeta: solo se almacena el token de pasarela, nunca el PAN ni el CVV.
- Auditoría de accesos denegados y eventos críticos.

---

## 📝 Licencia

Proyecto académico público — **PlazoPago © 2026**

---

<div align="center">

**Hecho para contribuyentes peruanos** 🇵🇪

*Tus tributos al día, sin complicaciones.* ✨

</div>
