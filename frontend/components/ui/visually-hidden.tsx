import { cn } from '@/lib/utils';

/**
 * VisuallyHidden — renders content that is visually hidden but accessible to screen readers.
 * WCAG 2.1 SC 1.3.1 (Info and Relationships)
 */
export function VisuallyHidden({
  children,
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn('sr-only', className)}
      {...props}
    >
      {children}
    </span>
  );
}
