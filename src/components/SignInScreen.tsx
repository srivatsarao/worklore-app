import { FormEvent, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  consumePendingOAuthSignIn,
  markPendingOAuthSignIn,
  trackEvent,
} from '../lib/analytics';
import {
  ENABLE_GOOGLE_SIGNIN,
  GENERIC_AUTH_ERROR,
  getFriendlySignInError,
  isAlreadyRegisteredError,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';

interface SignInScreenProps {
  onBack: () => void;
  onSuccess: () => void;
  onBeforeOAuthRedirect?: () => void;
}

export function SignInScreen({
  onBack,
  onSuccess,
  onBeforeOAuthRedirect,
}: SignInScreenProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accountExistsError, setAccountExistsError] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    if (!supabase) {
      setError(
        'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment variables.',
      );
      return;
    }

    setError(null);
    setAccountExistsError(false);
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
        setError(GENERIC_AUTH_ERROR);
        setLoading(false);
      }
    } catch {
      consumePendingOAuthSignIn();
      setError(GENERIC_AUTH_ERROR);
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
    setAccountExistsError(false);
    setInfoMessage(null);
    setLoading(true);

    try {
      if (mode === 'signin') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError) {
          setError(getFriendlySignInError(signInError));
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
          if (isAlreadyRegisteredError(signUpError)) {
            setAccountExistsError(true);
          } else {
            setError(GENERIC_AUTH_ERROR);
          }
          setLoading(false);
          return;
        }
        const alreadyExists =
          Boolean(data.user) &&
          Array.isArray(data.user?.identities) &&
          data.user.identities.length === 0;
        if (alreadyExists) {
          setAccountExistsError(true);
          setLoading(false);
          return;
        }
        if (data.user) {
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
    } catch {
      setError(GENERIC_AUTH_ERROR);
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:px-6 sm:py-16">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#6B5560] transition-colors hover:text-[#2A1A24] cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back</span>
      </button>

      <section className="mt-6 rounded-[16px] border border-[#EADFE3] bg-[#FBF7F4] p-6 sm:p-8 shadow-[0_16px_40px_rgba(42,26,36,0.06)]">
        <h1 className="font-display text-3xl font-semibold text-[#2A1A24]">
          {mode === 'signin' ? 'Sign in to Worklore' : 'Create your account'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#6B5560]">
          Access your saved projects and resume bullets, or start rebuilding a
          new project.
        </p>

        <p className="mt-2 text-xs leading-relaxed text-[#6B5560]">
          Your email is only used to sign you in and keep your projects saved.
          No marketing emails, and it’s never shared.
        </p>

        {!isSupabaseConfigured && (
          <div className="mt-4 rounded-[12px] border border-[#EADFE3] bg-white p-3.5 text-xs leading-relaxed text-[#6B5560]">
            Supabase environment variables (
            <code className="text-[#2A1A24]">VITE_SUPABASE_URL</code> and{' '}
            <code className="text-[#2A1A24]">VITE_SUPABASE_ANON_KEY</code>) are
            not set yet. Any in-progress project stays saved in this browser.
          </div>
        )}

        {ENABLE_GOOGLE_SIGNIN && (
          <>
            <div className="mt-6">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGoogleSignIn()}
                className="inline-flex w-full items-center justify-center gap-2.5 rounded-full border border-[#EADFE3] bg-white px-5 py-3 text-sm font-medium text-[#2A1A24] transition-colors hover:bg-[#F7F2EA] disabled:opacity-50 cursor-pointer"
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
          className={`${ENABLE_GOOGLE_SIGNIN ? '' : 'mt-6 '}space-y-4`}
        >
          <div>
            <label
              htmlFor="page-auth-email"
              className="block text-xs font-medium text-[#2A1A24]"
            >
              Email
            </label>
            <input
              id="page-auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-[10px] border border-[#EADFE3] bg-white px-3.5 py-2.5 text-sm text-[#2A1A24] placeholder:text-[#A8999F] focus:border-[#5B2147]"
            />
          </div>

          <div>
            <label
              htmlFor="page-auth-password"
              className="block text-xs font-medium text-[#2A1A24]"
            >
              Password
            </label>
            <input
              id="page-auth-password"
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                mode === 'signup' ? 'At least 6 characters' : 'Your password'
              }
              className="mt-1.5 w-full rounded-[10px] border border-[#EADFE3] bg-white px-3.5 py-2.5 text-sm text-[#2A1A24] placeholder:text-[#A8999F] focus:border-[#5B2147]"
            />
          </div>

          {accountExistsError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              You already have an account.{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setAccountExistsError(false);
                  setError(null);
                  setInfoMessage(null);
                }}
                className="font-medium text-[#5B2147] underline underline-offset-4 hover:text-[#4A1A3A] cursor-pointer"
              >
                Sign in instead.
              </button>
            </p>
          )}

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
            className="w-full rounded-full bg-[#5B2147] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#4A1A3A] disabled:opacity-50 cursor-pointer"
          >
            {loading
              ? 'Please wait…'
              : mode === 'signin'
                ? 'Sign in'
                : 'Create account'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[#6B5560]">
          {mode === 'signin' ? (
            <>
              New to Worklore?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setAccountExistsError(false);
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
                  setAccountExistsError(false);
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
      </section>
    </main>
  );
}
