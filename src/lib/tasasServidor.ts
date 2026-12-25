// Tasas de cambio en vivo (base USD), con caché en memoria. Fuente: open.er-api.com, gratis y sin
// API key. La usan /api/tasas (web y registro) y la reserva de asesorías, para que el valor en
// pesos que ve el cliente y el que queda guardado salgan de la misma tasa.
const TTL_MS = 6 * 60 * 60 * 1000 // 6 horas: suficiente para precios públicos

export interface Tasas { rates: Record<string, number>; actualizado: string }

let cache: (Tasas & { ts: number }) | null = null

export async function obtenerTasas(): Promise<Tasas & { cache: boolean; stale?: boolean }> {
  if (cache && Date.now() - cache.ts < TTL_MS) return { rates: cache.rates, actualizado: cache.actualizado, cache: true }
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    const data = await res.json()
    if (data?.result !== 'success' || !data?.rates) throw new Error('Respuesta inválida del proveedor de tasas')
    cache = { rates: data.rates, actualizado: data.time_last_update_utc, ts: Date.now() }
    return { rates: cache.rates, actualizado: cache.actualizado, cache: false }
  } catch (err) {
    if (cache) return { rates: cache.rates, actualizado: cache.actualizado, cache: true, stale: true }
    throw err
  }
}
