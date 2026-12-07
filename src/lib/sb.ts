import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configurado = Boolean(url && key)

export const sb = createClient(url || 'https://sin-configurar.supabase.co', key || 'sin-configurar', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
})

/** Mensaje legible de un error de Supabase */
export function msgError(e: unknown): string {
  const m = (e as { message?: string })?.message || String(e)
  if (/Invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.'
  if (/Email not confirmed/i.test(m)) return 'Confirma tu correo antes de entrar (revisa tu bandeja).'
  if (/User already registered/i.test(m)) return 'Ese correo ya tiene una cuenta. Usa “Entrar”.'
  if (/Password should be at least/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.'
  if (/clientes_nombre_unico/i.test(m)) return 'Ese cliente ya existe; búscalo en la lista.'
  if (/row-level security/i.test(m)) return 'No tienes permiso para esta acción.'
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sin conexión. Revisa tu señal e inténtalo de nuevo.'
  return m
}
