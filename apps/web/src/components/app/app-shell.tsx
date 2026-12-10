'use client';

import { ROLE_LABELS, type Role } from '@physio/shared';
import {
  Activity,
  BarChart3,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  CircleUser,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Moon,
  Receipt,
  ScrollText,
  Settings2,
  Search,
  Sun,
  UserCog,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Avatar, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '@/components/ui/primitives';
import { ErrorState, PageSkeleton, Skeleton } from '@/components/ui/feedback';
import { errorMessage } from '@/lib/api';
import { logout, useClinicSettings, useMe, useUnsignedNotes } from '@/lib/queries';
import { cn, setMoneyCurrency } from '@/lib/utils';
import { CommandPalette } from './command-palette';
import { SessionProvider, useSession } from './session';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  roles?: Role[];
  badge?: 'unsigned';
}

// Grouped by the job people come to do: run the day, care for patients, manage money, run the clinic.
const NAV: { section?: string; items: NavItem[] }[] = [
  {
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/schedule', label: 'Schedule', icon: CalendarDays },
    ],
  },
  {
    section: 'Patient care',
    items: [
      { href: '/patients', label: 'Patients', icon: Users },
      { href: '/notes', label: 'Notes to sign', icon: ClipboardList, roles: ['THERAPIST'], badge: 'unsigned' },
      { href: '/exercises', label: 'Exercise library', icon: Dumbbell, roles: ['THERAPIST', 'ADMIN'] },
    ],
  },
  {
    section: 'Finance',
    items: [
      { href: '/billing', label: 'Billing', icon: Receipt, roles: ['ADMIN', 'RECEPTIONIST'] },
      { href: '/reports', label: 'Reports', icon: BarChart3, roles: ['ADMIN'] },
    ],
  },
  {
    section: 'Administration',
    items: [
      { href: '/staff', label: 'Staff', icon: UserCog, roles: ['ADMIN'] },
      { href: '/audit', label: 'Audit log', icon: ScrollText, roles: ['ADMIN'] },
      { href: '/settings', label: 'Clinic settings', icon: Settings2, roles: ['ADMIN'] },
    ],
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const me = useMe();

  if (me.isPending) return <ShellSkeleton />;
  if (me.isError)
    return (
      <div className="grid min-h-screen place-items-center">
        <ErrorState message={errorMessage(me.error)} onRetry={() => me.refetch()} />
      </div>
    );

  return (
    <SessionProvider user={me.data}>
      <Shell>{children}</Shell>
    </SessionProvider>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const pathname = usePathname();
  const currency = useClinicSettings().data?.currency ?? 'USD';
  setMoneyCurrency(currency);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="min-h-screen lg:pl-64">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-fg focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      {/* Sidebar */}
      <aside
        className={cn(
          // Deep-navy rail, the same colour as the sign-in screen. A faint glow at the top gives it depth.
          'no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-nav-border bg-nav text-nav-fg transition-transform lg:translate-x-0',
          'bg-[radial-gradient(360px_300px_at_0%_0%,rgb(99_102_241/0.34),transparent_70%),radial-gradient(320px_320px_at_100%_100%,rgb(139_92_246/0.22),transparent_70%)]',
          mobileOpen ? 'translate-x-0 shadow-lg' : '-translate-x-full',
        )}
        // Close the mobile drawer whenever a link inside it is followed.
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('a')) setMobileOpen(false);
        }}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <Link href="/dashboard" className="flex items-center gap-2.5" aria-label="PhysioCare home">
            <span className="grid size-8.5 place-items-center rounded-[0.625rem] bg-linear-to-br from-[#6d89ff] to-[#7c3aed] text-white shadow-[0_6px_22px_-4px_rgb(139_92_246/0.85)]">
              <Activity className="size-4.5" strokeWidth={2.5} aria-hidden="true" />
            </span>
            <span className="text-[0.9375rem] font-semibold tracking-tight text-white">PhysioCare</span>
          </Link>
          <button
            className="rounded-md p-1.5 text-nav-muted hover:bg-nav-hover hover:text-white lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X className="size-4" />
          </button>
        </div>
        <SidebarNav pathname={pathname} />
        <UserCard />
      </aside>
      {mobileOpen && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden="true" />}

      {/* Top bar */}
      <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border/70 bg-bg/80 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
        <button
          className="-ml-1 rounded-md p-2 text-fg-2 hover:bg-surface-2 lg:hidden"
          onClick={() => setMobileOpen(true)}
          aria-label="Open menu"
        >
          <MenuIcon className="size-5" />
        </button>
        <PageTrail pathname={pathname} />
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => setPaletteOpen(true)}
            className="flex h-10 w-10 items-center justify-center gap-2.5 rounded-[0.625rem] border border-border bg-surface-2/70 text-sm text-muted transition-colors hover:border-border-strong hover:text-fg sm:w-64 sm:justify-start sm:px-3.5"
            aria-label="Search patients"
          >
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <span className="hidden flex-1 text-left sm:inline">Search patients…</span>
            <kbd className="hidden rounded border border-border bg-surface px-1.5 py-0.5 font-sans text-[0.6875rem] sm:inline">Ctrl K</kbd>
          </button>
          <ThemeToggle />
        </div>
      </header>

      <main id="main" className="w-full px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {/* Remount pages when the clinic's currency loads or changes, so every amount re-formats. */}
        <Suspense key={currency} fallback={<PageSkeleton />}>
          {/* Keyed by route so each page eases in. */}
          <div key={pathname} className="animate-rise">
            {children}
          </div>
        </Suspense>
      </main>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}

