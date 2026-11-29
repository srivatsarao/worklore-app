import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const ENABLE_GOOGLE_SIGNIN = false;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export const GENERIC_AUTH_ERROR =
  'Something went wrong. Try again in a few minutes.';

export function isAlreadyRegisteredError(err: {
  message?: string;
  code?: string;
}): boolean {
  const code = (err.code ?? '').toLowerCase();
  if (code === 'user_already_exists' || code === 'email_exists') {
    return true;
  }
  const msg = (err.message ?? '').toLowerCase();
  return (
    msg.includes('user already registered') ||
    msg.includes('already registered') ||
    msg.includes('already exists')
  );
}

export function getFriendlySignInError(err: {
  message?: string;
  code?: string;
}): string {
  const code = (err.code ?? '').toLowerCase();
  const msg = (err.message ?? '').toLowerCase();
  if (
    code === 'invalid_credentials' ||
    msg.includes('invalid login credentials')
  ) {
    return 'Incorrect email or password.';
  }
  if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
    return 'Please confirm your email address first, then sign in.';
  }
  return GENERIC_AUTH_ERROR;
}
