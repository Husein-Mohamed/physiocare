'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '@physio/shared';
import {
  AlertCircle,
  ArrowRight,
  ArrowUp,
  Eye,
  EyeOff,
  HeartPulse,
  Info,
  Lock,
  Mail,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

/** Seeded demo users (see apps/api/prisma/seed.ts). Shown only when NEXT_PUBLIC_DEMO_LOGINS=true. */
const DEMO_PASSWORD = 'Physio2026!';
const DEMO = [
  { email: 'admin@physiocare.dev', name: 'Leila Mansour', role: 'Administrator', icon: ShieldCheck, hint: 'Everything' },
  { email: 'amina@physiocare.dev', name: 'Amina Yusuf', role: 'Physiotherapist', icon: Stethoscope, hint: 'Clinical notes' },
  { email: 'frontdesk@physiocare.dev', name: 'Omar Farouk', role: 'Front desk', icon: UserRound, hint: 'Booking & billing' },
];
const SHOW_DEMO = process.env.NEXT_PUBLIC_DEMO_LOGINS === 'true';

export function LoginForm() {
  const params = useSearchParams();
  const ids = { email: useId(), password: useId(), help: useId(), caps: useId() };
  const [error, setError] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [demoPending, setDemoPending] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await api('/auth/login', { method: 'POST', body: values });
      const next = params.get('next');
      // Only allow same-origin relative redirects. Browsers read "//x" and "/\x" as another site.
      window.location.assign(next && /^\/(?![/\\])/.test(next) ? next : '/dashboard');
    } catch (e) {
      setError(errorMessage(e));
      setDemoPending(null);
    }
  });

  // A server error describes the last attempt only; drop it as soon as the user edits.
  const clearError = { onChange: () => error && setError(null) };
  const checkCaps = (e: React.KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState('CapsLock'));
  const busy = isSubmitting || !!demoPending;

  return (
    <>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-3 text-sm text-danger"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-medium">{error}</p>
              {/incorrect/i.test(error) && (
                <p className="mt-0.5 text-danger/85">Check for typos, or use &ldquo;Forgot password?&rdquo; below.</p>
              )}
            </div>
          </div>
        )}

        <div>
          <label htmlFor={ids.email} className="mb-1.5 block text-sm font-medium text-fg-2">
            Work email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              id={ids.email}
              type="email"
              inputMode="email"
              autoComplete="username"
              autoFocus
              spellCheck={false}
              placeholder="name@clinic.com"
              aria-invalid={!!errors.email || undefined}
              aria-describedby={errors.email ? `${ids.email}-err` : undefined}
              className={inputClass(!!errors.email)}
              {...register('email', clearError)}
            />
          </div>
          {errors.email && (
            <p id={`${ids.email}-err`} className="mt-1.5 text-[0.8125rem] text-danger">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor={ids.password} className="text-sm font-medium text-fg-2">
              Password
            </label>
            <button
              type="button"
              onClick={() => setHelpOpen((o) => !o)}
              aria-expanded={helpOpen}
              aria-controls={ids.help}
              className="rounded text-[0.8125rem] font-medium text-primary-ink hover:underline"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              id={ids.password}
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              aria-invalid={!!errors.password || undefined}
              aria-describedby={[errors.password && `${ids.password}-err`, capsLock && ids.caps].filter(Boolean).join(' ') || undefined}
              onKeyDown={checkCaps}
              onKeyUp={checkCaps}
              className={cn(inputClass(!!errors.password), 'pr-11')}
              {...register('password', clearError)}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-fg"
              aria-label={show ? 'Hide password' : 'Show password'}
              aria-pressed={show}
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {errors.password && (
            <p id={`${ids.password}-err`} className="mt-1.5 text-[0.8125rem] text-danger">
              {errors.password.message}
            </p>
          )}
          {capsLock && (
            <p id={ids.caps} className="mt-1.5 flex items-center gap-1.5 text-[0.8125rem] font-medium text-warning">
              <ArrowUp className="size-3.5" aria-hidden="true" /> Caps Lock is on
            </p>
          )}
          {helpOpen && (
            <div id={ids.help} className="mt-3 flex gap-2.5 rounded-xl bg-info-soft px-3.5 py-3 text-[0.8125rem] text-fg-2">
              <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
              <p>
                For security, passwords are reset by your clinic&rsquo;s administrator. Ask them to open <strong>Staff</strong>, choose your
                name and select <strong>Reset password</strong>. You&rsquo;ll get a temporary password to sign in with.
              </p>
            </div>
          )}
        </div>

        <Button type="submit" size="lg" className="h-11 w-full text-[0.9375rem]" loading={isSubmitting && !demoPending}>
          Sign in <ArrowRight />
        </Button>
      </form>

      {SHOW_DEMO && (
        <section className="mt-9" aria-labelledby="demo-heading">
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
            <h2 id="demo-heading" className="text-xs font-medium text-muted">
              Or explore with a demo account
            </h2>
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
          </div>
          <ul className="mt-4 grid gap-2.5 sm:grid-cols-3">
            {DEMO.map((d) => (
              <li key={d.email}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setError(null);
                    setDemoPending(d.email);
                    setValue('email', d.email, { shouldValidate: true });
                    setValue('password', DEMO_PASSWORD, { shouldValidate: true });
                    void onSubmit();
                  }}
                  aria-label={`Sign in as ${d.name}, ${d.role}`}
                  className={cn(
                    // A row on phones, a small card from sm up.
                    'group flex h-full w-full min-w-0 items-center gap-3 rounded-xl border border-border bg-surface p-3 text-left shadow-sm transition-all sm:flex-col sm:items-start sm:gap-0',
                    'hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md disabled:pointer-events-none disabled:opacity-60',
                    demoPending === d.email && 'border-primary opacity-100!',
                  )}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-soft-fg">
                    {demoPending === d.email ? (
                      <span
                        className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                        aria-hidden="true"
                      />
                    ) : (
                      <d.icon className="size-4" aria-hidden="true" />
                    )}
                  </span>
                  <span className="min-w-0 sm:mt-2.5">
                    <span className="block truncate text-[0.8125rem] leading-tight font-semibold">{d.role}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted">{d.hint}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-center text-xs text-muted">
            Sample data only · password <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-fg-2">{DEMO_PASSWORD}</code>
          </p>
        </section>
      )}

      <p className="mt-10 flex items-center justify-center gap-1.5 text-xs text-muted">
        <HeartPulse className="size-3.5" aria-hidden="true" />
        Every view of a patient record is logged for privacy.
      </p>
    </>
  );
}

const inputClass = (invalid: boolean) =>
  cn(
    'h-11 w-full rounded-xl border bg-surface pr-3.5 pl-10 text-[0.9375rem] text-fg shadow-sm transition-[border-color,box-shadow] outline-none placeholder:text-muted/70',
    'focus:border-primary focus:ring-4 focus:ring-ring',
    invalid ? 'border-danger focus:border-danger focus:ring-danger/20' : 'border-border-strong hover:border-muted/60',
  );
