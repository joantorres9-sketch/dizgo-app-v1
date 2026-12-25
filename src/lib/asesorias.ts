// Fuente única de verdad del agendamiento público de asesorías con Joan (www.dizgo.app#agendar).
// La usan las rutas públicas /api/public/asesorias/* (disponibilidad + reservar) y el panel de
// superadmin /dashboard/admin/asesorias. Sin dependencias de Supabase: lógica pura de calendario.
//
// Zona horaria: toda la agenda se define en hora de Colombia (America/Bogota = UTC-5 fijo, sin
// horario de verano), así que basta con un offset constante -- no hace falta una librería de
// zonas horarias. La web muestra cada cupo también en la hora local del visitante.

export const OFFSET_COLOMBIA_MIN = -5 * 60

export type ServicioKey = 'diagnostico' | 'mentoria' | 'empresarial'

export interface ServicioAsesoria {
  key: ServicioKey
  nombre: string
  duracionMin: number
  precioUsd: number | null // precio fijo en dólares; null = se cotiza según alcance
  descripcion: string
  interesCrm: 'mentoria' | 'consultoria'
}

export const SERVICIOS: Record<ServicioKey, ServicioAsesoria> = {
  diagnostico: {
    key: 'diagnostico', nombre: 'Diagnóstico Express', duracionMin: 60, precioUsd: 75,
    descripcion: 'Sesión de 60 min: costos, KPIs, punto de equilibrio y fuga de pedidos.',
    interesCrm: 'consultoria',
  },
  mentoria: {
    key: 'mentoria', nombre: 'Mentoría Premium — 4 Semanas', duracionMin: 60, precioUsd: 350,
    descripcion: 'Primera de 4 sesiones semanales. Las siguientes se acuerdan en la primera sesión.',
    interesCrm: 'mentoria',
  },
  empresarial: {
    key: 'empresarial', nombre: 'Consultoría Empresarial — Llamada de alcance', duracionMin: 30, precioUsd: null,
    descripcion: 'Llamada de 30 min para entender el alcance y enviarte la cotización.',
    interesCrm: 'consultoria',
  },
}

// Pesos por dólar si el proveedor de tasas no responde (diciembre de 2026).
export const COP_POR_USD_RESPALDO = 3420

// Equivalente en pesos con la tasa del día, redondeado a la centena igual que en la web.
export function precioEnCop(precioUsd: number, copPorUsd?: number): number {
  return Math.round(precioUsd * (copPorUsd || COP_POR_USD_RESPALDO) / 100) * 100
}

// Temas de la sesión, alineados con los módulos reales de la app (src/lib/modulos.ts) para que
// la asesoría aterrice en algo que el cliente después puede seguir midiendo dentro de DIZGO.
export const TEMAS: { key: string; label: string; modulo: string }[] = [
  { key: 'rentabilidad', label: '¿Mi tienda es rentable? (P&G real)', modulo: 'P&G Dashboard' },
  { key: 'costos', label: 'Costos ocultos y punto de equilibrio', modulo: 'Costos Fijos · Punto Equilibrio' },
  { key: 'precio', label: 'Precio y costeo por producto', modulo: 'Precio & Costeo' },
  { key: 'fuga', label: 'Pedidos que se pierden (Meta → Shopify → Dropi)', modulo: 'Embudo · Reconciliación' },
  { key: 'caja', label: 'Ciclo de caja, devoluciones y wallet Dropi', modulo: 'Ciclo de Caja · Wallet Dropi' },
  { key: 'pauta', label: 'Escalar pauta sin perder margen', modulo: 'Pauta Meta/TikTok' },
  { key: 'equipo', label: 'Procesos, equipo e indicadores', modulo: 'Nómina · Metas' },
  { key: 'otro', label: 'Otro tema', modulo: '' },
]

// Franjas de atención en hora Colombia. Día: 0=domingo … 6=sábado. [horaInicio, horaFin) en horas.
// Ajusta aquí la disponibilidad de Joan; la web y la API la toman de este mismo lugar.
export const HORARIO: Record<number, [number, number][]> = {
  1: [[8, 12], [14, 18]],
  2: [[8, 12], [14, 18]],
  3: [[8, 12], [14, 18]],
  4: [[8, 12], [14, 18]],
  5: [[8, 12], [14, 17]],
  6: [[8, 12]],
}

export const PASO_MIN = 30            // cada cuánto arranca un cupo posible
export const ANTICIPACION_MIN_H = 12  // no se puede reservar con menos de esto
export const DIAS_HORIZONTE = 21      // hasta cuántos días adelante se muestra la agenda
export const BUFFER_MIN = 15          // descanso obligatorio entre una sesión y la siguiente

