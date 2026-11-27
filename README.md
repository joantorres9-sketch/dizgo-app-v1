# DIZGO.APP — Plataforma de gestión para e-commerce LATAM

> "Encuentra el dinero que no sabías que estabas perdiendo."

## Stack
- **Frontend**: Next.js 14 + TypeScript
- **Backend/DB**: Supabase (PostgreSQL + Auth + RLS)
- **Hosting**: Vercel
- **UI**: Tailwind CSS
- **Gráficos**: Recharts
- **Excel**: SheetJS

## Setup local

```bash
git clone https://github.com/joantorres9-sketch/dizgo-app
cd dizgo-app
npm install
# Crea .env.local con tus keys de Supabase
npm run dev
```

## Variables de entorno

```
NEXT_PUBLIC_SUPABASE_URL=tu_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu_key
NEXT_PUBLIC_APP_URL=https://dizgo.app
# Opcionales — agendamiento de asesorías (www.dizgo.app#agendar)
RESEND_API_KEY=...                 # correo a Joan y al cliente al reservar
ASESORIAS_NOTIFICAR_EMAIL=...      # a quién avisar de cada reserva (por defecto el correo de Joan)
```

## Asesorías (agenda pública)
- Tabla: ejecutar `supabase-asesorias.sql` una vez en Supabase → SQL Editor.
- Horario, festivos, servicios y temas: `src/lib/asesorias.ts`.
- API pública (CORS solo dizgo.app): `/api/public/asesorias/disponibilidad` y `/reservar`.
- Panel: Superadmin → 📅 Asesorías (`/dashboard/admin/asesorias`). Cada reserva entra también al CRM (Centro DIZGO) como lead calificado.

## Estructura

```
src/
├── app/
│   ├── auth/login/     # Login DIZGO
│   ├── dashboard/      # Módulos principales
│   │   ├── wallet/     # Historial cartera Dropi
│   │   ├── pedidos/    # Gestión de pedidos
│   │   └── ...
│   └── admin/          # Panel superadmin
├── components/
│   └── layout/Sidebar  # Navegación PHVA
└── lib/
    └── supabase.ts     # Cliente + tipos
```

## PHVA
- **PLANEAR**: Costos, Catálogo, Precios, Inversión, Metas
- **HACER**: Pedidos, WhatsApp, Logística, Pauta, Wallet
- **VERIFICAR**: P&G, Embudo, Alertas, Dashboard
- **ACTUAR**: Diagnóstico, Formación, Estrategias
