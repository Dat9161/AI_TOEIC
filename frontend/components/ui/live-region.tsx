'use client';

import { useEffect, useRef } from 'react';

/**
 * LiveRegion — announces dynamic content changes to screen readers.
 * WCAG 2.1 SC 4.1.3 (Status Messages)
 *
 * Use 'polite' for non-urgent updates (e.g., search results loaded).
 * Use 'assertive' for urgent updates (e.g., errors, time-sensitive alerts).
 */
interface LiveRegionProps {
  message: string;
  politeness?: 'polite' | 'assertive';
  clearAfterMs?: number;
}

export function LiveRegion({
  message,
  politeness = 'polite',
  clearAfterMs = 5000,
}: LiveRegionProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!message || !ref.current) return;

    // Briefly clear then re-set to ensure screen readers announce the change
    ref.current.textContent = '';
    const timer = setTimeout(() => {
      if (ref.current) ref.current.textContent = message;
    }, 50);

    const clearTimer = clearAfterMs
      ? setTimeout(() => {
          if (ref.current) ref.current.textContent = '';
        }, clearAfterMs + 50)
      : null;

    return () => {
      clearTimeout(timer);
      if (clearTimer) clearTimeout(clearTimer);
    };
  }, [message, clearAfterMs]);

  return (
    <div
      ref={ref}
      role="status"
      aria-live={politeness}
      aria-atomic="true"
      className="sr-only"
    />
  );
}
