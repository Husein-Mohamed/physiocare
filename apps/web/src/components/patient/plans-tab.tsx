'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  BODY_REGIONS,
  BODY_REGION_LABELS,
  createPlanSchema,
  GOAL_STATUSES,
  GOAL_STATUS_LABELS,
  PLAN_STATUSES,
  PLAN_STATUS_LABELS,
  type Patient,
  type PlanStatus,
  type TreatmentPlan,
} from '@physio/shared';
import { ClipboardList, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { useSession } from '@/components/app/session';
import { PlanStatusBadge } from '@/components/app/status';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Badge, Card, Dialog, DialogContent } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useClinicians, usePlans, useSavePlan } from '@/lib/queries';
import { fmtDate, toDateInput } from '@/lib/utils';

export function PlansTab({ patient }: { patient: Patient }) {
  const { canWriteClinical } = useSession();
  const { data, isPending, isError, error, refetch } = usePlans(patient.id);
  const [editing, setEditing] = useState<TreatmentPlan | 'new' | null>(null);

  if (isError) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">Episodes of care with goals and progress. Progress counts signed notes linked to the plan.</p>
        {canWriteClinical && (
          <Button onClick={() => setEditing('new')}>
            <Plus /> New plan
          </Button>
        )}
      </div>

      {isPending ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : data.length === 0 ? (
        <Card>
          <EmptyState
            icon={ClipboardList}
            title="No treatment plans"
            description="Create a plan after the initial assessment to set goals and track progress."
            action={canWriteClinical && <Button onClick={() => setEditing('new')}>Create plan</Button>}
          />
        </Card>
      ) : (
        data.map((plan) => (
          <Card key={plan.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{plan.diagnosis}</h3>
                  <PlanStatusBadge status={plan.status} />
                  {plan.icd10Code && <Badge tone="neutral">ICD-10 {plan.icd10Code}</Badge>}
                </div>
                <p className="mt-1 text-[0.8125rem] text-muted">
                  {BODY_REGION_LABELS[plan.bodyRegion]} · {plan.frequency} · {fmtDate(plan.startDate)}
                  {plan.endDate && ` → ${fmtDate(plan.endDate)}`} · {plan.therapist.name}
                </p>
              </div>
              {canWriteClinical && (
                <Button variant="ghost" size="sm" onClick={() => setEditing(plan)}>
                  <Pencil /> Edit
                </Button>
              )}
            </div>

            <div className="mt-4 max-w-md">
              <div className="flex justify-between text-xs text-muted">
                <span>Sessions completed</span>
                <span className="tabular">
                  {plan.completedSessions} / {plan.plannedSessions}
                </span>
              </div>
              <div
                className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-3"
                role="progressbar"
                aria-valuenow={plan.completedSessions}
                aria-valuemax={plan.plannedSessions}
                aria-label="Sessions completed"
              >
                <div
                  className="h-full rounded-full bg-primary"
                  style={{
                    width: `${Math.min(100, (plan.completedSessions / plan.plannedSessions) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {plan.goals.length > 0 && (
              <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                {plan.goals.map((g, i) => (
                  <li key={i} className="flex items-start gap-3 rounded-lg border border-border p-3">
                    <Target className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{g.description}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <Badge
                          tone={
                            g.status === 'ACHIEVED'
                              ? 'success'
                              : g.status === 'IN_PROGRESS'
                                ? 'info'
                                : g.status === 'NOT_ACHIEVED'
                                  ? 'danger'
                                  : 'neutral'
                          }
                        >
                          {GOAL_STATUS_LABELS[g.status]}
                        </Badge>
                        {g.targetDate && <>Target {fmtDate(g.targetDate)}</>}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {plan.precautions && (
              <p className="mt-4 rounded-lg bg-warning-soft px-3 py-2 text-[0.8125rem] text-warning">
                <span className="font-semibold">Precautions:</span> {plan.precautions}
              </p>
            )}
          </Card>
        ))
      )}

      <PlanDialog
        patient={patient}
        plan={editing === 'new' ? undefined : (editing ?? undefined)}
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
      />
    </div>
  );
}

type FormIn = z.input<typeof createPlanSchema>;
type FormOut = z.output<typeof createPlanSchema>;

type PlanDialogProps = {
  patient: Patient;
  plan?: TreatmentPlan;
  onOpenChange: (o: boolean) => void;
};

// The form mounts only while open, so it always starts from the plan being edited.
function PlanDialog({ open, ...props }: PlanDialogProps & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      {open && <PlanDialogBody {...props} />}
    </Dialog>
  );
}

function PlanDialogBody({ patient, plan, onOpenChange }: PlanDialogProps) {
  const clinicians = useClinicians();
  const save = useSavePlan(patient.id, plan?.id);
  const [status, setStatus] = useState<PlanStatus>(plan?.status ?? 'ACTIVE');
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(createPlanSchema),
    defaultValues: {
      patientId: patient.id,
      therapistId: plan?.therapistId ?? patient.primaryTherapistId ?? '',
      diagnosis: plan?.diagnosis ?? '',
      icd10Code: plan?.icd10Code ?? '',
      bodyRegion: plan?.bodyRegion ?? 'KNEE',
      startDate: toDateInput(plan?.startDate ?? new Date()),
      endDate: toDateInput(plan?.endDate),
      plannedSessions: plan?.plannedSessions ?? 8,
      frequency: plan?.frequency ?? '2x / week',
      goals: plan?.goals.map((g) => ({
        ...g,
        targetDate: toDateInput(g.targetDate),
      })) ?? [{ description: '', targetDate: '', status: 'NOT_STARTED' }],
      precautions: plan?.precautions ?? '',
    },
  });
  const goals = useFieldArray({ control, name: 'goals' });

  const onSubmit = handleSubmit(async ({ patientId, ...values }) => {
    await save.mutateAsync(plan ? { ...values, status } : { patientId, ...values });
    toast.success(plan ? 'Plan updated' : 'Treatment plan created');
    onOpenChange(false);
  });

  return (
    <DialogContent
      size="lg"
      title={plan ? 'Edit treatment plan' : 'New treatment plan'}
      description="Define the diagnosis, dosage and SMART goals for this episode of care."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="plan-form" loading={save.isPending}>
            {plan ? 'Save plan' : 'Create plan'}
          </Button>
        </>
      }
    >
      <form id="plan-form" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Field label="Diagnosis" required error={errors.diagnosis?.message} className="sm:col-span-2">
          <Input {...register('diagnosis')} placeholder="e.g. Post-op ACL reconstruction (right)" />
        </Field>
        <Field label="Body region" required>
          <Select {...register('bodyRegion')}>
            {BODY_REGIONS.map((r) => (
              <option key={r} value={r}>
                {BODY_REGION_LABELS[r]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="ICD-10 code" error={errors.icd10Code?.message}>
          <Input {...register('icd10Code')} placeholder="Optional" />
        </Field>
        <Field label="Responsible physiotherapist" className="sm:col-span-2">
          <Select {...register('therapistId')}>
            <option value="">Me</option>
            {clinicians.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Start date" required error={errors.startDate?.message}>
          <Input type="date" {...register('startDate')} />
        </Field>
        <Field label="Expected end date" error={errors.endDate?.message}>
          <Input type="date" {...register('endDate')} />
        </Field>
        <Field label="Planned sessions" required error={errors.plannedSessions?.message}>
          <Input type="number" min={1} max={200} {...register('plannedSessions')} />
        </Field>
        <Field label="Frequency" required error={errors.frequency?.message}>
          <Input {...register('frequency')} list="frequencies" />
        </Field>
        <datalist id="frequencies">
          {['1x / week', '2x / week', '3x / week', 'Every 2 weeks', 'Monthly'].map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>
        {plan && (
          <Field label="Plan status" className="sm:col-span-2">
            <Select value={status} onChange={(e) => setStatus(e.target.value as PlanStatus)}>
              {PLAN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PLAN_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-[0.8125rem] font-medium text-fg-2">Goals</legend>
          <div className="space-y-2">
            {goals.fields.map((f, i) => (
              <div key={f.id} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_150px_150px_auto]">
                <Input
                  {...register(`goals.${i}.description`)}
                  placeholder="e.g. Climb stairs pain-free"
                  aria-label={`Goal ${i + 1}`}
                  aria-invalid={!!errors.goals?.[i]?.description || undefined}
                />
                <Input type="date" {...register(`goals.${i}.targetDate`)} aria-label={`Goal ${i + 1} target date`} />
                <Select {...register(`goals.${i}.status`)} aria-label={`Goal ${i + 1} status`}>
                  {GOAL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {GOAL_STATUS_LABELS[s]}
                    </option>
                  ))}
                </Select>
                <Button variant="danger-ghost" size="icon" onClick={() => goals.remove(i)} aria-label={`Remove goal ${i + 1}`}>
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() =>
              goals.append({
                description: '',
                targetDate: '',
                status: 'NOT_STARTED',
              })
            }
          >
            <Plus /> Add goal
          </Button>
        </fieldset>

        <Field label="Precautions / contraindications" className="sm:col-span-2">
          <Textarea rows={2} {...register('precautions')} />
        </Field>
      </form>
    </DialogContent>
  );
}
