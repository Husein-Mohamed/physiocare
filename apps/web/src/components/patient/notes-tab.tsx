'use client';

import { APPOINTMENT_TYPE_LABELS, type ClinicalNote, type Measurement, type Patient } from '@physio/shared';
import { ChevronDown, FilePen, Lock, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useSession } from '@/components/app/session';
import { TagInput } from '@/components/app/tag-input';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Avatar, Badge, Card, Dialog, DialogContent } from '@/components/ui/primitives';
import { errorMessage } from '@/lib/api';
import { useAppointmentHistory, useDeleteNote, useNotes, usePlans, useSaveNote, useSignNote } from '@/lib/queries';
import { cn, fmtDate, fmtDateTime, toDateInput } from '@/lib/utils';

const INTERVENTIONS = [
  'Manual therapy',
  'Therapeutic exercise',
  'Soft tissue release',
  'Gait training',
  'Education',
  'Taping',
  'Dry needling',
  'Electrotherapy',
];
const SOAP = [
  {
    key: 'subjective',
    label: 'Subjective',
    hint: 'Patient-reported symptoms, function, progress since last visit.',
  },
  {
    key: 'objective',
    label: 'Objective',
    hint: 'Observations, measurements, special tests.',
  },
  {
    key: 'assessment',
    label: 'Assessment',
    hint: 'Clinical reasoning and progress toward goals.',
  },
  {
    key: 'plan',
    label: 'Plan',
    hint: 'Treatment changes, home programme, next review.',
  },
] as const;

