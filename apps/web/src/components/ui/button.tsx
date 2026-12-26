import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { twMerge } from 'tailwind-merge';
import { clsx } from 'clsx';
import type { ComponentProps } from 'react';
const styles = cva('btn', {
  variants: {
    variant: { primary: 'primary', outline: 'outline-btn', ghost: 'ghost', danger: 'danger' },
    size: { sm: 'small', lg: 'large', icon: 'icon', default: '' },
  },
  defaultVariants: { variant: 'primary', size: 'default' },
});
export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof styles> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={twMerge(clsx(styles({ variant, size }), className))} {...props} />;
}
