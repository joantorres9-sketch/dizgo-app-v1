import type { SupabaseClient } from '@supabase/supabase-js'

// Valida el ?code=... de un enlace de correo (recuperar contraseña, confirmar registro).
// Devuelve null si quedó canjeado, o el mensaje de error.
//
// OJO: el cliente de navegador (@supabase/ssr) trae detectSessionInUrl activado -- apenas se
// crea, él mismo canjea el código, guarda la sesión y borra ?code= de la URL. Llamar después a
// exchangeCodeForSession falla SIEMPRE, porque el code_verifier ya se consumió (bug real en
// producción: los logs mostraban /verify y /token en 200 y la pantalla decía "enlace vencido").
//
// `code` se debe leer de la URL ANTES de crear el cliente.
export async function canjearEnlace(supabase: SupabaseClient, code: string): Promise<string | null> {
  const { error } = await supabase.auth.initialize()
  if (error) return error.message

  // El cliente solo borra ?code= cuando su canje salió bien.
  if (!new URLSearchParams(window.location.search).has('code')) return null

  // Sigue en la URL: el cliente no lo intentó (no hay code_verifier, p. ej. otro navegador) o ya
  // estaba inicializado antes de llegar a esta pantalla.
  const { error: errCanje } = await supabase.auth.exchangeCodeForSession(code)
  return errCanje ? errCanje.message : null
}
