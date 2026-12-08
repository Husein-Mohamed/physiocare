import { ChevronDown } from 'lucide-react';
import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  cloneElement,
  isValidElement,
} from 'react';
import { cn } from '@/lib/utils';

/**
 * Shared look for every text control: a soft inset field that brightens on hover and gets a
 * blue border plus a wide, soft focus halo. Errors swap both for the danger colour.
 */
const control = [
  'w-full rounded-[0.625rem] border border-border-strong/75 bg-surface px-3.5 text-sm text-fg',
  'shadow-[inset_0_1px_2px_rgb(11_27_29/0.05)] transition-[border-color,box-shadow,background-color] duration-150',
  'placeholder:text-muted/65 hover:border-border-strong',
  'focus:border-primary focus:shadow-none focus:ring-4 focus:ring-ring focus:outline-none',
  'disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-70',
  'aria-invalid:border-danger aria-invalid:focus:ring-danger/20',
].join(' ');

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn(control, 'h-10', className)} {...props} />
));
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, rows = 3, ...props }, ref) => (
    <textarea ref={ref} rows={rows} className={cn(control, 'min-h-20 resize-y py-2.5 leading-relaxed', className)} {...props} />
  ),
);
Textarea.displayName = 'Textarea';

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...props }, ref) => (
  <div className="relative">
    <select ref={ref} className={cn(control, 'h-10 cursor-pointer appearance-none pr-9', className)} {...props}>
      {children}
    </select>
    <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
  </div>
));
Select.displayName = 'Select';

/**
 * Label + control + hint/error, wired for accessibility: the control receives
 * id, aria-invalid and aria-describedby automatically.
 */
export function Field({
  label,
  hint,
  error,
  required,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactElement<Record<string, unknown>>;
}) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const control = isValidElement(children)
    ? cloneElement(children, {
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
        'aria-required': required || undefined,
      })
    : children;

  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-[0.8125rem] font-medium text-fg">
        {label}
        {required && (
          <span className="ml-0.5 text-danger" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {control}
      {error ? (
        <p id={`${id}-error`} className="text-[0.8125rem] text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[0.8125rem] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function FormSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-4 border-b border-border py-7 last:border-0 lg:grid-cols-[15rem_1fr]">
      <div>
        <h2 className="font-semibold text-fg">{title}</h2>
        {description && <p className="mt-1 text-[0.8125rem] text-muted">{description}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}
