'use client';

import type { Patient } from '@physio/shared';
import { CalendarX2, ClipboardCheck, Dumbbell } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/primitives';
import { useDischargePatient } from '@/lib/queries';

const EFFECTS = [
  { icon: ClipboardCheck, text: 'Open treatment plans are marked completed, ending today.' },
  { icon: Dumbbell, text: 'Active home exercise programmes are ended.' },
  { icon: CalendarX2, text: 'Upcoming bookings are cancelled with the reason “Patient discharged”.' },
];

export function DischargeDialog({ patient, open, onOpenChange }: { patient: Patient; open: boolean; onOpenChange: (o: boolean) => void }) {
  const discharge = useDischargePatient(patient.id);

  const confirm = async () => {
    const r = await discharge.mutateAsync();
    const parts = [
      r.plansClosed && `${r.plansClosed} ${r.plansClosed === 1 ? 'plan' : 'plans'} completed`,
      r.appointmentsCancelled && `${r.appointmentsCancelled} ${r.appointmentsCancelled === 1 ? 'booking' : 'bookings'} cancelled`,
    ].filter(Boolean);
    toast.success(`${patient.firstName} ${patient.lastName} discharged`, { description: parts.join(' · ') || undefined });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="sm"
        title={`Discharge ${patient.firstName} ${patient.lastName}?`}
        description="Use this when treatment has finished. The full record is kept, and you can reactivate the patient later by editing their details."
        footer={
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirm()} loading={discharge.isPending}>
              Discharge patient
            </Button>
          </>
        }
      >
        <ul className="space-y-2.5">
          {EFFECTS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex gap-3 text-sm text-fg-2">
              <Icon className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
              {text}
            </li>
          ))}
        </ul>
        <p className="mt-4 rounded-lg bg-surface-2 px-3 py-2.5 text-[0.8125rem] text-fg-2">
          Tip: print the{' '}
          <Link href={`/patients/${patient.id}/report`} className="font-medium text-primary-ink hover:underline">
            progress report
          </Link>{' '}
          first to send to the patient or their referring physician.
        </p>
      </DialogContent>
    </Dialog>
  );
}
