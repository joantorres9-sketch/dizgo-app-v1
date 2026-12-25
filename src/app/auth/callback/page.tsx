'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { canjearEnlace } from '@/lib/supabase/canjearEnlace'
import { useTema } from '@/lib/tema'

// Destino del enlace "Confirma tu correo" que Supabase manda tras el registro
// (registro/page.tsx → signUp con emailRedirectTo). Supabase ya validó el token en su
// endpoint /verify y redirige acá con ?code=... (flujo PKCE) o con error_code=... si el
// enlace venció.
//
// Esta pantalla NO entra al dashboard a propósito: el registro crea una solicitud en
// solicitudes_registro con estado 'pendiente' que el equipo DIZGO aprueba a mano, así que
// confirmar el correo no equivale a tener la cuenta activa. Se canjea el código (para que
// Supabase deje el correo como confirmado en este navegador), se cierra la sesión temporal
// que ese canje abre y se manda a la persona a "solicitud en revisión" / login.
export default function CallbackPage() {
  const { T } = useTema()
  // Se lee antes de crear el cliente, que borra ?code= de la URL al canjearlo.
  const [code] = useState(() => typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('code'))
  const supabase = createClient()
  const [verificando, setVerificando] = useState(true)
  const [ok, setOk] = useState(false)
  const [motivo, setMotivo] = useState('')

  useEffect(() => {
    (async () => {
      const query = new URLSearchParams(window.location.search)
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
      const errorDesc = query.get('error_description') || hash.get('error_description')
      if (errorDesc) {
        setMotivo(decodeURIComponent(errorDesc.replace(/\+/g, ' ')))
        setVerificando(false)
        return
      }
      if (!code) { setVerificando(false); return }
      const err = await canjearEnlace(supabase, code)
      if (err) { setMotivo(err); setVerificando(false); return }
      await supabase.auth.signOut()
      setOk(true)
      setVerificando(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const circulo = (color: string, icono: string) => (
    <div style={{ width:'52px', height:'52px', background:`${color}18`, borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 12px' }}>
      <span style={{ fontSize:'24px' }}>{icono}</span>
    </div>
  )
  const boton: React.CSSProperties = { display:'block', width:'100%', boxSizing:'border-box', background: T.accent, border:'none', borderRadius:'9px', padding:'11px', fontSize:'13px', fontWeight:'700', color: T.card, textDecoration:'none' }

  return (
    <div style={{ minHeight:'100vh', background: T.bg, display:'flex', alignItems:'center', justifyContent:'center', padding:'20px', fontFamily:'"DM Sans", system-ui, sans-serif' }}>
      <div style={{ width:'min(360px, calc(100vw - 32px))' }}>
        <div style={{ textAlign:'center', marginBottom:'24px' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/dizgo-icon.png" alt="DIZGO" width={52} height={52} style={{ borderRadius:'14px', margin:'0 auto 12px', display:'block' }} />
          <div style={{ fontWeight:'800', fontSize:'20px', color: T.text }}>d<span style={{ color: T.accent }}>i</span>zgo</div>
        </div>
        <div style={{ background: T.card, border:`1px solid ${T.border}`, borderRadius:'14px', padding:'24px', textAlign:'center' }}>
          {verificando ? (
            <div style={{ padding:'20px 0', color: T.muted, fontSize:'13px' }}>Confirmando tu correo...</div>
          ) : ok ? (
            <>
              {circulo(T.green, '✅')}
              <div style={{ fontSize:'14px', fontWeight:'600', color: T.green, marginBottom:'8px' }}>Correo confirmado</div>
              <div style={{ fontSize:'12px', color: T.muted, lineHeight:1.6, marginBottom:'16px' }}>
                Tu solicitud sigue en revisión: el equipo DIZGO verifica tus documentos y activa tu cuenta en <strong style={{ color: T.text }}>1 a 2 días hábiles</strong>. Te avisaremos por correo.
              </div>
              <Link href="/auth/login" style={boton}>Ir al login</Link>
            </>
          ) : (
            <>
              {circulo(T.red, '⚠️')}
              <div style={{ fontSize:'14px', fontWeight:'600', color: T.red, marginBottom:'8px' }}>No pudimos confirmar tu correo</div>
              <div style={{ fontSize:'12px', color: T.muted, lineHeight:1.6, marginBottom:'16px' }}>
                El enlace venció, ya se usó o se abrió desde otro navegador distinto al del registro. Intenta iniciar sesión; si no puedes, escríbenos y lo resolvemos.
                {motivo && <><br /><span style={{ fontSize:'11px', opacity:0.7 }}>({motivo})</span></>}
              </div>
              <Link href="/auth/login" style={boton}>Ir al login</Link>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
