import { NextResponse } from 'next/server'
import { obtenerTasas } from '@/lib/tasasServidor'

const CORS_HEADERS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET' }

// Proxy con caché en memoria a una fuente de tasas de cambio en vivo (open.er-api.com, gratis,
// sin API key, base USD). Usado por el simulador/registro de esta app y por dizgo-home (CORS
// abierto a propósito: son solo tasas públicas, sin datos sensibles). Si el proveedor falla,
// devuelve la última caché conocida (marcada stale) en vez de romper la web.
export async function GET() {
  try {
    return NextResponse.json(await obtenerTasas(), { headers: CORS_HEADERS })
  } catch {
    return NextResponse.json({ error: 'No se pudieron obtener tasas de cambio en vivo' }, { status: 502, headers: CORS_HEADERS })
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS })
}