/** Page title and breadcrumb for the top bar, taken from the menu so the two never disagree. */
const EXTRA_PAGES: Record<string, string> = { '/account': 'My account' };

function detailLabel(pathname: string) {
  if (pathname.endsWith('/new')) return 'New';
  if (pathname.endsWith('/edit')) return 'Edit';
  if (pathname.endsWith('/report')) return 'Progress report';
  return 'Details';
}

function PageTrail({ pathname }: { pathname: string }) {
  let section: string | undefined;
  let item: NavItem | undefined;
  for (const g of NAV) {
    const hit = g.items.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
    if (hit) {
      section = g.section;
      item = hit;
      break;
    }
  }
  const title = item?.label ?? EXTRA_PAGES[pathname];
  if (!title) return null;
  const isDetail = !!item && pathname !== item.href;
  return (
    <div className="hidden min-w-0 items-center gap-3 md:flex">
      <p className="truncate text-[1.0625rem] font-bold tracking-tight text-fg">{title}</p>
      <span className="h-5 w-px bg-border-strong" aria-hidden="true" />
      <nav aria-label="Breadcrumb">
        <ol className="flex items-center gap-1.5 text-[0.8125rem] text-muted">
          <li>
            <Link href="/dashboard" className="font-semibold text-fg-2 hover:text-fg">
              Home
            </Link>
          </li>
          {section && (
            <li className="flex items-center gap-1.5">
              <ChevronRight className="size-3.5" aria-hidden="true" />
              {section}
            </li>
          )}
          <li className="flex items-center gap-1.5">
            <ChevronRight className="size-3.5" aria-hidden="true" />
            {isDetail && item ? (
              <Link href={item.href} className="hover:text-fg">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page">{title}</span>
            )}
          </li>
          {isDetail && (
            <li className="flex items-center gap-1.5">
              <ChevronRight className="size-3.5" aria-hidden="true" />
              <span aria-current="page">{detailLabel(pathname)}</span>
            </li>
          )}
        </ol>
      </nav>
    </div>
  );
}

function SidebarNav({ pathname }: { pathname: string }) {
  const { user, is } = useSession();
  const unsigned = useUnsignedNotes(user.role === 'THERAPIST');

  return (
    <nav className="flex-1 overflow-y-auto px-3 py-2" aria-label="Main">
      {NAV.map((group, gi) => {
        const items = group.items.filter((i) => !i.roles || is(...i.roles));
        if (!items.length) return null;
        return (
          <div key={gi} className="mb-5">
            {group.section && (
              <p className="mb-1.5 px-3 text-[0.6875rem] font-semibold tracking-wider text-nav-muted uppercase">{group.section}</p>
            )}
            <ul className="space-y-0.5">
              {items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const count = item.badge === 'unsigned' ? unsigned.data?.length : undefined;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'relative flex items-center gap-3 rounded-[0.625rem] px-3 py-2 text-sm font-semibold transition-colors',
                        active
                          ? 'bg-linear-to-r from-[#4f6df0]/40 to-[#8b5cf6]/15 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_8px_22px_-10px_rgb(124_92_246/0.9)] before:absolute before:inset-y-2 before:-left-3 before:w-[3px] before:rounded-r-full before:bg-nav-accent before:shadow-[0_0_12px_2px_rgb(125_149_255/0.8)]'
                          : 'text-nav-fg/85 hover:bg-nav-hover hover:text-white',
                      )}
                    >
                      <item.icon className={cn('size-4', active ? 'text-white' : 'text-nav-muted')} aria-hidden="true" />
                      <span className="flex-1">{item.label}</span>
                      {!!count && (
                        <span
                          className="rounded-full bg-amber-400/90 px-1.5 text-[0.6875rem] font-semibold text-amber-950 tabular"
                          aria-label={`${count} unsigned`}
                        >
                          {count}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function UserCard() {
  const { user } = useSession();
  return (
    <div className="border-t border-nav-border p-3">
      <Menu>
        <MenuTrigger className="flex w-full items-center gap-3 rounded-[0.625rem] p-2 text-left transition-colors hover:bg-nav-hover">
          <Avatar name={user.name} color={user.color} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-white">{user.name}</span>
            <span className="block truncate text-xs text-nav-muted">{ROLE_LABELS[user.role]}</span>
          </span>
        </MenuTrigger>
        <MenuContent side="top" align="start" className="w-56">
          <MenuLabel>{user.email}</MenuLabel>
          <MenuSeparator />
          <MenuItem asChild>
            <Link href="/account">
              <CircleUser /> My account
            </Link>
          </MenuItem>
          <MenuItem destructive onSelect={() => void logout()}>
            <LogOut /> Sign out
          </MenuItem>
        </MenuContent>
      </Menu>
    </div>
  );
}

// The theme lives on <html data-theme>, set before paint by the inline script in the root layout.
function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  return () => observer.disconnect();
}

function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribeTheme,
    () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'),
    () => null,
  );
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('pc-theme', next);
  };
  return (
    <button
      onClick={toggle}
      className="grid size-9 place-items-center rounded-lg text-fg-2 hover:bg-surface-2"
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
    >
      {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}

export function ShellSkeleton() {
  return (
    <div className="min-h-screen lg:pl-64" aria-busy="true" aria-label="Loading PhysioCare">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col gap-3 bg-nav p-5 lg:flex">
        <Skeleton className="h-8 w-36" />
        <div className="mt-4 space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      </aside>
      <div className="h-16 border-b border-border" />
      <div className="px-4 py-8 sm:px-6 lg:px-8">
        <PageSkeleton />
      </div>
    </div>
  );
}
