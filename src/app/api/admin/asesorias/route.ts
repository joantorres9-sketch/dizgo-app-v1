import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin, verificarSuperadmin } from '@/lib/apiAuth'

export const dynamic = 'force-dynamic'

const ESTADOS = ['PENDIENTE', 'CONFIRMADA', 'REALIZADA', 'CANCELADA']

// Listado de asesorías agendadas desde la web. La tabla no tiene políticas RLS (datos personales
// de clientes), así que el panel la lee siempre por aquí, con service role tras validar superadmin.
export async function GET(req: NextRequest) {
  const auth = await verificarSuperadmin(req)
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  const vista = req.nextUrl.searchParams.get('vista') || 'proximas'
  const supabase = getSupabaseAdmin()
  let q = supabase.from('asesorias').select('*')
  const ahora = new Date(Date.now() - 2 * 3600000).toISOString()
  if (vista === 'proximas') q = q.gte('inicio', ahora).order('inicio', { ascending: true })
  else q = q.lt('inicio', ahora).order('inicio', { ascending: false }).limit(200)

  const { data, error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ asesorias: data || [] })
}

export async function PATCH(req: NextRequest) {
  const auth = await verificarSuperadmin(req)
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  const { id, estado, pagado, enlace_reunion, notas_internas } = await req.json()
  if (!id) return NextResponse.json({ error: 'Falta id' }, { status: 400 })

  const cambios: Record<string, unknown> = {}
  if (estado !== undefined) {
    if (!ESTADOS.includes(estado)) return NextResponse.json({ error: 'Estado no válido' }, { status: 400 })
    cambios.estado = estado
  }
  if (pagado !== undefined) cambios.pagado = !!pagado
  if (enlace_reunion !== undefined) cambios.enlace_reunion = String(enlace_reunion).trim() || null
  if (notas_internas !== undefined) cambios.notas_internas = String(notas_internas).trim() || null
  if (!Object.keys(cambios).length) return NextResponse.json({ error: 'Nada que actualizar' }, { status: 400 })

  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase.from('asesorias').update(cambios).eq('id', id).select().single()
  if (error) {
    // Reactivar una cancelada cuyo horario ya tomó otra persona choca con el índice único.
    const msg = error.code === '23505' ? 'Ese horario ya está ocupado por otra reserva activa.' : error.message
    return NextResponse.json({ error: msg }, { status: error.code === '23505' ? 409 : 500 })
  }
  return NextResponse.json({ ok: true, asesoria: data })
}