export function NotesTab({ patient, appointmentId }: { patient: Patient; appointmentId: string | null }) {
  const { user, canWriteClinical } = useSession();
  const { data, isPending, isError, error, refetch } = useNotes(patient.id);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [dismissedLink, setDismissedLink] = useState<string | null>(null);

  // Deep link from "Write note" on an appointment: open the existing note, or a new one for that visit.
  const linkedNote = appointmentId ? data?.find((n) => n.appointmentId === appointmentId) : undefined;
  const linkedId = linkedNote?.id;
  const deepLinkEditor =
    appointmentId && data && !linkedNote && canWriteClinical && dismissedLink !== appointmentId ? { appointmentId } : null;
  const activeEditor = editor ?? deepLinkEditor;

  useEffect(() => {
    if (linkedId) document.getElementById(`note-${linkedId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [linkedId]);

  const closeEditor = () => {
    setEditor(null);
    if (appointmentId) setDismissedLink(appointmentId);
  };

  if (isError) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted">SOAP notes are locked once signed. Only the author can edit a draft.</p>
        {canWriteClinical && (
          <Button onClick={() => setEditor({})}>
            <Plus /> New note
          </Button>
        )}
      </div>

      {isPending ? (
        <Skeleton className="h-40 rounded-xl" />
      ) : data.length === 0 ? (
        <Card>
          <EmptyState
            icon={FilePen}
            title="No clinical notes"
            description="Document each visit using the SOAP format."
            action={canWriteClinical && <Button onClick={() => setEditor({})}>Write first note</Button>}
          />
        </Card>
      ) : (
        <ol className="space-y-3">
          {data.map((n, i) => (
            <NoteCard
              key={n.id}
              note={n}
              patientId={patient.id}
              defaultOpen={i === 0 || n.appointmentId === appointmentId}
              canEdit={!n.signedAt && n.therapistId === user.id}
              onEdit={() => setEditor({ note: n })}
            />
          ))}
        </ol>
      )}

      <NoteEditor patient={patient} state={activeEditor} onClose={closeEditor} />
    </div>
  );
}

function NoteCard({
  note: n,
  patientId,
  defaultOpen,
  canEdit,
  onEdit,
}: {
  note: ClinicalNote;
  patientId: string;
  defaultOpen: boolean;
  canEdit: boolean;
  onEdit: () => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [confirmSign, setConfirmSign] = useState(false);
  const sign = useSignNote(patientId);
  const del = useDeleteNote();

  return (
    <li id={`note-${n.id}`}>
      <Card className={cn(!n.signedAt && 'border-warning/40')}>
        <button className="flex w-full items-center gap-3 px-5 py-4 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <Avatar name={n.therapist.name} color={n.therapist.color} />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{fmtDate(n.sessionDate)}</p>
            <p className="text-[0.8125rem] text-muted">{n.therapist.name}</p>
          </div>
          {n.painLevel !== null && (
            <Badge tone={n.painLevel >= 7 ? 'danger' : n.painLevel >= 4 ? 'warning' : 'success'}>Pain {n.painLevel}/10</Badge>
          )}
          {n.signedAt ? (
            <Badge tone="success">
              <ShieldCheck className="size-3" aria-hidden="true" /> Signed
            </Badge>
          ) : (
            <Badge tone="warning">Draft</Badge>
          )}
          <ChevronDown className={cn('size-4 text-muted transition-transform', open && 'rotate-180')} aria-hidden="true" />
        </button>

        {open && (
          <div className="border-t border-border px-5 py-4">
            <dl className="grid gap-4 md:grid-cols-2">
              {SOAP.map((s) => (
                <div key={s.key}>
                  <dt className="text-xs font-semibold tracking-wide text-primary-soft-fg uppercase">{s.label}</dt>
                  <dd className="mt-1 text-sm whitespace-pre-wrap">
                    {n[s.key] || <span className="text-muted italic">Not recorded</span>}
                  </dd>
                </div>
              ))}
            </dl>
            {(n.interventions.length > 0 || n.measurements.length > 0) && (
              <div className="mt-4 flex flex-wrap gap-x-8 gap-y-3 border-t border-border pt-4">
                {n.interventions.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-muted">Interventions</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {n.interventions.map((t) => (
                        <Badge key={t}>{t}</Badge>
                      ))}
                    </div>
                  </div>
                )}
                {n.measurements.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-muted">Measurements</p>
                    <p className="mt-1.5 text-sm tabular">{n.measurements.map((m) => `${m.name}: ${m.value}${m.unit}`).join(' · ')}</p>
                  </div>
                )}
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="flex items-center gap-1.5 text-xs text-muted">
                {n.signedAt ? (
                  <>
                    <Lock className="size-3" aria-hidden="true" /> Signed by {n.therapist.name} on {fmtDateTime(n.signedAt)}
                  </>
                ) : (
                  <>Last edited {fmtDateTime(n.updatedAt)}</>
                )}
              </p>
              {canEdit && (
                <div className="flex gap-2">
                  <Button
                    variant="danger-ghost"
                    size="sm"
                    loading={del.isPending}
                    onClick={() =>
                      del.mutate(n.id, {
                        onSuccess: () => toast.success('Draft deleted'),
                      })
                    }
                  >
                    <Trash2 /> Delete draft
                  </Button>
                  <Button variant="secondary" size="sm" onClick={onEdit}>
                    <Pencil /> Edit
                  </Button>
                  <Button size="sm" onClick={() => setConfirmSign(true)}>
                    <ShieldCheck /> Sign note
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </Card>

      <Dialog open={confirmSign} onOpenChange={setConfirmSign}>
        <DialogContent
          size="sm"
          title="Sign this note?"
          description="Signing confirms the note is accurate and complete. It becomes part of the legal record and can no longer be edited."
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirmSign(false)}>
                Not yet
              </Button>
              <Button
                loading={sign.isPending}
                onClick={() =>
                  sign.mutate(n.id, {
                    onSuccess: () => {
                      toast.success('Note signed');
                      setConfirmSign(false);
                    },
                  })
                }
              >
                <ShieldCheck /> Sign note
              </Button>
            </>
          }
        >
          <p className="text-sm text-muted">All four SOAP sections must be completed.</p>
        </DialogContent>
      </Dialog>
    </li>
  );
}

type EditorState = { note?: ClinicalNote; appointmentId?: string };

function NoteEditor({ patient, state, onClose }: { patient: Patient; state: EditorState | null; onClose: () => void }) {
  // Fetched here so they are warm before the editor opens; the body initialises from them once.
  const plans = usePlans(patient.id);
  const history = useAppointmentHistory(patient.id, 1);
  const ready = !plans.isPending && !history.isPending;
  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      {state && ready && <NoteEditorBody patient={patient} state={state} onClose={onClose} />}
    </Dialog>
  );
}

function NoteEditorBody({ patient, state, onClose }: { patient: Patient; state: EditorState; onClose: () => void }) {
  const note = state.note;
  const save = useSaveNote(patient.id, note?.id);
  const plans = usePlans(patient.id);
  const history = useAppointmentHistory(patient.id, 1);
  const [form, setForm] = useState(() => {
    const appt = history.data?.items.find((a) => a.id === (note?.appointmentId ?? state.appointmentId));
    const activePlan = plans.data?.find((p) => p.status === 'ACTIVE');
    return {
      sessionDate: toDateInput(note?.sessionDate ?? appt?.startsAt ?? new Date()),
      appointmentId: note?.appointmentId ?? state.appointmentId ?? '',
      planId: note?.planId ?? activePlan?.id ?? '',
      subjective: note?.subjective ?? '',
      objective: note?.objective ?? '',
      assessment: note?.assessment ?? '',
      plan: note?.plan ?? '',
      painLevel: note?.painLevel?.toString() ?? '',
    };
  });
  const [interventions, setInterventions] = useState<string[]>(note?.interventions ?? []);
  const [measurements, setMeasurements] = useState<Measurement[]>(note?.measurements ?? []);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      ...form,
      sessionDate: form.sessionDate,
      appointmentId: form.appointmentId || null,
      planId: form.planId || null,
      painLevel: form.painLevel === '' ? null : Number(form.painLevel),
      interventions,
      measurements: measurements.filter((m) => m.name.trim()),
    };
    await save.mutateAsync(note ? body : { ...body, patientId: patient.id });
    toast.success(note ? 'Draft saved' : 'Note saved as draft. Sign it when complete.');
    onClose();
  };

  const linkable = (history.data?.items ?? []).filter(
    (a) => (a.status === 'COMPLETED' || a.status === 'CHECKED_IN') && (!a.hasNote || a.id === note?.appointmentId),
  );

  return (
    <DialogContent
      size="xl"
      title={note ? 'Edit clinical note' : 'New clinical note'}
      description={`${patient.firstName} ${patient.lastName} · ${patient.mrn}`}
      footer={
        <>
          <span className="mr-auto text-xs text-muted">Saved as a draft. Sign from the notes list when complete.</span>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="note-form" loading={save.isPending}>
            Save draft
          </Button>
        </>
      }
    >
      <form id="note-form" onSubmit={submit} className="space-y-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Session date" required>
            <Input type="date" value={form.sessionDate} onChange={set('sessionDate')} />
          </Field>
          <Field label="Linked visit">
            <Select value={form.appointmentId} onChange={set('appointmentId')}>
              <option value="">None</option>
              {linkable.map((a) => (
                <option key={a.id} value={a.id}>
                  {fmtDate(a.startsAt)} · {APPOINTMENT_TYPE_LABELS[a.type]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Treatment plan">
            <Select value={form.planId} onChange={set('planId')}>
              <option value="">None</option>
              {plans.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.diagnosis}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <fieldset>
          <legend className="text-[0.8125rem] font-medium text-fg-2">Pain today (0 = none, 10 = worst imaginable)</legend>
          <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup">
            {Array.from({ length: 11 }, (_, i) => String(i)).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={form.painLevel === v}
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    painLevel: f.painLevel === v ? '' : v,
                  }))
                }
                className={cn(
                  'size-9 rounded-lg border text-sm font-medium tabular transition-colors',
                  form.painLevel === v
                    ? 'border-primary bg-primary text-primary-fg'
                    : 'border-border bg-surface hover:border-border-strong',
                )}
              >
                {v}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 md:grid-cols-2">
          {SOAP.map((s) => (
            <Field key={s.key} label={s.label} hint={s.hint}>
              <Textarea rows={4} value={form[s.key]} onChange={set(s.key)} />
            </Field>
          ))}
        </div>

        <Field label="Interventions">
          <TagInput value={interventions} onChange={setInterventions} placeholder="Add intervention" suggestions={INTERVENTIONS} />
        </Field>

        <fieldset>
          <legend className="mb-2 text-[0.8125rem] font-medium text-fg-2">Outcome measurements</legend>
          <div className="space-y-2">
            {measurements.map((m, i) => (
              <div key={i} className="grid grid-cols-[1fr_110px_90px_auto] gap-2">
                <Input
                  value={m.name}
                  placeholder="e.g. Knee flexion (R)"
                  aria-label="Measurement"
                  onChange={(e) => setMeasurements((ms) => ms.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                />
                <Input
                  type="number"
                  value={m.value}
                  aria-label="Value"
                  onChange={(e) => setMeasurements((ms) => ms.map((x, j) => (j === i ? { ...x, value: Number(e.target.value) } : x)))}
                />
                <Input
                  value={m.unit}
                  placeholder="°"
                  aria-label="Unit"
                  onChange={(e) => setMeasurements((ms) => ms.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))}
                />
                <Button
                  variant="danger-ghost"
                  size="icon"
                  onClick={() => setMeasurements((ms) => ms.filter((_, j) => j !== i))}
                  aria-label="Remove measurement"
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => setMeasurements((ms) => [...ms, { name: '', value: 0, unit: '°' }])}
          >
            <Plus /> Add measurement
          </Button>
        </fieldset>
      </form>
    </DialogContent>
  );
}
