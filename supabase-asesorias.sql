-- ════════════════════════════════════════════════════════════════════════
-- ASESORÍAS — agendamiento público de sesiones con Joan desde www.dizgo.app
-- Ejecutar una sola vez en Supabase → SQL Editor. Es idempotente.
-- Aplicada en producción el 2026-11-27 como migración asesorias_agenda_publica.
-- Lo usan: /api/public/asesorias/{disponibilidad,reservar} y /dashboard/admin/asesorias
-- ════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS asesorias (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo          TEXT UNIQUE NOT NULL,                 -- referencia corta para el cliente (ej. DZ-7K3Q9)
  servicio        TEXT NOT NULL CHECK (servicio IN ('diagnostico','mentoria','empresarial')),
  tema            TEXT,
  inicio          TIMESTAMPTZ NOT NULL,
  fin             TIMESTAMPTZ NOT NULL,
  duracion_min    INT NOT NULL,
  precio_cop      NUMERIC,
  nombre          TEXT NOT NULL,
  whatsapp        TEXT NOT NULL,
  email           TEXT,
  pais            TEXT,
  zona_horaria    TEXT,                                 -- zona del visitante, para hablarle en su hora
  reto            TEXT,
  tiene_cuenta    BOOLEAN DEFAULT FALSE,                -- ya usa DIZGO App
  metodo_pago     TEXT,
  estado          TEXT NOT NULL DEFAULT 'PENDIENTE'
                  CHECK (estado IN ('PENDIENTE','CONFIRMADA','REALIZADA','CANCELADA')),
  pagado          BOOLEAN DEFAULT FALSE,
  enlace_reunion  TEXT,                                 -- link de Teams una vez confirmada
  notas_internas  TEXT,
  origen          TEXT DEFAULT 'web',
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Dos reservas activas nunca pueden arrancar a la misma hora: si dos personas pulsan "Reservar"
-- casi al tiempo, la segunda recibe un error de unicidad y la API le pide elegir otro horario.
CREATE UNIQUE INDEX IF NOT EXISTS asesorias_inicio_activo_uq
  ON asesorias (inicio) WHERE estado IN ('PENDIENTE','CONFIRMADA');

CREATE INDEX IF NOT EXISTS asesorias_inicio_idx ON asesorias (inicio);

-- Sin políticas a propósito: con RLS activo y ninguna policy, ni anon ni authenticated pueden
-- leer ni escribir. Todo pasa por las rutas API con service role (datos personales de clientes).
ALTER TABLE asesorias ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION asesorias_touch_updated_at() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS asesorias_updated_at ON asesorias;
CREATE TRIGGER asesorias_updated_at BEFORE UPDATE ON asesorias
  FOR EACH ROW EXECUTE FUNCTION asesorias_touch_updated_at();
