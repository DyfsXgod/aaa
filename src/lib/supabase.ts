import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

/**
 * Null when Supabase is not configured. The app degrades gracefully to the
 * existing demo flow, and every auth-aware UI shows a "sign in unavailable"
 * state instead of crashing.
 */
export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey, { auth: { persistSession: true } }) : null

export const isAuthConfigured = supabase !== null
