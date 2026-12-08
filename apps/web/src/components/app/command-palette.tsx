'use client';

import { ageFrom } from '@physio/shared';
import { Search, UserPlus, Users } from 'lucide-react';
import { Dialog as RDialog } from 'radix-ui';
import { useRouter } from 'next/navigation';
import { useDeferredValue, useState } from 'react';
import { Spinner } from '@/components/ui/feedback';
import { usePatients } from '@/lib/queries';
import { cn } from '@/lib/utils';

/** Ctrl/⌘+K quick patient finder with full keyboard navigation. */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-50 bg-[rgb(8_14_18/0.45)] backdrop-blur-[2px] data-[state=open]:animate-in" />
        {/* Content unmounts when closed, so the search starts empty every time it opens. */}
        <PaletteBody onClose={() => onOpenChange(false)} />
      </RDialog.Portal>
    </RDialog.Root>
  );
}

const ACTIONS = [
  {
    id: 'new',
    label: 'Register new patient',
    icon: UserPlus,
    href: '/patients/new',
  },
];

function PaletteBody({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [term, setTerm] = useState('');
  const [rawActive, setActive] = useState(0);
  const deferred = useDeferredValue(term.trim());
  const { data, isFetching } = usePatients({
    search: deferred,
    pageSize: 8,
    page: 1,
  });

  const results = deferred ? (data?.items ?? []) : (data?.items.slice(0, 5) ?? []);
  const actions = ACTIONS;
  const total = results.length + actions.length;
  const active = Math.min(rawActive, total - 1);

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((active + 1) % total);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((active - 1 + total) % total);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (active < results.length) go(`/patients/${results[active].id}`);
      else go(actions[active - results.length].href);
    }
  };

  return (
    <RDialog.Content
      className="fixed top-[12vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border border-border bg-surface shadow-lg data-[state=open]:animate-in"
      onKeyDown={onKeyDown}
    >
      <RDialog.Title className="sr-only">Search patients</RDialog.Title>
      <RDialog.Description className="sr-only">Type a name, MRN, phone or email. Use arrow keys and Enter.</RDialog.Description>
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search className="size-4 text-muted" aria-hidden="true" />
        <input
          autoFocus
          value={term}
          onChange={(e) => {
            setTerm(e.target.value);
            setActive(0);
          }}
          placeholder="Name, MRN, phone or email…"
          className="h-13 flex-1 bg-transparent text-[0.9375rem] outline-none placeholder:text-muted"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-results"
          aria-activedescendant={`palette-item-${active}`}
        />
        {isFetching && <Spinner className="text-muted" />}
      </div>
      <ul id="palette-results" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
        {results.length > 0 && (
          <li className="px-2 pt-1 pb-1.5 text-[0.6875rem] font-semibold tracking-wider text-muted uppercase">
            {deferred ? 'Patients' : 'Recent patients'}
          </li>
        )}
        {results.map((p, i) => (
          <li
            key={p.id}
            id={`palette-item-${i}`}
            role="option"
            aria-selected={active === i}
            onMouseEnter={() => setActive(i)}
            onClick={() => go(`/patients/${p.id}`)}
            className={cn('flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5', active === i && 'bg-surface-2')}
          >
            <Users className="size-4 text-muted" aria-hidden="true" />
            <span className="flex-1 truncate font-medium">
              {p.firstName} {p.lastName}
            </span>
            <span className="text-xs text-muted tabular">
              {p.mrn} · {ageFrom(p.dateOfBirth)}y
            </span>
          </li>
        ))}
        {deferred && !isFetching && results.length === 0 && (
          <li className="px-3 py-6 text-center text-sm text-muted">No patients match “{deferred}”.</li>
        )}
        <li className="px-2 pt-3 pb-1.5 text-[0.6875rem] font-semibold tracking-wider text-muted uppercase">Actions</li>
        {actions.map((a, j) => {
          const i = results.length + j;
          return (
            <li
              key={a.id}
              id={`palette-item-${i}`}
              role="option"
              aria-selected={active === i}
              onMouseEnter={() => setActive(i)}
              onClick={() => go(a.href)}
              className={cn('flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5', active === i && 'bg-surface-2')}
            >
              <a.icon className="size-4 text-muted" aria-hidden="true" />
              <span className="font-medium">{a.label}</span>
            </li>
          );
        })}
      </ul>
    </RDialog.Content>
  );
}
