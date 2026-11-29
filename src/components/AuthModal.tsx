import { FormEvent, useState } from 'react';
import { X } from 'lucide-react';
import {
  consumePendingOAuthSignIn,
  markPendingOAuthSignIn,
  trackEvent,
} from '../lib/analytics';
import {
  ENABLE_GOOGLE_SIGNIN,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';

interface AuthModalProps {
  open: boolean;
  reason?: 'save_project' | 'header';
  onClose: () => void;
  onSuccess: () => void;
  onBeforeOAuthRedirect?: () => void;
}

export function AuthModal({
  open,
  reason = 'header',
  onClose,
  onSuccess,
  onBeforeOAuthRedirect,
}: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    if (!supabase) {
      setError(
        'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment variables.',
      );
      return;
    }

    setError(null);
    setInfoMessage(null);
    setLoading(true);

    try {
      onBeforeOAuthRedirect?.();
      markPendingOAuthSignIn('google');
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (oauthError) {
        consumePendingOAuthSignIn();
        setError(oauthError.message);
        setLoading(false);
      }
    } catch (err) {
      consumePendingOAuthSignIn();
      setError(
        err instanceof Error ? err.message : 'Could not start Google sign-in.',
      );
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setError(
        'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment variables.',
      );
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email and password.');
      return;
    }

    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError(null);
    setInfoMessage(null);
    setLoading(true);

    try {
      if (mode === 'signin') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError) {
          setError(signInError.message);
          setLoading(false);
          return;
        }
        setLoading(false);
        onSuccess();
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
          },
        });
        if (signUpError) {
          setError(signUpError.message);
          setLoading(false);
          return;
        }
        const isNewUser =
          Boolean(data.user) &&
          (!data.user?.identities || data.user.identities.length > 0);
        if (isNewUser) {
          trackEvent('signup_completed', { method: 'email' });
        }
        if (data.session) {
          setLoading(false);
          onSuccess();
        } else {
          setLoading(false);
          setInfoMessage(
            'Check your email to confirm your account, then sign in here.',
          );
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Something went wrong signing in.',
      );
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1A24]/35 p-4 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-md rounded-[12px] border border-[#EADFE3] bg-white p-6 sm:p-7 shadow-[0_20px_50px_rgba(42,26,36,0.16)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign-in dialog"
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#6B5560] transition-colors hover:bg-[#FBF7F4] hover:text-[#2A1A24] cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <h2
          id="auth-modal-title"
          className="font-display text-2xl font-medium text-[#2A1A24]"
        >
          {mode === 'signin' ? 'Sign in to Worklore' : 'Create your account'}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[#6B5560]">
          {reason === 'save_project'
            ? 'Save this project so you can come back to your answers and bullets anytime.'
            : 'Access your saved projects and resume bullets.'}
        </p>

        {!isSupabaseConfigured && (
          <div className="mt-4 rounded-[10px] border border-[#EADFE3] bg-[#FBF7F4] p-3.5 text-xs leading-relaxed text-[#6B5560]">
            Supabase environment variables (<code className="text-[#2A1A24]">VITE_SUPABASE_URL</code>{' '}
            and <code className="text-[#2A1A24]">VITE_SUPABASE_ANON_KEY</code>) are not
            set yet. Your current project stays safely saved in this browser.
          </div>
        )}

        {ENABLE_GOOGLE_SIGNIN && (
          <>
            <div className="mt-5">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGoogleSignIn()}
                className="inline-flex w-full items-center justify-center gap-2.5 rounded-[10px] border border-[#EADFE3] bg-white px-4 py-2.5 text-sm font-medium text-[#2A1A24] transition-colors hover:bg-[#FBF7F4] disabled:opacity-50 cursor-pointer"
              >
                <svg
                  className="h-4 w-4 text-[#2A1A24]"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>Sign in with Google</span>
              </button>
            </div>

            <div className="my-5 flex items-center gap-3 text-xs text-[#6B5560]">
              <div className="h-px flex-1 bg-[#EADFE3]" />
              <span>or with email</span>
              <div className="h-px flex-1 bg-[#EADFE3]" />
            </div>
          </>
        )}

        <form
          onSubmit={(e) => void handleEmailSubmit(e)}
          className={`${ENABLE_GOOGLE_SIGNIN ? '' : 'mt-5 '}space-y-4`}
        >
          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-medium text-[#2A1A24]"
            >
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-[10px] border border-[#EADFE3] bg-[#FBF7F4]/50 px-3.5 py-2.5 text-sm text-[#2A1A24] placeholder:text-[#A8999F] focus:border-[#5B2147] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-[#2A1A24]"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
              className="mt-1.5 w-full rounded-[10px] border border-[#EADFE3] bg-[#FBF7F4]/50 px-3.5 py-2.5 text-sm text-[#2A1A24] placeholder:text-[#A8999F] focus:border-[#5B2147] focus:bg-white"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {error}
            </p>
          )}

          {infoMessage && (
            <p role="status" className="text-xs font-medium text-[#5B2147]">
              {infoMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#5B2147] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#4A1A3A] disabled:opacity-50 cursor-pointer"
          >
            {loading
              ? 'Please wait…'
              : mode === 'signin'
                ? 'Sign in'
                : 'Create account'}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-[#6B5560]">
          {mode === 'signin' ? (
            <>
              New to Worklore?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                  setInfoMessage(null);
                }}
                className="font-medium text-[#5B2147] underline underline-offset-4 hover:text-[#4A1A3A] cursor-pointer"
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                  setInfoMessage(null);
                }}
                className="font-medium text-[#5B2147] underline underline-offset-4 hover:text-[#4A1A3A] cursor-pointer"
              >
                Sign in
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
