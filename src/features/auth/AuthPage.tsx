import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/features/auth/authStore';

const authSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  fullName: z.string().max(120).optional(),
});

type AuthFormValues = z.infer<typeof authSchema>;

export function AuthPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [serverError, setServerError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const continueAsGuest = useAuthStore((s) => s.continueAsGuest);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<AuthFormValues>({
    resolver: zodResolver(authSchema),
    defaultValues: { email: '', password: '', fullName: '' },
  });

  const onSubmit = async (values: AuthFormValues) => {
    setServerError(null);
    setInfoMessage(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: values.email,
          password: values.password,
        });
        if (error) throw error;
        navigate('/malls', { replace: true });
      } else {
        const { error } = await supabase.auth.signUp({
          email: values.email,
          password: values.password,
          options: {
            data: { full_name: values.fullName || '' },
            emailRedirectTo: `${window.location.origin}/malls`,
          },
        });
        if (error) throw error;
        setInfoMessage('Check your email to confirm your account, or sign in if confirmation is disabled.');
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setServerError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/malls` },
    });
    if (error) setServerError(error.message);
  };

  const handleForgotPassword = async () => {
    setServerError(null);
    setInfoMessage(null);
    const email = getValues('email');
    if (!email) {
      setServerError('Enter your email address above first.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setInfoMessage('Password reset link sent to your email.');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not send reset email');
    } finally {
      setBusy(false);
    }
  };

  const handleGuest = () => {
    continueAsGuest();
    navigate('/malls', { replace: true });
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-bg px-4 py-8 text-text">
      <div className="rounded-[20px] border border-border bg-surface p-6">
        <h1 className="text-[22px] font-semibold tracking-tight">
          {mode === 'signin' ? 'Sign in to MallMate' : 'Create your account'}
        </h1>
        <p className="mt-1 text-[15px] text-muted">
          Sync your saved parking across devices, or continue as a guest.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-[12px] border border-border bg-bg p-1">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setServerError(null);
            }}
            className={`min-h-[44px] rounded-[8px] text-[15px] font-medium transition-colors duration-150 ${
              mode === 'signin' ? 'bg-surface text-text border border-border' : 'text-muted'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setServerError(null);
            }}
            className={`min-h-[44px] rounded-[8px] text-[15px] font-medium transition-colors duration-150 ${
              mode === 'signup' ? 'bg-surface text-text border border-border' : 'text-muted'
            }`}
          >
            Create account
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
          {mode === 'signup' && (
            <div>
              <label htmlFor="fullName" className="block text-[13px] font-medium text-muted">
                Name (optional)
              </label>
              <input
                id="fullName"
                type="text"
                autoComplete="name"
                {...register('fullName')}
                className="mt-1 min-h-[44px] w-full rounded-[12px] border border-border bg-bg px-3 text-[15px] text-text"
              />
            </div>
          )}

          <div>
            <label htmlFor="email" className="block text-[13px] font-medium text-muted">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              {...register('email')}
              className="mt-1 min-h-[44px] w-full rounded-[12px] border border-border bg-bg px-3 text-[15px] text-text"
            />
            {errors.email && (
              <p className="mt-1 text-[13px] text-danger">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="block text-[13px] font-medium text-muted">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              {...register('password')}
              className="mt-1 min-h-[44px] w-full rounded-[12px] border border-border bg-bg px-3 text-[15px] text-text"
            />
            {errors.password && (
              <p className="mt-1 text-[13px] text-danger">{errors.password.message}</p>
            )}
          </div>

          {serverError && (
            <div role="alert" className="rounded-[12px] border border-danger bg-bg p-3 text-[13px] text-danger">
              {serverError}
            </div>
          )}

          {infoMessage && (
            <div role="status" className="rounded-[12px] border border-primary bg-bg p-3 text-[13px] text-primary">
              {infoMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex min-h-[48px] w-full items-center justify-center rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg disabled:opacity-60"
          >
            {busy ? 'Please wait...' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        {mode === 'signin' && (
          <button
            type="button"
            onClick={handleForgotPassword}
            className="mt-2 min-h-[44px] w-full text-center text-[13px] font-medium text-muted hover:text-text"
          >
            Forgot password?
          </button>
        )}

        <div className="my-4 flex items-center gap-3 text-[13px] text-muted">
          <span className="h-px flex-1 bg-border" />
          <span>or</span>
          <span className="h-px flex-1 bg-border" />
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={handleGoogle}
            className="flex min-h-[48px] w-full items-center justify-center rounded-[12px] border border-border bg-surface px-4 text-[15px] font-medium text-text hover:bg-bg"
          >
            Continue with Google
          </button>
          <button
            type="button"
            onClick={handleGuest}
            className="flex min-h-[48px] w-full items-center justify-center rounded-[12px] border border-border bg-bg px-4 text-[15px] font-medium text-muted hover:text-text"
          >
            Continue as guest (device-only parking)
          </button>
        </div>
      </div>
    </div>
  );
}
