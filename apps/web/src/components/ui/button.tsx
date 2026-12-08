import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';
import { Spinner } from './feedback';

export const buttonVariants = cva(
  [
    'relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-[0.625rem] font-medium',
    'transition-[background-color,border-color,color,box-shadow,filter,transform] duration-150 ease-out active:translate-y-px',
    'disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none [&_svg]:size-4 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        // Gradient body, inner top highlight and a tinted drop shadow give the main action real depth.
        primary: 'bg-linear-to-b from-primary-hi to-primary text-primary-fg shadow-primary hover:brightness-[1.07] active:brightness-95',
        secondary:
          'border border-border-strong/70 bg-surface text-fg shadow-xs hover:border-border-strong hover:bg-surface-2 active:bg-surface-3',
        ghost: 'text-fg-2 hover:bg-surface-2 hover:text-fg active:bg-surface-3',
        soft: 'bg-primary-soft text-primary-soft-fg ring-1 ring-primary/15 ring-inset hover:bg-primary/15 hover:ring-primary/25',
        danger: 'bg-linear-to-b from-danger-hi to-danger text-white shadow-danger hover:brightness-[1.07] active:brightness-95',
        'danger-ghost': 'text-danger hover:bg-danger-soft',
        link: 'h-auto px-0 text-primary-ink underline-offset-4 hover:underline active:translate-y-0',
      },
      size: {
        sm: 'h-8.5 px-3.5 text-[0.8125rem]',
        md: 'h-10 px-4.5 text-sm',
        lg: 'h-11.5 px-5.5 text-[0.9375rem]',
        icon: 'size-10',
        'icon-sm': 'size-8.5',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, loading, disabled, children, type = 'button', ...props }, ref) => {
    const Comp = asChild ? Slot.Root : 'button';
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading && <Spinner className="size-4" />}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = 'Button';
