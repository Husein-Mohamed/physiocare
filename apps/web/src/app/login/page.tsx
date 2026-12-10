import { Activity, CalendarCheck2, Check, ClipboardCheck, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

const benefits = [
  { icon: CalendarCheck2, title: 'No double-bookings', text: 'Every booking is checked against clinician and patient calendars.' },
  { icon: ClipboardCheck, title: 'Faster SOAP notes', text: 'Structured notes, pain tracking and locked e-signatures.' },
  { icon: ShieldCheck, title: 'Private by design', text: 'Role-based access with a full audit trail.' },
];

/** Illustrative preview of the app. Sample names only, no real patient data. */
const preview = [
  { time: '09:00', name: 'Grace M.', type: 'Follow-up', status: 'Completed', tone: 'bg-emerald-400/15 text-emerald-200' },
  { time: '10:00', name: 'Lucas M.', type: 'Initial assessment', status: 'In session', tone: 'bg-amber-400/15 text-amber-200' },
  { time: '11:00', name: 'Hana K.', type: 'Follow-up', status: 'Confirmed', tone: 'bg-sky-400/15 text-sky-200' },
];

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Sign-in column */}
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[25rem] animate-rise">
            <h1 className="title-fx text-[2rem] leading-tight font-bold tracking-tight">Sign in to PhysioCare</h1>
            <p className="mt-2 text-[0.9375rem] text-muted">Welcome back. Sign in with your clinic account.</p>
            <div className="mt-8">
              <Suspense>
                <LoginForm />
              </Suspense>
            </div>
          </div>
        </div>
        <p className="text-center text-xs text-muted sm:text-left">© 2026 PhysioCare · Practice management for physiotherapy clinics</p>
      </main>

      {/* Product panel */}
      <aside
        className="relative hidden overflow-hidden bg-[#0d0b26] text-white lg:flex lg:flex-col lg:justify-center lg:p-12 xl:p-16"
        aria-hidden="true"
      >
        {/* Slowly drifting colour. */}
        <div className="pointer-events-none absolute -top-32 -right-24 size-[34rem] animate-drift rounded-full bg-violet-600/50 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-28 size-[32rem] animate-drift rounded-full bg-blue-600/45 blur-3xl [animation-delay:-9s]" />
        <div className="pointer-events-none absolute top-1/2 right-1/4 size-72 animate-drift rounded-full bg-fuchsia-500/25 blur-3xl [animation-delay:-4s]" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'radial-gradient(ellipse at center, #000 30%, transparent 75%)',
          }}
        />

        <div className="stagger relative mx-auto w-full max-w-[33.75rem]">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-blue-100 ring-1 ring-white/15">
            <span className="size-1.5 rounded-full bg-blue-300" /> Built for physiotherapy clinics
          </p>
          <h2 className="mt-5 text-[2.5rem] leading-[1.1] font-semibold tracking-tight text-balance">
            Spend less time on admin, more time with patients.
          </h2>
          <p className="mt-4 max-w-md text-[0.9375rem] leading-relaxed text-blue-50/75">
            Scheduling, clinical notes, home programmes and billing in one calm, focused workspace.
          </p>

          {/* App preview */}
          <div className="relative mt-10">
            <div className="rounded-2xl bg-white/[0.08] p-5 shadow-2xl shadow-violet-950/60 ring-1 ring-white/15 backdrop-blur-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[0.6875rem] font-semibold tracking-wider text-blue-100/70 uppercase">Today</p>
                  <p className="mt-0.5 font-semibold">8 of 12 visits done</p>
                </div>
                <span className="rounded-full bg-blue-300/15 px-2.5 py-1 text-xs font-medium text-blue-100">67%</span>
              </div>
              <div className="mt-3 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-white/10">
                <span className="w-[67%] bg-blue-300" />
                <span className="w-[8%] bg-amber-300" />
              </div>
              <ul className="mt-4 space-y-2">
                {preview.map((row) => (
                  <li key={row.time} className="flex items-center gap-3 rounded-xl bg-white/[0.05] px-3 py-2.5 ring-1 ring-white/10">
                    <span className="w-11 text-sm font-semibold tabular">{row.time}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{row.name}</span>
                      <span className="block truncate text-xs text-blue-50/60">{row.type}</span>
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-medium ${row.tone}`}>{row.status}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Floating pain-trend chip */}
            <div className="absolute -right-4 -bottom-11 flex animate-float items-center gap-3 rounded-xl bg-white px-3.5 py-2.5 text-[#0f1a20] shadow-xl xl:-right-8">
              <svg width="64" height="28" viewBox="0 0 64 28" fill="none">
                <path d="M2 6 C 14 8, 18 12, 26 14 S 42 22, 62 23" stroke="#3454d1" strokeWidth="2" strokeLinecap="round" />
                <circle cx="62" cy="23" r="3" fill="#3454d1" stroke="#fff" strokeWidth="1.5" />
              </svg>
              <div>
                <p className="text-[0.6875rem] font-medium text-[#5d6d77]">Pain trend</p>
                <p className="text-sm font-semibold">7/10 → 2/10</p>
              </div>
            </div>
          </div>

          <ul className="mt-14 grid gap-5 xl:grid-cols-3">
            {benefits.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <span className="grid size-8 place-items-center rounded-lg bg-white/10 ring-1 ring-white/15">
                  <Icon className="size-4 text-blue-100" />
                </span>
                <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold">
                  <Check className="size-3.5 text-blue-300" /> {title}
                </p>
                <p className="mt-1 text-[0.8125rem] leading-relaxed text-blue-50/65">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-fg shadow-sm">
        <Activity className="size-5" strokeWidth={2.5} aria-hidden="true" />
      </span>
      <span className="text-[1.0625rem] font-semibold tracking-tight">PhysioCare</span>
    </div>
  );
}
