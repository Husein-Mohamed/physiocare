'use client';

import { Activity } from 'lucide-react';
import { useClinicSettings } from '@/lib/queries';

/** Clinic name, contact details and logo mark, as printed at the top of invoices and reports. */
export function ClinicLetterhead() {
  const clinic = useClinicSettings().data;
  const contact = [clinic?.phone, clinic?.email].filter(Boolean).join(' · ');
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-fg print:border print:border-black print:bg-transparent print:text-black">
        <Activity className="size-5" strokeWidth={2.5} aria-hidden="true" />
      </span>
      <div className="min-w-0 text-[0.8125rem] leading-snug text-muted">
        <p className="text-[0.9375rem] font-semibold text-fg">{clinic?.name ?? 'PhysioCare Clinic'}</p>
        {clinic?.address && <p className="whitespace-pre-line">{clinic.address}</p>}
        {contact && <p>{contact}</p>}
        {clinic?.taxId && <p>Tax no. {clinic.taxId}</p>}
      </div>
    </div>
  );
}

export function ClinicFooterNote() {
  const footer = useClinicSettings().data?.invoiceFooter;
  return footer ? <p className="mt-8 text-center text-xs text-muted">{footer}</p> : null;
}
