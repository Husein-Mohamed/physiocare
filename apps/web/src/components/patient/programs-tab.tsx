'use client';

import {
  BODY_REGION_LABELS,
  EXERCISE_CATEGORY_LABELS,
  type Exercise,
  type ExerciseProgram,
  type Patient,
  type ProgramItem,
} from '@physio/shared';
import { Dumbbell, Pencil, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { toast } from 'sonner';
import { useSession } from '@/components/app/session';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Badge, Card, Dialog, DialogContent } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useExercises, usePlans, usePrograms, useSaveProgram } from '@/lib/queries';
import { fmtDate } from '@/lib/utils';

const dose = (i: Pick<ProgramItem, 'sets' | 'reps' | 'holdSeconds'>) =>
  [i.sets && `${i.sets} sets`, i.reps && `${i.reps} reps`, i.holdSeconds && `hold ${i.holdSeconds}s`].filter(Boolean).join(' × ') || '—';

/** Prints just one element (the handout) using visibility rules in globals.css. */
function printElement(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('print-target');
  document.body.classList.add('printing');
  const done = () => {
    el.classList.remove('print-target');
    document.body.classList.remove('printing');
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}

export function ProgramsTab({ patient }: { patient: Patient }) {
  const { canWriteClinical } = useSession();
  const { data, isPending, isError, error, refetch } = usePrograms(patient.id);
  const [editing, setEditing] = useState<ExerciseProgram | 'new' | null>(null);

  if (isError) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted">Prescribe home exercises and print a handout for the patient.</p>
        {canWriteClinical && (
          <Button onClick={() => setEditing('new')}>
            <Plus /> New programme
          </Button>
        )}
      </div>

      {isPending ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : data.length === 0 ? (
        <Card>
          <EmptyState
            icon={Dumbbell}
            title="No home programme yet"
            description="Build one from the exercise library."
            action={canWriteClinical && <Button onClick={() => setEditing('new')}>Create programme</Button>}
          />
        </Card>
      ) : (
        data.map((prog) => (
          <ProgramCard key={prog.id} program={prog} patient={patient} canEdit={canWriteClinical} onEdit={() => setEditing(prog)} />
        ))
      )}

      <ProgramDialog
        patient={patient}
        program={editing === 'new' ? undefined : (editing ?? undefined)}
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
      />
    </div>
  );
}

