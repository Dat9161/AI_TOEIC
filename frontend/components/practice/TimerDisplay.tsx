'use client';

import { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useLanguageStore } from '@/lib/store/language.store';

interface TimerDisplayProps {
  /** Total seconds remaining */
  secondsRemaining: number;
  /** Called every second with updated remaining seconds */
  onTick?: (remaining: number) => void;
  /** Called when timer reaches 0 */
  onExpire?: () => void;
  /** Seconds threshold below which to show warning color (default: 300 = 5 min) */
  warningThreshold?: number;
  /** Seconds threshold below which to show danger color (default: 60 = 1 min) */
  dangerThreshold?: number;
  className?: string;
}

export function TimerDisplay({
  secondsRemaining,
  onTick,
  onExpire,
  warningThreshold = 300,
  dangerThreshold = 60,
  className,
}: TimerDisplayProps) {
  const { t } = useLanguageStore();
  const [remaining, setRemaining] = useState(secondsRemaining);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onTickRef = useRef(onTick);
  const onExpireRef = useRef(onExpire);

  // Keep refs up to date without restarting the interval
  useEffect(() => { onTickRef.current = onTick; }, [onTick]);
  useEffect(() => { onExpireRef.current = onExpire; }, [onExpire]);

  // Sync when prop changes (e.g., resume from checkpoint)
  useEffect(() => {
    setRemaining(secondsRemaining);
  }, [secondsRemaining]);

  useEffect(() => {
    if (remaining <= 0) {
      onExpireRef.current?.();
      return;
    }

    intervalRef.current = setInterval(() => {
      setRemaining((prev) => {
        const next = prev - 1;
        onTickRef.current?.(next);
        if (next <= 0) {
          clearInterval(intervalRef.current!);
          onExpireRef.current?.();
        }
        return next;
      });
    }, 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []); // Only run once on mount

  const hours = Math.floor(remaining / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  const seconds = remaining % 60;

  const formatted = hours > 0
    ? `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
    : `${minutes}:${seconds.toString().padStart(2, '0')}`;

  const isWarning = remaining <= warningThreshold && remaining > dangerThreshold;
  const isDanger = remaining <= dangerThreshold;

  return (
    <div
      className={cn(
        'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-mono font-semibold tabular-nums transition-colors',
        isDanger
          ? 'bg-destructive/10 text-destructive animate-pulse'
          : isWarning
          ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-950 dark:text-yellow-300'
          : 'bg-muted text-muted-foreground',
        className,
      )}
      role="timer"
      aria-live={isDanger ? 'assertive' : 'off'}
      aria-label={`${t('Thời gian còn lại', 'Time remaining')}: ${formatted}`}
    >
      <Clock className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
      <span>{formatted}</span>
    </div>
  );
}
