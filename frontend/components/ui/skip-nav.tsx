'use client';

/**
 * SkipNav — WCAG 2.1 SC 2.4.1 (Bypass Blocks)
 * Provides a keyboard-accessible skip link to jump to main content.
 * Visually hidden until focused.
 */
export function SkipNav({ targetId = 'main-content' }: { targetId?: string }) {
  return (
    <a
      href={`#${targetId}`}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground focus:shadow-lg focus:outline-none"
    >
      Skip to main content
    </a>
  );
}
