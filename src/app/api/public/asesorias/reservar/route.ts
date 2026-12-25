import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/apiAuth'
import {
  SERVICIOS, TEMAS, DIAS_HORIZONTE, ESTADOS_ACTIVOS, cupoDisponible, formatoColombia,
  enlaceGoogleCalendar, precioEnCop, soloDigitos, type ServicioKey,
} from '@/lib/asesorias'
import { obtenerTasas } from '@/lib/tasasServidor'
import { corsHeaders } from '../cors'

export const dynamic = 'force-dynamic'

const WA_JOAN = '573206348574'
const METODOS_PAGO = ['Bancolombia', 'Nequi', 'Stripe', 'Por definir']

function esc(s: string) {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

function generarCodigo() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let c = ''
  for (let i = 0; i < 5; i++) c += chars[Math.floor(Math.random() * chars.length)]
  return `DZ-${c}`
}

async function enviarCorreo(to: string, subject: string, html: string) {
  if (!process.env.RESEND_API_KEY) return
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
      body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev', to, subject, html }),
    })
  } catch (e) { console.error('No se pudo enviar correo de asesoría:', e) }
}

// Reserva pública de una asesoría. El cupo se re-valida aquí contra la base (no contra lo que vio
// el navegador) y el índice único asesorias_inicio_activo_uq cierra la carrera entre dos
// personas que reservan el mismo horario al mismo tiempo.
export async function POST(req: NextRequest) {
  const headers = corsHeaders(req.headers.get('origin'))
  try {
    const body = await req.json()
    const {
      servicio, tema, inicio, nombre, whatsapp, email, pais, zona_horaria, reto,
      tiene_cuenta, metodo_pago, website,
    } = body || {}

    // Honeypot: campo invisible en el formulario. Un humano nunca lo llena; un bot casi siempre.
    if (website) return NextResponse.json({ ok: true, codigo: 'DZ-OK' }, { headers })

    const svc = SERVICIOS[servicio as ServicioKey]
    if (!svc) return NextResponse.json({ error: 'Servicio no válido' }, { status: 400, headers })
    const nom = String(nombre || '').trim().slice(0, 120)
    const wa = soloDigitos(String(whatsapp || ''))
    const mail = String(email || '').trim().slice(0, 160)
    if (nom.length < 2) return NextResponse.json({ error: 'Escribe tu nombre' }, { status: 400, headers })
    if (wa.length < 7 || wa.length > 15) return NextResponse.json({ error: 'Revisa tu número de WhatsApp (con indicativo de país)' }, { status: 400, headers })
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return NextResponse.json({ error: 'Revisa tu correo' }, { status: 400, headers })
    if (!inicio || isNaN(Date.parse(inicio))) return NextResponse.json({ error: 'Elige una fecha y hora' }, { status: 400, headers })
    const temaOk = TEMAS.find(t => t.key === tema)
    const pago = METODOS_PAGO.includes(metodo_pago) ? metodo_pago : 'Por definir'

    const supabase = getSupabaseAdmin()
    const hasta = new Date(Date.now() + (DIAS_HORIZONTE + 2) * 86400000).toISOString()
    const { data: activas, error: errOc } = await supabase.from('asesorias')
      .select('inicio, fin').in('estado', ESTADOS_ACTIVOS as unknown as string[])
      .gte('fin', new Date().toISOString()).lte('inicio', hasta)
    if (errOc) throw errOc
    const ocupados = (activas || []).map(r => ({ inicio: new Date(r.inicio), fin: new Date(r.fin) }))
    if (!cupoDisponible(svc.key, inicio, ocupados)) {
      return NextResponse.json({ error: 'Ese horario acaba de ocuparse. Elige otro, por favor.', codigo_error: 'OCUPADO' }, { status: 409, headers })
    }

    const ini = new Date(inicio)
    const fin = new Date(ini.getTime() + svc.duracionMin * 60000)
    // El precio es fijo en dólares; se guarda el equivalente en pesos con la tasa del día de la reserva.
    let precioCop: number | null = null
    if (svc.precioUsd) {
      const tasas = await obtenerTasas().catch(() => null)
      precioCop = precioEnCop(svc.precioUsd, tasas?.rates.COP)
    }
    const fila = {
      servicio: svc.key, tema: temaOk?.label || null,
      inicio: ini.toISOString(), fin: fin.toISOString(), duracion_min: svc.duracionMin, precio_cop: precioCop,
      nombre: nom, whatsapp: wa, email: mail || null,
      pais: String(pais || '').slice(0, 60) || null, zona_horaria: String(zona_horaria || '').slice(0, 60) || null,
      reto: String(reto || '').trim().slice(0, 1500) || null,
      tiene_cuenta: !!tiene_cuenta, metodo_pago: pago, origen: 'web',
    }

    let codigo = ''
    for (let intento = 0; intento < 3; intento++) {
      codigo = generarCodigo()
      const { error } = await supabase.from('asesorias').insert({ ...fila, codigo })
      if (!error) break
      if (error.code === '23505' && error.message.includes('inicio')) {
        return NextResponse.json({ error: 'Ese horario acaba de ocuparse. Elige otro, por favor.', codigo_error: 'OCUPADO' }, { status: 409, headers })
      }
      if (error.code !== '23505' || intento === 2) throw error // colisión de código: reintenta con otro
    }

    // El lead entra también al CRM interno (Centro DIZGO) para que aparezca en el kanban de ventas.
    // Best-effort: si falla, la reserva ya quedó guardada y eso es lo importante.
    try {
      const { data: lead } = await supabase.from('crm_leads').select('id, etapa').eq('whatsapp', wa).maybeSingle()
      if (lead) {
        if (['nuevo', 'conversando'].includes(lead.etapa)) await supabase.from('crm_leads').update({ etapa: 'calificado' }).eq('id', lead.id)
      } else {
        await supabase.from('crm_leads').insert({ nombre: nom, whatsapp: wa, email: mail || null, pais: fila.pais, interes: svc.interesCrm, etapa: 'calificado', ultimo_mensaje_at: new Date().toISOString() })
      }
    } catch (e) { console.error('No se pudo registrar la asesoría en el CRM:', e) }

    const cuando = formatoColombia(ini.toISOString())
    const precioTxt = precioCop ? `USD ${svc.precioUsd} ($${precioCop.toLocaleString('es-CO')} COP)` : 'Cotización'
    const detalleCal = `Sesión DIZGO con Joan Torres (${svc.nombre}). Código ${codigo}. El enlace de Microsoft Teams llega por WhatsApp al confirmar.`
    const gcal = enlaceGoogleCalendar(`DIZGO · ${svc.nombre}`, ini.toISOString(), svc.duracionMin, detalleCal)

    await enviarCorreo(
      process.env.ASESORIAS_NOTIFICAR_EMAIL || 'joantorres9@gmail.com',
      `📅 Nueva asesoría ${codigo}: ${svc.nombre} — ${cuando}`,
      `<p><strong>${esc(nom)}</strong> reservó <strong>${esc(svc.nombre)}</strong>.</p>
<p>🗓️ ${esc(cuando)} (hora Colombia) · ${svc.duracionMin} min · ${esc(precioTxt)}</p>
<p>📲 <a href="https://wa.me/${wa}">+${wa}</a>${mail ? ` · ✉️ ${esc(mail)}` : ''}${fila.pais ? ` · ${esc(fila.pais)}` : ''}</p>
<p>🎯 Tema: ${esc(fila.tema || '—')}<br/>💬 Reto: ${esc(fila.reto || '—')}<br/>💳 Pago: ${esc(pago)} · ${fila.tiene_cuenta ? 'Ya usa DIZGO' : 'Aún no usa DIZGO'}</p>
<p><a href="https://app.dizgo.app/dashboard/admin/asesorias">Confirmar en el panel →</a></p>`,
    )
    if (mail) {
      await enviarCorreo(mail, `Recibimos tu reserva ${codigo} — DIZGO`,
        `<p>Hola ${esc(nom)},</p>
<p>Recibimos tu solicitud de <strong>${esc(svc.nombre)}</strong> para el <strong>${esc(cuando)}</strong> (hora Colombia).</p>
<p>Joan te escribe por WhatsApp en menos de 24 horas para confirmar el horario, el pago (${esc(pago)}) y enviarte el enlace de Microsoft Teams.</p>
<p><a href="${gcal}">Agregar a Google Calendar</a></p>
<p>Tu código de reserva: <strong>${codigo}</strong></p>
<p>— Equipo DIZGO · www.dizgo.app</p>`)
    }

    const textoWa = `Hola Joan! Acabo de reservar en DIZGO 📅\n\nCódigo: ${codigo}\nServicio: ${svc.nombre}\nFecha: ${cuando} (hora Colombia)\nNombre: ${nom}${fila.tema ? `\nTema: ${fila.tema}` : ''}\nPago: ${pago}\n\n¿Me confirmas, por favor?`

    return NextResponse.json({
      ok: true, codigo, inicio: ini.toISOString(), fin: fin.toISOString(),
      servicio: svc.nombre, duracionMin: svc.duracionMin, cuando_colombia: cuando,
      google_calendar: gcal, whatsapp_url: `https://wa.me/${WA_JOAN}?text=${encodeURIComponent(textoWa)}`,
    }, { headers })
  } catch (err) {
    console.error('Error reservando asesoría:', err)
    return NextResponse.json({ error: 'No pudimos guardar tu reserva. Escríbenos por WhatsApp y la agendamos.' }, { status: 500, headers })
  }
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get('origin')) })
}
