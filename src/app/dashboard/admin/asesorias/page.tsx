'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useTema } from '@/lib/tema'
import { usePermisos } from '@/lib/permisos'
import { SERVICIOS, enlaceGoogleCalendar, type ServicioKey, type EstadoAsesoria } from '@/lib/asesorias'

const WA = '#25D366'

interface Asesoria {
  id: string; codigo: string; servicio: ServicioKey; tema: string | null
  inicio: string; fin: string; duracion_min: number; precio_cop: number | null
  nombre: string; whatsapp: string; email: string | null; pais: string | null; zona_horaria: string | null
  reto: string | null; tiene_cuenta: boolean; metodo_pago: string | null
  estado: EstadoAsesoria; pagado: boolean; enlace_reunion: string | null; notas_internas: string | null
  created_at: string
}

const fechaCO = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota', ...opts })

export default function AsesoriasAdminPage() {
  const { T } = useTema()
  const router = useRouter()
  const supabase = createClient()
  const { perfil, cargando: cargandoPermisos } = usePermisos()
  const [autorizado, setAutorizado] = useState<boolean | null>(null)
  const [vista, setVista] = useState<'proximas' | 'historial'>('proximas')
  const [filtro, setFiltro] = useState<'todas' | EstadoAsesoria>('todas')
  const [lista, setLista] = useState<Asesoria[]>([])
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [abierta, setAbierta] = useState<string | null>(null)
  const [borrador, setBorrador] = useState<{ enlace: string; notas: string }>({ enlace: '', notas: '' })

  const ESTADO_UI: Record<EstadoAsesoria, { l: string; c: string }> = {
    PENDIENTE: { l: '⏳ Pendiente', c: T.yellow },
    CONFIRMADA: { l: '✅ Confirmada', c: T.green },
    REALIZADA: { l: '🏁 Realizada', c: T.blue },
    CANCELADA: { l: '✖ Cancelada', c: T.red },
  }

  useEffect(() => {
    if (cargandoPermisos) return
    if (!perfil) { router.push('/auth/login'); return }
    setAutorizado(perfil.rol === 'superadmin')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cargandoPermisos, perfil])

  const token = useCallback(async () => (await supabase.auth.getSession()).data.session?.access_token, [supabase])

  const cargar = useCallback(async () => {
    setCargando(true); setError('')
    try {
      const res = await fetch(`/api/admin/asesorias?vista=${vista}`, { headers: { Authorization: `Bearer ${await token()}` } })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error cargando asesorías')
      setLista(data.asesorias)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setCargando(false) }
  }, [vista, token])

  useEffect(() => { if (autorizado) cargar() }, [autorizado, cargar])

  async function actualizar(id: string, cambios: Partial<Asesoria>) {
    setError('')
    const res = await fetch('/api/admin/asesorias', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ id, ...cambios }),
    })
    const data = await res.json()
    if (!res.ok) { setError(data.error || 'No se pudo actualizar'); return }
    setLista(l => l.map(a => a.id === id ? data.asesoria : a))
  }

  function mensajeConfirmacion(a: Asesoria) {
    const cuando = fechaCO(a.inicio, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })
    const svc = SERVICIOS[a.servicio]
    const precio = a.precio_cop ? `$${Number(a.precio_cop).toLocaleString('es-CO')} COP` : ''
    let t = `Hola ${a.nombre.split(' ')[0]}! Soy Joan de DIZGO 👋\n\nTe confirmo tu sesión de *${svc?.nombre || a.servicio}* (código ${a.codigo}) para el *${cuando}* (hora Colombia), ${a.duracion_min} min.`
    if (a.enlace_reunion) t += `\n\nEnlace de Teams: ${a.enlace_reunion}`
    if (precio && !a.pagado) t += `\n\nValor: ${precio}. Te comparto los datos de pago por ${a.metodo_pago || 'el medio que prefieras'}.`
    t += `\n\nPara aprovecharla al máximo, ten a mano tus cifras del último mes (ventas, pauta y devoluciones). Si ya usas DIZGO, revisamos todo directo en la app.`
    return `https://wa.me/${a.whatsapp}?text=${encodeURIComponent(t)}`
  }

  const visibles = useMemo(() => lista.filter(a => filtro === 'todas' || a.estado === filtro), [lista, filtro])
  const resumen = useMemo(() => {
    const activas = lista.filter(a => a.estado === 'PENDIENTE' || a.estado === 'CONFIRMADA')
    return {
      pendientes: lista.filter(a => a.estado === 'PENDIENTE').length,
      confirmadas: lista.filter(a => a.estado === 'CONFIRMADA').length,
      porCobrar: activas.filter(a => !a.pagado && a.precio_cop).reduce((s, a) => s + Number(a.precio_cop), 0),
    }
  }, [lista])

  if (autorizado === null) return <div style={{ padding: '40px', color: T.muted, fontSize: '13px' }}>Verificando acceso…</div>
  if (autorizado === false) return <div style={{ padding: '40px', color: T.red, fontSize: '13px' }}>No autorizado — esta sección es solo para superadmin.</div>

  const card: React.CSSProperties = { background: T.card, border: `1px solid ${T.border}`, borderRadius: '12px', padding: '14px 16px' }
  const chip = (on: boolean, c = T.accent): React.CSSProperties => ({ padding: '6px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', border: `1px solid ${on ? c : T.border}`, background: on ? `${c}18` : 'transparent', color: on ? c : T.muted })
  const btn = (c: string): React.CSSProperties => ({ padding: '6px 10px', borderRadius: '7px', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer', border: `1px solid ${c}55`, background: `${c}14`, color: c, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' })
  const inp: React.CSSProperties = { width: '100%', background: T.card2, border: `1px solid ${T.border}`, borderRadius: '8px', padding: '8px 10px', fontSize: '12px', color: T.text, outline: 'none', boxSizing: 'border-box' }

  return (
    <div style={{ padding: '24px', maxWidth: '1100px', color: T.text }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap', marginBottom: '18px' }}>
        <div>
          <h1 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>📅 Asesorías agendadas</h1>
          <p style={{ fontSize: '12.5px', color: T.muted, margin: '4px 0 0' }}>Reservas hechas desde www.dizgo.app#agendar. Horas en hora Colombia.</p>
        </div>
        <button onClick={cargar} style={btn(T.blue)} disabled={cargando}>{cargando ? 'Cargando…' : '↻ Actualizar'}</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: '10px', marginBottom: '16px' }}>
        <div style={card}><div style={{ fontSize: '11px', color: T.muted }}>Por confirmar</div><div style={{ fontSize: '22px', fontWeight: 700, color: T.yellow }}>{resumen.pendientes}</div></div>
        <div style={card}><div style={{ fontSize: '11px', color: T.muted }}>Confirmadas</div><div style={{ fontSize: '22px', fontWeight: 700, color: T.green }}>{resumen.confirmadas}</div></div>
        <div style={card}><div style={{ fontSize: '11px', color: T.muted }}>Por cobrar (activas)</div><div style={{ fontSize: '22px', fontWeight: 700, color: T.accent }}>${resumen.porCobrar.toLocaleString('es-CO')}</div></div>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <span style={chip(vista === 'proximas', T.blue)} onClick={() => setVista('proximas')}>Próximas</span>
        <span style={chip(vista === 'historial', T.blue)} onClick={() => setVista('historial')}>Historial</span>
        <span style={{ width: '1px', background: T.border, margin: '0 4px' }} />
        {(['todas', 'PENDIENTE', 'CONFIRMADA', 'REALIZADA', 'CANCELADA'] as const).map(f => (
          <span key={f} style={chip(filtro === f)} onClick={() => setFiltro(f)}>{f === 'todas' ? 'Todas' : ESTADO_UI[f].l}</span>
        ))}
      </div>

      {error && <div style={{ ...card, borderColor: `${T.red}66`, color: T.red, fontSize: '12.5px', marginBottom: '12px' }}>⚠️ {error}{error.includes('asesorias') && ' — ¿ya ejecutaste supabase-asesorias.sql en Supabase?'}</div>}

      {!cargando && !visibles.length && (
        <div style={{ ...card, textAlign: 'center', color: T.muted, fontSize: '13px', padding: '36px' }}>
          {vista === 'proximas' ? 'No hay asesorías próximas. Cuando alguien reserve en la web, aparece aquí.' : 'Sin asesorías en el historial.'}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {visibles.map(a => {
          const e = ESTADO_UI[a.estado]
          const svc = SERVICIOS[a.servicio]
          const abierto = abierta === a.id
          const gcal = enlaceGoogleCalendar(`DIZGO · ${a.nombre} (${svc?.nombre || a.servicio})`, a.inicio, a.duracion_min,
            `Código ${a.codigo}\nWhatsApp: +${a.whatsapp}${a.email ? `\nEmail: ${a.email}` : ''}\nTema: ${a.tema || '—'}\nReto: ${a.reto || '—'}${a.enlace_reunion ? `\nTeams: ${a.enlace_reunion}` : ''}`)
          return (
            <div key={a.id} style={{ ...card, borderLeft: `3px solid ${e.c}`, opacity: a.estado === 'CANCELADA' ? 0.6 : 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{ minWidth: '220px' }}>
                  <div style={{ fontSize: '11px', color: T.muted, fontFamily: 'var(--font-jetbrains), monospace' }}>{a.codigo}</div>
                  <div style={{ fontSize: '15px', fontWeight: 700, textTransform: 'capitalize' }}>
                    {fechaCO(a.inicio, { weekday: 'short', day: 'numeric', month: 'short' })} · {fechaCO(a.inicio, { hour: 'numeric', minute: '2-digit' })}
                    <span style={{ fontSize: '12px', color: T.muted, fontWeight: 400 }}> · {a.duracion_min} min</span>
                  </div>
                  <div style={{ fontSize: '13px', marginTop: '2px' }}><strong>{a.nombre}</strong> <span style={{ color: T.muted }}>· {a.pais || '—'}{a.tiene_cuenta ? ' · usa DIZGO' : ''}</span></div>
                  <div style={{ fontSize: '12px', color: T.muted, marginTop: '2px' }}>{svc?.nombre || a.servicio}{a.tema ? ` — ${a.tema}` : ''}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: e.c }}>{e.l}</div>
                  <div style={{ fontSize: '12px', color: T.muted, marginTop: '2px' }}>
                    {a.precio_cop ? `$${Number(a.precio_cop).toLocaleString('es-CO')} COP` : 'Cotización'} · {a.metodo_pago || '—'}
                  </div>
                  {a.precio_cop ? (
                    <label style={{ fontSize: '11.5px', color: a.pagado ? T.green : T.muted, cursor: 'pointer', display: 'inline-flex', gap: '5px', alignItems: 'center', marginTop: '4px' }}>
                      <input type="checkbox" checked={a.pagado} onChange={ev => actualizar(a.id, { pagado: ev.target.checked })} /> Pagado
                    </label>
                  ) : null}
                </div>
              </div>

              {a.reto && <div style={{ fontSize: '12.5px', color: T.text, background: T.card2, borderRadius: '8px', padding: '8px 10px', marginTop: '10px' }}>💬 {a.reto}</div>}

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '10px' }}>
                <a href={mensajeConfirmacion(a)} target="_blank" rel="noreferrer" style={btn(WA)}>💬 {a.estado === 'PENDIENTE' ? 'Confirmar por WhatsApp' : 'WhatsApp'}</a>
                <a href={gcal} target="_blank" rel="noreferrer" style={btn(T.blue)}>🗓️ Google Calendar</a>
                {a.email && <a href={`mailto:${a.email}?subject=${encodeURIComponent(`Tu sesión DIZGO ${a.codigo}`)}`} style={btn(T.purple)}>✉️ Correo</a>}
                {a.estado === 'PENDIENTE' && <button style={btn(T.green)} onClick={() => actualizar(a.id, { estado: 'CONFIRMADA' })}>✅ Marcar confirmada</button>}
                {a.estado === 'CONFIRMADA' && <button style={btn(T.blue)} onClick={() => actualizar(a.id, { estado: 'REALIZADA' })}>🏁 Marcar realizada</button>}
                {(a.estado === 'PENDIENTE' || a.estado === 'CONFIRMADA') && (
                  <button style={btn(T.red)} onClick={() => { if (confirm(`¿Cancelar la sesión ${a.codigo} de ${a.nombre}? El horario vuelve a quedar libre en la web.`)) actualizar(a.id, { estado: 'CANCELADA' }) }}>✖ Cancelar</button>
                )}
                {a.estado === 'CANCELADA' && <button style={btn(T.yellow)} onClick={() => actualizar(a.id, { estado: 'PENDIENTE' })}>↺ Reactivar</button>}
                <button style={btn(T.muted)} onClick={() => { setAbierta(abierto ? null : a.id); setBorrador({ enlace: a.enlace_reunion || '', notas: a.notas_internas || '' }) }}>{abierto ? 'Cerrar' : '✏️ Teams y notas'}</button>
              </div>

              {abierto && (
                <div style={{ display: 'grid', gap: '8px', marginTop: '10px' }}>
                  <input style={inp} placeholder="Enlace de la reunión de Microsoft Teams" value={borrador.enlace} onChange={ev => setBorrador(b => ({ ...b, enlace: ev.target.value }))} />
                  <textarea style={{ ...inp, minHeight: '70px' }} placeholder="Notas internas (hallazgos, acuerdos, próximos pasos)" value={borrador.notas} onChange={ev => setBorrador(b => ({ ...b, notas: ev.target.value }))} />
                  <div><button style={btn(T.accent)} onClick={async () => { await actualizar(a.id, { enlace_reunion: borrador.enlace, notas_internas: borrador.notas }); setAbierta(null) }}>💾 Guardar</button></div>
                </div>
              )}
              {!abierto && a.notas_internas && <div style={{ fontSize: '11.5px', color: T.muted, marginTop: '8px' }}>📝 {a.notas_internas}</div>}
              <div style={{ fontSize: '11px', color: T.muted, marginTop: '8px' }}>
                📲 +{a.whatsapp}{a.email ? ` · ✉️ ${a.email}` : ''}{a.zona_horaria && a.zona_horaria !== 'America/Bogota' ? ` · zona del cliente: ${a.zona_horaria}` : ''}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
