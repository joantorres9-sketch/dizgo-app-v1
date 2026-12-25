// Supabase entrega como maximo 1.000 filas por consulta, aunque se pida un limit() mayor,
// y corta sin avisar. Esta funcion pide bloques de 1.000 hasta traerlas todas.
//
// La consulta debe llevar un orden que no se repita (terminar en .order('id')); sin eso,
// entre un bloque y otro se pueden repetir o perder filas.

const TAMANO_BLOQUE = 1000

interface Respuesta<T> {
  data: T[] | null
  error: { message: string } | null
}

export async function traerTodo<T>(
  bloque: (desde: number, hasta: number) => PromiseLike<Respuesta<T>>
): Promise<Respuesta<T>> {
  const filas: T[] = []
  for (let desde = 0; ; desde += TAMANO_BLOQUE) {
    const { data, error } = await bloque(desde, desde + TAMANO_BLOQUE - 1)
    // Ante un error no se devuelven datos a medias: darian totales equivocados.
    if (error) return { data: null, error }
    filas.push(...(data ?? []))
    if ((data?.length ?? 0) < TAMANO_BLOQUE) return { data: filas, error: null }
  }
}
