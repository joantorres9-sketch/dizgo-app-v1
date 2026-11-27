import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/apiAuth'
import { SERVICIOS, TEMAS, DIAS_HORIZONTE, ESTADOS_ACTIVOS, generarCupos, type ServicioKey } from '@/lib/asesorias'
import { corsHeaders } from '../cors'

export const dynamic = 'force-dynamic'

// Agenda pública: devuelve solo instantes libres, nunca quién reservó qué.
export async function GET(req: NextRequest) {
  const headers = corsHeaders(req.headers.get('origin'))
  const servicio = (req.nextUrl.searchParams.get('servicio') || 'diagnostico') as ServicioKey
  if (!SERVICIOS[servicio]) return NextResponse.json({ error: 'Servicio no válido' }, { status: 400, headers })

  try {
    const supabase = getSupabaseAdmin()
    const hasta = new Date(Date.now() + (DIAS_HORIZONTE + 2) * 86400000).toISOString()
    const { data, error } = await supabase.from('asesorias')
      .select('inicio, fin')
      .in('estado', ESTADOS_ACTIVOS as unknown as string[])
      .gte('fin', new Date().toISOString())
      .lte('inicio', hasta)
    if (error) throw error

    const ocupados = (data || []).map(r => ({ inicio: new Date(r.inicio), fin: new Date(r.fin) }))
    const cupos = generarCupos(servicio, ocupados)
    const servicios = Object.values(SERVICIOS).map(s => ({ key: s.key, nombre: s.nombre, duracionMin: s.duracionMin, precioCop: s.precioCop }))

    return NextResponse.json(
      { servicio, zona: 'America/Bogota', cupos, servicios, temas: TEMAS },
      { headers: { ...headers, 'Cache-Control': 'no-store' } },
    )
  } catch (err) {
    console.error('Error consultando disponibilidad de asesorías:', err)
    return NextResponse.json({ error: 'No se pudo cargar la agenda' }, { status: 500, headers })
  }
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get('origin')) })
}
