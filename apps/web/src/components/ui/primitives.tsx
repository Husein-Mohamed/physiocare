'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { ChevronLeft, Search, X } from 'lucide-react';
import Link from 'next/link';
import { Dialog as RDialog, DropdownMenu, Tabs as RTabs } from 'radix-ui';
import type { ComponentProps, HTMLAttributes, ReactNode } from 'react';
import { cn, initials } from '@/lib/utils';
import { Input } from './form';

/* ── Card ─────────────────────────────────────────────────────────────── */

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('card-fx rounded-2xl border border-border/80 bg-surface shadow-sm', className)} {...props} />;
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-4 border-b border-border px-5 py-4.5', className)}>
      <div className="min-w-0">
        <h2 className="font-bold text-fg">{title}</h2>
        {description && <p className="mt-0.5 text-[0.8125rem] text-muted">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

/* ── Badge ────────────────────────────────────────────────────────────── */

export const badgeVariants = cva('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', {
  variants: {
    tone: {
      // A tinted hairline in the badge's own hue keeps soft fills crisp on white and dark surfaces.
      neutral: 'bg-surface-2 text-fg-2 ring-1 ring-border-strong/60 ring-inset',
      primary: 'bg-primary-soft text-primary-soft-fg ring-1 ring-primary/20 ring-inset',
      success: 'bg-success-soft text-success ring-1 ring-success/20 ring-inset',
      warning: 'bg-warning-soft text-warning ring-1 ring-warning/20 ring-inset',
      danger: 'bg-danger-soft text-danger ring-1 ring-danger/20 ring-inset',
      info: 'bg-info-soft text-info ring-1 ring-info/20 ring-inset',
      muted: 'bg-surface-2 text-muted ring-1 ring-border ring-inset',
    },
  },
  defaultVariants: { tone: 'neutral' },
});
export type Tone = NonNullable<VariantProps<typeof badgeVariants>['tone']>;

export function Badge({
  tone,
  dot,
  className,
  children,
}: VariantProps<typeof badgeVariants> & {
  dot?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={cn(badgeVariants({ tone }), className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}

/* ── Avatar ───────────────────────────────────────────────────────────── */

export function Avatar({ name, color, size = 'md' }: { name: string; color?: string; size?: 'sm' | 'md' | 'lg' }) {
  const dims = {
    sm: 'size-6 text-[0.625rem]',
    md: 'size-8 text-xs',
    lg: 'size-12 text-base',
  }[size];
  return (
    <span
      className={cn('inline-grid shrink-0 place-items-center rounded-full font-semibold text-white shadow-xs ring-2 ring-surface', dims)}
      style={{
        backgroundColor: color ?? 'var(--primary)',
        backgroundImage: 'linear-gradient(145deg, rgb(255 255 255 / 0.28), rgb(0 0 0 / 0.12))',
      }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

/* ── Dialog ───────────────────────────────────────────────────────────── */

export const Dialog = RDialog.Root;
export const DialogTrigger = RDialog.Trigger;
export const DialogClose = RDialog.Close;

export function DialogContent({
  title,
  description,
  children,
  footer,
  size = 'md',
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const width = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }[size];
  return (
    <RDialog.Portal>
      <RDialog.Overlay className="fixed inset-0 z-50 bg-[rgb(8_14_18/0.45)] backdrop-blur-[2px] data-[state=open]:animate-in" />
      <RDialog.Content
        className={cn(
          'fixed top-1/2 left-1/2 z-50 flex max-h-[min(90vh,900px)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[1.25rem] border border-border bg-surface shadow-lg focus:outline-none data-[state=open]:animate-pop',
          width,
          className,
        )}
        onOpenAutoFocus={(e) => {
          // Focus the first form control rather than the close button.
          const first = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('input:not([type=hidden]),select,textarea');
          if (first) {
            e.preventDefault();
            first.focus();
          }
        }}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4">
          <div>
            <RDialog.Title className="text-[1.0625rem] font-bold tracking-tight text-fg">{title}</RDialog.Title>
            {description ? (
              <RDialog.Description className="mt-1 text-[0.8125rem] text-muted">{description}</RDialog.Description>
            ) : (
              <RDialog.Description className="sr-only">{typeof title === 'string' ? title : 'Dialog'}</RDialog.Description>
            )}
          </div>
          <RDialog.Close
            className="-mt-1 -mr-2 rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            aria-label="Close"
          >
            <X className="size-4" />
          </RDialog.Close>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-[1.25rem] border-t border-border bg-surface-2/70 px-6 py-3.5">
            {footer}
          </div>
        )}
      </RDialog.Content>
    </RDialog.Portal>
  );
}

/* ── Dropdown menu ────────────────────────────────────────────────────── */

export const Menu = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;

export function MenuContent({ className, align = 'end', ...props }: ComponentProps<typeof DropdownMenu.Content>) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align={align}
        sideOffset={6}
        className={cn('z-50 min-w-48 rounded-xl border border-border bg-surface p-1.5 shadow-md data-[state=open]:animate-in', className)}
        {...props}
      />
    </DropdownMenu.Portal>
  );
}

export function MenuItem({ className, destructive, ...props }: ComponentProps<typeof DropdownMenu.Item> & { destructive?: boolean }) {
  return (
    <DropdownMenu.Item
      className={cn(
        'flex cursor-pointer select-none items-center gap-2 rounded-lg px-2.5 py-2 text-sm outline-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-surface-2 [&_svg]:size-4 [&_svg]:text-muted',
        destructive && 'text-danger data-highlighted:bg-danger-soft [&_svg]:text-danger',
        className,
      )}
      {...props}
    />
  );
}

export const MenuSeparator = () => <DropdownMenu.Separator className="my-1 h-px bg-border" />;
export const MenuLabel = ({ children }: { children: ReactNode }) => (
  <DropdownMenu.Label className="px-2.5 py-1.5 text-xs font-medium text-muted">{children}</DropdownMenu.Label>
);

/* ── Tabs ─────────────────────────────────────────────────────────────── */

export const Tabs = RTabs.Root;
export const TabsContent = (props: ComponentProps<typeof RTabs.Content>) => (
  <RTabs.Content className="focus-visible:outline-none" {...props} />
);

export function TabsList({ tabs }: { tabs: { value: string; label: string; count?: number }[] }) {
  return (
    <RTabs.List className="no-print -mb-px flex gap-1 overflow-x-auto border-b border-border" aria-label="Sections">
      {tabs.map((t) => (
        <RTabs.Trigger
          key={t.value}
          value={t.value}
          className="relative flex items-center gap-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap text-muted transition-colors after:absolute after:inset-x-2 after:-bottom-px after:h-[3px] after:rounded-t-full hover:text-fg data-[state=active]:text-primary-ink data-[state=active]:after:bg-primary"
        >
          {t.label}
          {t.count !== undefined && <span className="rounded-full bg-surface-3 px-1.5 text-[0.6875rem] text-fg-2 tabular">{t.count}</span>}
        </RTabs.Trigger>
      ))}
    </RTabs.List>
  );
}

/* ── Table ────────────────────────────────────────────────────────────── */

export function Table({ className, ...props }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="overflow-x-auto">
      <table className={cn('w-full border-collapse text-sm', className)} {...props} />
    </div>
  );
}
export const Th = ({ className, ...props }: HTMLAttributes<HTMLTableCellElement>) => (
  <th
    className={cn(
      'border-b border-border bg-surface-2/70 px-4 py-3 text-left text-[0.71875rem] font-semibold tracking-wider text-muted uppercase first:pl-5 last:pr-5',
      className,
    )}
    {...props}
  />
);
export const Td = ({ className, ...props }: HTMLAttributes<HTMLTableCellElement>) => (
  <td
    className={cn(
      'border-b border-border px-4 py-3.5 align-middle transition-colors first:pl-5 last:pr-5 [tr:hover>&]:bg-primary/[0.07]',
      className,
    )}
    {...props}
  />
);

/* ── Page header & description list ───────────────────────────────────── */

/**
 * The one header every screen uses: an optional back link, then the title block on the left and the
 * page's actions on the right (secondary actions first, the primary action last).
 */
export function PageHeader({
  title,
  description,
  actions,
  back,
  leading,
  badges,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Where "up" goes, e.g. a detail page's list. */
  back?: { href: string; label: ReactNode };
  /** A visual anchor before the title, such as a patient's avatar. */
  leading?: ReactNode;
  /** Status badges shown beside the title. */
  badges?: ReactNode;
}) {
  return (
    <header className="mb-7">
      {back && (
        <Link
          href={back.href}
          className="no-print mb-3 inline-flex items-center gap-1 rounded-md text-[0.8125rem] font-medium text-muted transition-colors hover:text-fg"
        >
          <ChevronLeft className="size-4" aria-hidden="true" /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-[min(100%,18rem)] flex-1 items-start gap-4">
          {leading}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h1 className="title-fx text-[1.875rem] leading-tight font-bold tracking-tight">{title}</h1>
              {badges}
            </div>
            {description && <div className="mt-1 text-sm text-muted">{description}</div>}
          </div>
        </div>
        {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/* ── Filter toolbar ───────────────────────────────────────────────────── */

/**
 * The filter row for list screens. Inside a Card it sits on top of the table with a divider;
 * `standalone` gives it its own card, for screens whose results are a grid of cards.
 */
export function FilterBar({ children, standalone, className }: { children: ReactNode; standalone?: boolean; className?: string }) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 px-5 py-3.5',
        standalone ? 'card-fx mb-4 rounded-2xl border border-border/80 bg-surface shadow-sm' : 'border-b border-border',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}) {
  return (
    <div className={cn('relative min-w-60 flex-1', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="pl-9"
      />
    </div>
  );
}

/** A single-choice pill group for a handful of filter values. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string }[];
  label: string;
}) {
  return (
    <div className="flex rounded-[0.625rem] border border-border bg-surface-2 p-0.5" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value || 'all'}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={cn(
            'rounded-lg px-3 py-1 text-[0.8125rem] font-medium whitespace-nowrap transition-colors',
            value === o.value ? 'bg-surface text-fg shadow-xs ring-1 ring-border' : 'text-muted hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Pushes whatever follows it in a FilterBar to the right edge. */
export const FilterSpacer = () => <div className="flex-1" aria-hidden="true" />;

export function DescriptionList({ items, className }: { items: { label: string; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('grid gap-x-6 gap-y-4 sm:grid-cols-2', className)}>
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-xs font-medium text-muted">{i.label}</dt>
          <dd className="mt-0.5 text-sm break-words text-fg">{i.value ?? <span className="text-muted">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ── Pagination ───────────────────────────────────────────────────────── */

export function Pagination({
  page,
  totalPages,
  total,
  onPage,
  noun = 'results',
}: {
  page: number;
  totalPages: number;
  total: number;
  onPage: (p: number) => void;
  noun?: string;
}) {
  if (total === 0) return null;
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3 text-[0.8125rem] text-muted">
      <span className="tabular">
        {total} {noun}
      </span>
      <div className="flex items-center gap-1">
        <button
          className="rounded-md px-2.5 py-1 font-medium hover:bg-surface-2 hover:text-fg disabled:pointer-events-none disabled:opacity-40"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
        >
          Previous
        </button>
        <span className="px-2 tabular">
          {page} / {totalPages}
        </span>
        <button
          className="rounded-md px-2.5 py-1 font-medium hover:bg-surface-2 hover:text-fg disabled:pointer-events-none disabled:opacity-40"
          onClick={() => onPage(page + 1)}
          disabled={page >= totalPages}
        >
          Next
        </button>
      </div>
    </div>
  );
}