function ProgramCard({
  program: p,
  patient,
  canEdit,
  onEdit,
}: {
  program: ExerciseProgram;
  patient: Patient;
  canEdit: boolean;
  onEdit: () => void;
}) {
  const save = useSaveProgram(patient.id, p.id);
  const id = `handout-${p.id}`;
  return (
    <Card id={id} className={p.active ? '' : 'opacity-70'}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          {/* Shown only on the printed handout */}
          <p className="mb-2 hidden text-sm print:block">
            <strong>PhysioCare</strong> · Home exercise programme for {patient.firstName} {patient.lastName}
          </p>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold">{p.title}</h3>
            <Badge tone={p.active ? 'primary' : 'muted'}>{p.active ? 'Active' : 'Archived'}</Badge>
          </div>
          <p className="mt-0.5 text-[0.8125rem] text-muted">
            Prescribed by {p.createdBy.name} · {fmtDate(p.createdAt)}
          </p>
        </div>
        <div className="no-print flex gap-1.5">
          <Button variant="ghost" size="sm" onClick={() => printElement(id)}>
            <Printer /> Print handout
          </Button>
          {canEdit && (
            <>
              <Button variant="ghost" size="sm" onClick={onEdit}>
                <Pencil /> Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                loading={save.isPending}
                onClick={() =>
                  save.mutate(
                    { active: !p.active },
                    {
                      onSuccess: () => toast.success(p.active ? 'Programme archived' : 'Programme reactivated'),
                    },
                  )
                }
              >
                {p.active ? 'Archive' : 'Reactivate'}
              </Button>
            </>
          )}
        </div>
      </div>
      {p.instructions && <p className="border-b border-border bg-surface-2/50 px-5 py-3 text-sm">{p.instructions}</p>}
      <ol className="divide-y divide-border">
        {p.items.map((it, i) => (
          <li key={i} className="flex items-start gap-4 px-5 py-3">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary-soft-fg">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{it.name}</p>
              {it.notes && <p className="text-[0.8125rem] text-muted">{it.notes}</p>}
            </div>
            <div className="text-right text-sm">
              <p className="tabular">{dose(it)}</p>
              {it.frequency && <p className="text-xs text-muted">{it.frequency}</p>}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

interface DraftItem {
  exerciseId: string;
  name: string;
  sets: string;
  reps: string;
  holdSeconds: string;
  frequency: string;
  notes: string;
}

type ProgramDialogProps = {
  patient: Patient;
  program?: ExerciseProgram;
  onOpenChange: (o: boolean) => void;
};

// The form mounts only while open, so it always starts from the programme being edited.
function ProgramDialog({ open, ...props }: ProgramDialogProps & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      {open && <ProgramDialogBody {...props} />}
    </Dialog>
  );
}

function ProgramDialogBody({ patient, program, onOpenChange }: ProgramDialogProps) {
  const save = useSaveProgram(patient.id, program?.id);
  const plans = usePlans(patient.id);
  const [title, setTitle] = useState(program?.title ?? 'Home exercise programme');
  const [planId, setPlanId] = useState(program?.planId ?? plans.data?.find((p) => p.status === 'ACTIVE')?.id ?? '');
  const [instructions, setInstructions] = useState(
    program?.instructions ?? 'Complete once daily. Mild discomfort (≤ 3/10) is acceptable; stop if pain increases.',
  );
  const [items, setItems] = useState<DraftItem[]>(
    () =>
      program?.items.map((i) => ({
        exerciseId: i.exerciseId,
        name: i.name,
        sets: i.sets?.toString() ?? '',
        reps: i.reps?.toString() ?? '',
        holdSeconds: i.holdSeconds?.toString() ?? '',
        frequency: i.frequency ?? '',
        notes: i.notes ?? '',
      })) ?? [],
  );
  const [term, setTerm] = useState('');
  const deferred = useDeferredValue(term.trim());
  const library = useExercises({ search: deferred, pageSize: 8, page: 1 });

  const add = (e: Exercise) => {
    if (items.some((i) => i.exerciseId === e.id)) return;
    setItems((xs) => [
      ...xs,
      {
        exerciseId: e.id,
        name: e.name,
        sets: e.defaultSets?.toString() ?? '',
        reps: e.defaultReps?.toString() ?? '',
        holdSeconds: e.defaultHoldSeconds?.toString() ?? '',
        frequency: 'Daily',
        notes: '',
      },
    ]);
  };
  const update = (i: number, k: keyof DraftItem, v: string) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const num = (v: string) => (v === '' ? null : Number(v));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!items.length) return toast.error('Add at least one exercise');
    const body = {
      title,
      planId: planId || null,
      instructions: instructions || null,
      items: items.map((i) => ({
        exerciseId: i.exerciseId,
        sets: num(i.sets),
        reps: num(i.reps),
        holdSeconds: num(i.holdSeconds),
        frequency: i.frequency || null,
        notes: i.notes || null,
      })),
    };
    await save.mutateAsync(program ? body : { ...body, patientId: patient.id });
    toast.success(program ? 'Programme updated' : 'Programme prescribed');
    onOpenChange(false);
  };

  return (
    <DialogContent
      size="xl"
      title={program ? 'Edit home programme' : 'New home programme'}
      description="Search the library to add exercises, then set the dose for each."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="program-form" loading={save.isPending}>
            {program ? 'Save programme' : 'Prescribe programme'}
          </Button>
        </>
      }
    >
      <form id="program-form" onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_300px]" noValidate>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" required>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field label="Treatment plan">
              <Select value={planId} onChange={(e) => setPlanId(e.target.value)}>
                <option value="">None</option>
                {plans.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.diagnosis}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="General instructions">
            <Textarea rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
          </Field>
          <div>
            <p className="mb-2 text-[0.8125rem] font-medium text-fg-2">Exercises ({items.length})</p>
            {items.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border-strong p-6 text-center text-sm text-muted">
                Add exercises from the library →
              </p>
            ) : (
              <ol className="space-y-2">
                {items.map((it, i) => (
                  <li key={it.exerciseId} className="rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium">
                        {i + 1}. {it.name}
                      </p>
                      <Button
                        variant="danger-ghost"
                        size="icon-sm"
                        onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))}
                        aria-label={`Remove ${it.name}`}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <Input
                        type="number"
                        min={1}
                        value={it.sets}
                        onChange={(e) => update(i, 'sets', e.target.value)}
                        placeholder="Sets"
                        aria-label="Sets"
                      />
                      <Input
                        type="number"
                        min={1}
                        value={it.reps}
                        onChange={(e) => update(i, 'reps', e.target.value)}
                        placeholder="Reps"
                        aria-label="Reps"
                      />
                      <Input
                        type="number"
                        min={1}
                        value={it.holdSeconds}
                        onChange={(e) => update(i, 'holdSeconds', e.target.value)}
                        placeholder="Hold (s)"
                        aria-label="Hold seconds"
                      />
                      <Input
                        value={it.frequency}
                        onChange={(e) => update(i, 'frequency', e.target.value)}
                        placeholder="Frequency"
                        aria-label="Frequency"
                      />
                    </div>
                    <Input
                      className="mt-2"
                      value={it.notes}
                      onChange={(e) => update(i, 'notes', e.target.value)}
                      placeholder="Notes for the patient (optional)"
                      aria-label="Notes"
                    />
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        <aside className="rounded-xl border border-border bg-surface-2/50 p-3 lg:sticky lg:top-0 lg:self-start">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Search library"
              className="pl-9"
              aria-label="Search exercise library"
            />
          </div>
          <ul className="mt-2 max-h-96 space-y-1 overflow-y-auto">
            {library.data?.items.map((ex) => {
              const added = items.some((i) => i.exerciseId === ex.id);
              return (
                <li key={ex.id}>
                  <button
                    type="button"
                    disabled={added}
                    onClick={() => add(ex)}
                    className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-surface disabled:opacity-50"
                  >
                    <Plus className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{ex.name}</span>
                      <span className="block text-xs text-muted">
                        {BODY_REGION_LABELS[ex.bodyRegion]} · {EXERCISE_CATEGORY_LABELS[ex.category]}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
            {library.data?.items.length === 0 && <li className="px-2 py-4 text-center text-sm text-muted">No exercises found.</li>}
          </ul>
        </aside>
      </form>
    </DialogContent>
  );
}
