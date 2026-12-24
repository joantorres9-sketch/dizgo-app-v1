import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/apiAuth'
import { soloDigitos } from '@/lib/asesorias'
import { corsHeaders } from '../asesorias/cors'

export const dynamic = 'force-dynamic'

const INTERESES = ['app', 'mentoria', 'consultoria', 'otro']
const HERRAMIENTAS = ['ganancia', 'precio', 'equilibrio', 'omnicanal', 'diagnostico']

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

// Solo pares clave → número o texto corto, con tope de cantidad: lo escribe un visitante anónimo.
function limpiar(o: unknown, max: number): Record<string, string | number> {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return {}
  const r: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(o).slice(0, max)) {
    if (typeof v === 'number' && Number.isFinite(v)) r[k.slice(0, 40)] = v
    else if (typeof v === 'string') r[k.slice(0, 40)] = v.slice(0, 80)
  }
  return r
}

// Contactos que llegan desde los simuladores y el diagnóstico de www.dizgo.app. Entran a
// crm_leads para verse en el kanban del Centro DIZGO junto con las reservas y WhatsApp.
export async function POST(req: NextRequest) {
  const headers = corsHeaders(req.headers.get('origin'))
  try {
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Solicitud no válida' }, { status: 400, headers })

    // Honeypot: campo invisible en el formulario. Un humano nunca lo llena; un bot casi siempre.
    if (body.website) return NextResponse.json({ ok: true }, { headers })

    const nombre = texto(body.nombre, 120)
    const whatsapp = soloDigitos(texto(body.whatsapp, 40))
    if (nombre.length < 2) return NextResponse.json({ error: 'Escriba su nombre' }, { status: 400, headers })
    if (whatsapp.length < 7 || whatsapp.length > 15) return NextResponse.json({ error: 'Revise su número de WhatsApp' }, { status: 400, headers })
    // Ley 1581 (Colombia): sin autorización expresa no se guarda el dato.
    if (body.acepta !== true) return NextResponse.json({ error: 'Falta la autorización de datos' }, { status: 400, headers })

    const ahora = new Date().toISOString()
    const herramienta = HERRAMIENTAS.includes(body.herramienta) ? body.herramienta : 'web'
    const nota = `[${ahora.slice(0, 10)}] Web, ${herramienta}: ${texto(body.resumen, 400) || 'sin resultado'}`
    const web = {
      herramienta, datos: limpiar(body.datos, 16), utm: limpiar(body.utm, 6),
      pagina: texto(body.pagina, 120), autorizo_datos_en: ahora,
    }

    const supabase = getSupabaseAdmin()
    const { data: previo, error: errBusca } = await supabase.from('crm_leads')
      .select('id, notas, origen_meta').eq('whatsapp', whatsapp).maybeSingle()
    if (errBusca) throw errBusca

    if (previo) {
      // Ya es contacto: se agrega el nuevo resultado sin tocar nombre, etapa ni interés, porque
      // el número lo escribe un visitante y no prueba que sea la misma persona.
      const { error } = await supabase.from('crm_leads').update({
        notas: [previo.notas, nota].filter(Boolean).join('\n').slice(-4000),
        origen_meta: { ...((previo.origen_meta as object | null) || {}), web },
      }).eq('id', previo.id)
      if (error) throw error
    } else {
      const { error } = await supabase.from('crm_leads').insert({
        nombre, whatsapp, pais: texto(body.pais, 60) || null,
        interes: INTERESES.includes(body.interes) ? body.interes : 'otro',
        etapa: 'nuevo', notas: nota, origen_meta: { web }, ultimo_mensaje_at: ahora,
      })
      // 23505: el mismo número entró dos veces a la vez; el contacto ya quedó guardado.
      if (error && error.code !== '23505') throw error
    }
    return NextResponse.json({ ok: true }, { headers })
  } catch (err) {
    console.error('Error guardando contacto web:', err)
    return NextResponse.json({ error: 'No pudimos guardar sus datos. Escríbanos por WhatsApp.' }, { status: 500, headers })
  }
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get('origin')) })
}
