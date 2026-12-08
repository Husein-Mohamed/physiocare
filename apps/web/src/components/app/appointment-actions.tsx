'use client';

import { APPOINTMENT_TRANSITIONS, type Appointment, type AppointmentStatus } from '@physio/shared';
import { CalendarClock, Check, CheckCheck, FilePen, LogIn, MoreHorizontal, UserX, XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/form';
import { Dialog, DialogContent, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/ui/primitives';
import { useAppointmentStatus } from '@/lib/queries';
import { AppointmentDialog } from './appointment-dialog';
import { useSession } from './session';

/**
 * Primary next step as a button (Check in → Complete) plus a menu with the
 * remaining allowed transitions. Only valid transitions are ever offered.
 */
export function AppointmentActions({
  appointment: a,
  compact,
  collapseLabel,
}: {
  appointment: Appointment;
  compact?: boolean;
  /**
   * Inside an @container, hide the button label (still read out) when the container is narrow:
   * `true` below 22rem, `'row'` below 32rem for full-width list rows that also show a name and time.
   */
  collapseLabel?: boolean | 'row';
}) {
  const router = useRouter();
  const { canWriteClinical } = useSession();
  const status = useAppointmentStatus();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [reason, setReason] = useState('');

  const labelClass = collapseLabel === 'row' ? 'sr-only @[32rem]:not-sr-only' : collapseLabel ? 'sr-only @[22rem]:not-sr-only' : undefined;
  const label = (text: string) => <span className={labelClass}>{text}</span>;

  const allowed = APPOINTMENT_TRANSITIONS[a.status];
  const can = (s: AppointmentStatus) => allowed.includes(s);
  const set = (s: AppointmentStatus, message: string) =>
    status.mutate({ id: a.id, status: s }, { onSuccess: () => toast.success(message) });

  const writeNote = () => router.push(`/patients/${a.patientId}?tab=notes&appointment=${a.id}`);

  const primary = can('CHECKED_IN') ? (
    <Button size="sm" variant="soft" onClick={() => set('CHECKED_IN', `${a.patient.firstName} checked in`)} loading={status.isPending}>
      <LogIn /> {label('Check in')}
    </Button>
  ) : can('COMPLETED') ? (
    <Button size="sm" onClick={() => set('COMPLETED', 'Visit completed')} loading={status.isPending}>
      <CheckCheck /> {label('Complete')}
    </Button>
  ) : a.status === 'COMPLETED' && !a.hasNote && canWriteClinical ? (
    <Button size="sm" variant="soft" onClick={writeNote}>
      <FilePen /> {label('Write note')}
    </Button>
  ) : null;

  const hasMenu = allowed.length > 0 || (a.status === 'COMPLETED' && canWriteClinical);

  return (
    <div className="flex items-center gap-1.5">
      {primary}
      {hasMenu && (
        <Menu>
          <MenuTrigger asChild>
            <Button variant="ghost" size={compact ? 'icon-sm' : 'icon'} aria-label="More actions">
              <MoreHorizontal />
            </Button>
          </MenuTrigger>
          <MenuContent>
            {can('CONFIRMED') && (
              <MenuItem onSelect={() => set('CONFIRMED', 'Appointment confirmed')}>
                <Check /> Mark confirmed
              </MenuItem>
            )}
            {(a.status === 'SCHEDULED' || a.status === 'CONFIRMED') && (
              <MenuItem onSelect={() => setEditOpen(true)}>
                <CalendarClock /> Reschedule / edit
              </MenuItem>
            )}
            {a.status === 'COMPLETED' && canWriteClinical && (
              <MenuItem onSelect={writeNote}>
                <FilePen /> {a.hasNote ? 'View clinical note' : 'Write clinical note'}
              </MenuItem>
            )}
            {(can('NO_SHOW') || can('CANCELLED')) && <MenuSeparator />}
            {can('NO_SHOW') && (
              <MenuItem onSelect={() => set('NO_SHOW', 'Marked as no-show')}>
                <UserX /> Mark no-show
              </MenuItem>
            )}
            {can('CANCELLED') && (
              <MenuItem destructive onSelect={() => setCancelOpen(true)}>
                <XCircle /> Cancel appointment
              </MenuItem>
            )}
          </MenuContent>
        </Menu>
      )}

      <AppointmentDialog open={editOpen} onOpenChange={setEditOpen} appointment={a} />

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent
          size="sm"
          title="Cancel appointment?"
          description={`${a.patient.firstName} ${a.patient.lastName}'s booking will be released. This can't be undone.`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setCancelOpen(false)}>
                Keep appointment
              </Button>
              <Button
                variant="danger"
                disabled={!reason.trim()}
                loading={status.isPending}
                onClick={() =>
                  status.mutate(
                    {
                      id: a.id,
                      status: 'CANCELLED',
                      cancellationReason: reason.trim(),
                    },
                    {
                      onSuccess: () => {
                        toast.success('Appointment cancelled');
                        setCancelOpen(false);
                        setReason('');
                      },
                    },
                  )
                }
              >
                Cancel appointment
              </Button>
            </>
          }
        >
          <Field label="Reason" required hint="Recorded on the appointment for reporting.">
            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Patient unwell" />
          </Field>
        </DialogContent>
      </Dialog>
    </div>
  );
}