// Fechas sin atención (festivos, viajes) en formato YYYY-MM-DD, hora Colombia.
export const DIAS_BLOQUEADOS: string[] = [
  '2026-12-08', '2026-12-24', '2026-12-25', '2026-12-31',
  '2027-01-01', '2027-01-11', '2027-03-22', '2027-03-25', '2027-03-26',
]

export const ESTADOS_ACTIVOS = ['PENDIENTE', 'CONFIRMADA'] as const
export type EstadoAsesoria = 'PENDIENTE' | 'CONFIRMADA' | 'REALIZADA' | 'CANCELADA'

export interface Ocupado { inicio: Date; fin: Date }

// Convierte una fecha/hora "de pared" en Colombia a un instante UTC real.
function colombiaAUtc(y: number, m: number, d: number, h: number, min: number): Date {
  return new Date(Date.UTC(y, m, d, h, min) - OFFSET_COLOMBIA_MIN * 60000)
}

// Fecha de pared en Colombia (año, mes, día, día de semana) para un instante UTC.
export function partesColombia(fecha: Date) {
  const local = new Date(fecha.getTime() + OFFSET_COLOMBIA_MIN * 60000)
  return {
    y: local.getUTCFullYear(), m: local.getUTCMonth(), d: local.getUTCDate(),
    dow: local.getUTCDay(), h: local.getUTCHours(), min: local.getUTCMinutes(),
    iso: local.toISOString().slice(0, 10),
  }
}

function seCruza(inicio: Date, fin: Date, ocupados: Ocupado[]): boolean {
  const b = BUFFER_MIN * 60000
  return ocupados.some(o => inicio.getTime() < o.fin.getTime() + b && fin.getTime() + b > o.inicio.getTime())
}

// Genera todos los cupos libres para un servicio, descontando sesiones ya reservadas.
// Devuelve instantes ISO en UTC agrupados por día (YYYY-MM-DD en hora Colombia).
export function generarCupos(servicio: ServicioKey, ocupados: Ocupado[], ahora = new Date()): Record<string, string[]> {
  const dur = SERVICIOS[servicio].duracionMin
  const minimo = ahora.getTime() + ANTICIPACION_MIN_H * 3600000
  const hoy = partesColombia(ahora)
  const out: Record<string, string[]> = {}

  for (let i = 0; i <= DIAS_HORIZONTE; i++) {
    const base = new Date(Date.UTC(hoy.y, hoy.m, hoy.d + i))
    const y = base.getUTCFullYear(), m = base.getUTCMonth(), d = base.getUTCDate()
    const iso = base.toISOString().slice(0, 10)
    if (DIAS_BLOQUEADOS.includes(iso)) continue
    const franjas = HORARIO[base.getUTCDay()]
    if (!franjas) continue

    const cupos: string[] = []
    for (const [hi, hf] of franjas) {
      for (let t = hi * 60; t + dur <= hf * 60; t += PASO_MIN) {
        const inicio = colombiaAUtc(y, m, d, Math.floor(t / 60), t % 60)
        const fin = new Date(inicio.getTime() + dur * 60000)
        if (inicio.getTime() < minimo) continue
        if (seCruza(inicio, fin, ocupados)) continue
        cupos.push(inicio.toISOString())
      }
    }
    if (cupos.length) out[iso] = cupos
  }
  return out
}

// ¿Este instante es un cupo válido y libre ahora mismo? Se re-valida en el servidor al reservar,
// para no confiar en la agenda que el navegador cargó minutos antes.
export function cupoDisponible(servicio: ServicioKey, inicioIso: string, ocupados: Ocupado[], ahora = new Date()): boolean {
  const dia = partesColombia(new Date(inicioIso)).iso
  return (generarCupos(servicio, ocupados, ahora)[dia] || []).includes(new Date(inicioIso).toISOString())
}

export function formatoColombia(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', {
    timeZone: 'America/Bogota', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
  })
}

// Enlace de "Agregar a Google Calendar" -- sin OAuth, solo una URL de plantilla de evento.
export function enlaceGoogleCalendar(titulo: string, inicioIso: string, duracionMin: number, detalle: string): string {
  const f = (dt: Date) => dt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const ini = new Date(inicioIso)
  const fin = new Date(ini.getTime() + duracionMin * 60000)
  const p = new URLSearchParams({ action: 'TEMPLATE', text: titulo, dates: `${f(ini)}/${f(fin)}`, details: detalle, ctz: 'America/Bogota' })
  return `https://calendar.google.com/calendar/render?${p.toString()}`
}

export function soloDigitos(tel: string): string {
  return (tel || '').replace(/\D/g, '')
}
