import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';

const resetSchema = z
  .object({
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string().min(6, 'Confirm your password'),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ResetValues = z.infer<typeof resetSchema>;

export function ResetPasswordPage() {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
  });

  const onSubmit = async (values: ResetValues) => {
    setErrorMsg(null);
    const { error } = await supabase.auth.updateUser({ password: values.password });
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setDone(true);
    setTimeout(() => navigate('/malls', { replace: true }), 1200);
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-bg px-4 py-8 text-text">
      <div className="rounded-[20px] border border-border bg-surface p-6">
        <h1 className="text-[22px] font-semibold tracking-tight">Set a new password</h1>
        <p className="mt-1 text-[15px] text-muted">
          Choose a new password for your MallMate account.
        </p>

        {done ? (
          <div role="status" className="mt-4 rounded-[12px] border border-primary bg-bg p-3 text-[15px] text-primary">
            Password updated. Redirecting to malls...
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
            <div>
              <label htmlFor="new-password" className="block text-[13px] font-medium text-muted">
                New password
              </label>
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                {...register('password')}
                className="mt-1 min-h-[44px] w-full rounded-[12px] border border-border bg-bg px-3 text-[15px]"
              />
              {errors.password && (
                <p className="mt-1 text-[13px] text-danger">{errors.password.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="confirm-password" className="block text-[13px] font-medium text-muted">
                Confirm password
              </label>
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                {...register('confirmPassword')}
                className="mt-1 min-h-[44px] w-full rounded-[12px] border border-border bg-bg px-3 text-[15px]"
              />
              {errors.confirmPassword && (
                <p className="mt-1 text-[13px] text-danger">{errors.confirmPassword.message}</p>
              )}
            </div>

            {errorMsg && (
              <div role="alert" className="rounded-[12px] border border-danger bg-bg p-3 text-[13px] text-danger">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex min-h-[48px] w-full items-center justify-center rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg disabled:opacity-60"
            >
              {isSubmitting ? 'Updating...' : 'Update password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
