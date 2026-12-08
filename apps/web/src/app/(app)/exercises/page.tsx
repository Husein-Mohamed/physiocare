'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  BODY_REGIONS,
  BODY_REGION_LABELS,
  createExerciseSchema,
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  EXERCISE_CATEGORIES,
  EXERCISE_CATEGORY_LABELS,
  type BodyRegion,
  type Exercise,
  type ExerciseCategory,
} from '@physio/shared';
import {
  Archive,
  Dumbbell,
  HeartPulse,
  LayoutGrid,
  MoreHorizontal,
  MoveHorizontal,
  Pencil,
  PersonStanding,
  PlayCircle,
  Plus,
  RotateCw,
  Scale,
  type LucideIcon,
} from 'lucide-react';
import { useDeferredValue, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { NoAccess } from '@/components/app/no-access';
import { useSession } from '@/components/app/session';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import {
  Card,
  Dialog,
  DialogContent,
  FilterBar,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
  PageHeader,
  Pagination,
  SearchField,
} from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useArchiveExercise, useExercises, useSaveExercise } from '@/lib/queries';
import { cn } from '@/lib/utils';

export default function ExercisesPage() {
  const { canReadClinical } = useSession();
  if (!canReadClinical) return <NoAccess />;
  return <Library />;
}

/**
 * Each category gets an icon and a tint, so a library of similar-looking cards can be scanned at a glance.
 * The tint only decorates the icon tile; names and labels stay in the normal text colours.
 */
const CATEGORY_STYLE: Record<ExerciseCategory, { icon: LucideIcon; tile: string }> = {
  STRENGTH: { icon: Dumbbell, tile: 'bg-blue-500/12 text-blue-600 dark:text-blue-300' },
  MOBILITY: { icon: RotateCw, tile: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300' },
  STRETCHING: { icon: MoveHorizontal, tile: 'bg-violet-500/12 text-violet-600 dark:text-violet-300' },
  BALANCE: { icon: Scale, tile: 'bg-amber-500/14 text-amber-600 dark:text-amber-300' },
  CARDIO: { icon: HeartPulse, tile: 'bg-rose-500/12 text-rose-600 dark:text-rose-300' },
  FUNCTIONAL: { icon: PersonStanding, tile: 'bg-cyan-500/12 text-cyan-600 dark:text-cyan-300' },
};

const DIFFICULTY_LEVEL = { BEGINNER: 1, INTERMEDIATE: 2, ADVANCED: 3 } as const;

function Library() {
  const [search, setSearch] = useState('');
  const [region, setRegion] = useState<BodyRegion | ''>('');
  const [category, setCategory] = useState<ExerciseCategory | ''>('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Exercise | 'new' | null>(null);
  const deferred = useDeferredValue(search.trim());
  const archive = useArchiveExercise();
  const { data, isPending, isError, error, refetch, isPlaceholderData } = useExercises({
    search: deferred,
    bodyRegion: region || undefined,
    category: category || undefined,
    page,
    pageSize: 12,
  });
  const filtered = !!(deferred || region || category);

  const grid = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3 min-[1800px]:grid-cols-4';

  return (
    <>
      <PageHeader
        title="Exercise library"
        description={
          data && !filtered
            ? `${data.total} reusable exercises for home programmes. Add them to a patient's programme from their record.`
            : 'Reusable exercises for home programmes.'
        }
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus /> Add exercise
          </Button>
        }
      />

      <FilterBar standalone className="flex-col flex-nowrap items-stretch gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchField
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search exercises by name"
            label="Search exercises"
          />
          <div className="w-full sm:w-52">
            <Select
              value={region}
              onChange={(e) => {
                setRegion(e.target.value as BodyRegion | '');
                setPage(1);
              }}
              aria-label="Body region"
            >
              <option value="">All body regions</option>
              {BODY_REGIONS.map((r) => (
                <option key={r} value={r}>
                  {BODY_REGION_LABELS[r]}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {/* Category chips: the same icons and tints as the cards, so the filter doubles as a legend. */}
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="group" aria-label="Category">
          {(['', ...EXERCISE_CATEGORIES] as const).map((c) => {
            const active = category === c;
            const Icon = c ? CATEGORY_STYLE[c].icon : LayoutGrid;
            return (
              <button
                key={c || 'all'}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCategory(c);
                  setPage(1);
                }}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 rounded-full border py-1 pr-3.5 pl-1 text-[0.8125rem] font-semibold whitespace-nowrap transition-colors',
                  active
                    ? 'border-primary bg-primary-soft text-primary-soft-fg'
                    : 'border-border bg-surface text-fg-2 hover:border-border-strong hover:text-fg',
                )}
              >
                <span className={cn('grid size-6 place-items-center rounded-full', c ? CATEGORY_STYLE[c].tile : 'bg-surface-3 text-fg-2')}>
                  <Icon className="size-3.5" aria-hidden="true" />
                </span>
                {c ? EXERCISE_CATEGORY_LABELS[c] : 'All'}
              </button>
            );
          })}
        </div>
      </FilterBar>

      {isError ? (
        <Card>
          <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
        </Card>
      ) : isPending ? (
        <div className={grid}>
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-60 rounded-2xl" />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Dumbbell}
            title={filtered ? 'No exercises match' : 'Your library is empty'}
            description={filtered ? 'Try another name, region or category.' : 'Add the exercises you prescribe most often.'}
            action={
              <Button onClick={() => setEditing('new')}>
                <Plus /> Add exercise
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <div className={cn(grid, isPlaceholderData && 'opacity-60 transition-opacity')}>
            {data.items.map((ex) => (
              <ExerciseCard
                key={ex.id}
                exercise={ex}
                onEdit={() => setEditing(ex)}
                onArchive={() => archive.mutate(ex.id, { onSuccess: () => toast.success(`${ex.name} archived`) })}
              />
            ))}
          </div>
          <Card className="mt-4">
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} noun="exercises" />
          </Card>
        </>
      )}
      <ExerciseDialog
        exercise={editing === 'new' ? undefined : (editing ?? undefined)}
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
      />
    </>
  );
}

