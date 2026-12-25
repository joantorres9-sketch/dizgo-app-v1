/** @type {import('next').NextConfig} */
const nextConfig = {
  // Solo la imagen Docker del VPS pide la salida "standalone"; Vercel queda igual.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.supabase.co' },
    ],
  },
}
module.exports = nextConfig
