'use client';

import { useReportWebVitals } from 'next/web-vitals';
import { reportWebVital } from '@/lib/performance';

/**
 * WebVitalsReporter — automatically reports Core Web Vitals.
 * Include this component in the root layout.
 */
export function WebVitalsReporter() {
  useReportWebVitals((metric) => {
    reportWebVital({
      name: metric.name,
      value: metric.value,
      rating: metric.rating as 'good' | 'needs-improvement' | 'poor',
      delta: metric.delta,
      id: metric.id,
    });
  });

  return null;
}