function ExerciseCard({ exercise: ex, onEdit, onArchive }: { exercise: Exercise; onEdit: () => void; onArchive: () => void }) {
  const style = CATEGORY_STYLE[ex.category];
  const level = DIFFICULTY_LEVEL[ex.difficulty];
  const dose = [
    { label: 'Sets', value: ex.defaultSets },
    { label: 'Reps', value: ex.defaultReps },
    { label: 'Hold', value: ex.defaultHoldSeconds ? `${ex.defaultHoldSeconds}s` : null },
  ];
  return (
    <Card className="group relative flex flex-col p-5 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-md">
      <div className="flex items-start gap-3.5">
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl', style.tile)}>
          <style.icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          {/* The whole card opens the editor; the title button is the accessible target. */}
          <h3 className="leading-snug font-bold">
            <button
              type="button"
              onClick={onEdit}
              className="text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none"
            >
              {ex.name}
            </button>
          </h3>
          <p className="mt-0.5 text-[0.8125rem] text-muted">
            {BODY_REGION_LABELS[ex.bodyRegion]} · {EXERCISE_CATEGORY_LABELS[ex.category]}
          </p>
        </div>
        <Menu>
          <MenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="relative z-10 -mt-1 -mr-2" aria-label={`Actions for ${ex.name}`}>
              <MoreHorizontal />
            </Button>
          </MenuTrigger>
          <MenuContent>
            <MenuItem onSelect={onEdit}>
              <Pencil /> Edit exercise
            </MenuItem>
            <MenuItem destructive onSelect={onArchive}>
              <Archive /> Archive
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>

      <p className="mt-4 line-clamp-3 flex-1 text-[0.8125rem] leading-relaxed text-fg-2">{ex.instructions}</p>

      {/* Default dose, as three small stat boxes */}
      <dl className="mt-4 grid grid-cols-3 gap-2">
        {dose.map((d) => (
          <div key={d.label} className="rounded-lg border border-border bg-surface-2/70 px-3 py-2">
            <dt className="text-[0.6875rem] font-semibold tracking-wider text-muted uppercase">{d.label}</dt>
            <dd className="mt-0.5 text-[0.9375rem] font-bold tabular">{d.value ?? <span className="font-normal text-muted">—</span>}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-3.5">
        <span className="flex items-center gap-2 text-[0.8125rem] font-medium text-fg-2">
          <span className="flex items-end gap-0.5" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={cn('w-1 rounded-full', n <= level ? 'bg-primary' : 'bg-surface-3')}
                style={{ height: `${0.375 + n * 0.1875}rem` }}
              />
            ))}
          </span>
          {DIFFICULTY_LABELS[ex.difficulty]}
        </span>
        {ex.videoUrl ? (
          <a
            href={ex.videoUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="relative z-10 inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary-soft-fg transition-colors hover:brightness-110"
          >
            <PlayCircle className="size-3.5" aria-hidden="true" /> Watch video
          </a>
        ) : null}
      </div>
    </Card>
  );
}

type FormIn = z.input<typeof createExerciseSchema>;
type FormOut = z.output<typeof createExerciseSchema>;

function ExerciseDialog({ exercise, open, onOpenChange }: { exercise?: Exercise; open: boolean; onOpenChange: (o: boolean) => void }) {
  const save = useSaveExercise(exercise?.id);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(createExerciseSchema),
  });

  useEffect(() => {
    if (!open) return;
    reset({
      name: exercise?.name ?? '',
      description: exercise?.description ?? '',
      instructions: exercise?.instructions ?? '',
      bodyRegion: exercise?.bodyRegion ?? 'KNEE',
      category: exercise?.category ?? 'STRENGTH',
      difficulty: exercise?.difficulty ?? 'BEGINNER',
      videoUrl: exercise?.videoUrl ?? '',
      defaultSets: exercise?.defaultSets ?? '',
      defaultReps: exercise?.defaultReps ?? '',
      defaultHoldSeconds: exercise?.defaultHoldSeconds ?? '',
    } as FormIn);
  }, [open, exercise, reset]);

  const onSubmit = handleSubmit(async (values) => {
    await save.mutateAsync(values);
    toast.success(exercise ? 'Exercise updated' : 'Exercise added to the library');
    onOpenChange(false);
  });

  // Empty number inputs mean "no default".
  const numberOpts = {
    setValueAs: (v: string) => (v === '' || v === null ? null : Number(v)),
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        title={exercise ? 'Edit exercise' : 'Add exercise'}
        footer={
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" form="exercise-form" loading={save.isPending}>
              {exercise ? 'Save' : 'Add exercise'}
            </Button>
          </>
        }
      >
        <form id="exercise-form" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-3" noValidate>
          <Field label="Name" required error={errors.name?.message} className="sm:col-span-3">
            <Input {...register('name')} />
          </Field>
          <Field label="Body region">
            <Select {...register('bodyRegion')}>
              {BODY_REGIONS.map((r) => (
                <option key={r} value={r}>
                  {BODY_REGION_LABELS[r]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Category">
            <Select {...register('category')}>
              {EXERCISE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {EXERCISE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Difficulty">
            <Select {...register('difficulty')}>
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {DIFFICULTY_LABELS[d]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Patient instructions"
            required
            error={errors.instructions?.message}
            hint="Written for the patient — printed on their handout."
            className="sm:col-span-3"
          >
            <Textarea rows={4} {...register('instructions')} />
          </Field>
          <Field label="Default sets" error={errors.defaultSets?.message}>
            <Input type="number" min={1} {...register('defaultSets', numberOpts)} />
          </Field>
          <Field label="Default reps" error={errors.defaultReps?.message}>
            <Input type="number" min={1} {...register('defaultReps', numberOpts)} />
          </Field>
          <Field label="Hold (seconds)" error={errors.defaultHoldSeconds?.message}>
            <Input type="number" min={1} {...register('defaultHoldSeconds', numberOpts)} />
          </Field>
          <Field label="Video URL" error={errors.videoUrl?.message} className="sm:col-span-3">
            <Input type="url" placeholder="https://" {...register('videoUrl')} />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}
