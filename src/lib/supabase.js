import { createClient } from '@supabase/supabase-js'

const url  = import.meta.env.VITE_SUPABASE_URL
const key  = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || url.includes('YOUR_PROJECT')) {
  console.warn('⚠️  Add your Supabase keys to .env — see .env.example')
}

export const supabase = createClient(url || 'https://placeholder.supabase.co', key || 'placeholder')
