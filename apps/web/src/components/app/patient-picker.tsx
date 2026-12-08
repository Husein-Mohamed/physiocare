'use client';

import { ageFrom } from '@physio/shared';
import { Check, Search, X } from 'lucide-react';
import { useDeferredValue, useId, useRef, useState } from 'react';
import { usePatients } from '@/lib/queries';
import { cn } from '@/lib/utils';

export interface PickedPatient {
  id: string;
  firstName: string;
  lastName: string;
  mrn: string;
}

/** Accessible async combobox for choosing a patient. */
export function PatientPicker({
  value,
  onChange,
  invalid,
  id,
  disabled,
}: {
  value: PickedPatient | null;
  onChange: (p: PickedPatient | null) => void;
  invalid?: boolean;
  id?: string;
  disabled?: boolean;
}) {
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const deferred = useDeferredValue(term.trim());
  const { data, isFetching } = usePatients({ search: deferred, pageSize: 8, page: 1, status: 'ACTIVE' }, open);
  const results = data?.items ?? [];

  if (value) {
    return (
      <div className="flex h-9 items-center justify-between gap-2 rounded-lg border border-border bg-surface-2 px-3 text-sm">
        <span className="truncate">
          <span className="font-medium">
            {value.firstName} {value.lastName}
          </span>
          <span className="ml-2 text-muted tabular">{value.mrn}</span>
        </span>
        {!disabled && (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setTimeout(() => inputRef.current?.focus(), 0);
            }}
            className="rounded p-0.5 text-muted hover:text-fg"
            aria-label="Change patient"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
    );
  }

  const choose = (p: PickedPatient) => {
    onChange({
      id: p.id,
      firstName: p.firstName,
      lastName: p.lastName,
      mrn: p.mrn,
    });
    setTerm('');
    setOpen(false);
  };

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        ref={inputRef}
        id={id}
        value={term}
        disabled={disabled}
        onChange={(e) => {
          setTerm(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!open || !results.length) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => (a + 1) % results.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => (a - 1 + results.length) % results.length);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            choose(results[active]);
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            setOpen(false);
          }
        }}
        placeholder="Search by name or MRN…"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={invalid || undefined}
        aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
        className={cn(
          'h-9 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm shadow-sm placeholder:text-muted/70 hover:border-border-strong focus:border-primary focus:ring-3 focus:ring-ring focus:outline-none',
          invalid && 'border-danger',
        )}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-border bg-surface p-1 shadow-md"
        >
          {results.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn('flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm', i === active && 'bg-surface-2')}
            >
              <span className="flex-1 truncate font-medium">
                {p.firstName} {p.lastName}
              </span>
              <span className="text-xs text-muted tabular">
                {p.mrn} · {ageFrom(p.dateOfBirth)}y
              </span>
              {i === active && <Check className="size-3.5 text-primary-ink" aria-hidden="true" />}
            </li>
          ))}
          {!isFetching && results.length === 0 && (
            <li className="px-3 py-4 text-center text-sm text-muted">
              {deferred ? 'No active patients match.' : 'Start typing to search.'}
            </li>
          )}
          {isFetching && results.length === 0 && <li className="px-3 py-4 text-center text-sm text-muted">Searching…</li>}
        </ul>
      )}
    </div>
  );
}
