// CORS de las rutas públicas de asesorías: a diferencia de /api/tasas (datos públicos, origen *),
// estas reciben datos personales, así que solo se aceptan peticiones desde la web de DIZGO, sus
// previews de Vercel y localhost para desarrollo.
const PERMITIDOS = [
  /^https:\/\/(www\.)?dizgo\.app$/,
  /^https:\/\/dizgo-home(-[a-z0-9-]+)?\.vercel\.app$/,
  /^http:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
]

export function corsHeaders(origin: string | null): Record<string, string> {
  const ok = origin && PERMITIDOS.some(r => r.test(origin))
  return {
    'Access-Control-Allow-Origin': ok ? origin! : 'https://www.dizgo.app',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  }
}
