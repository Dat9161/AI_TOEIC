/**
 * Performance monitoring utilities
 * Tracks Core Web Vitals and custom metrics for the TOEIC Practice Platform.
 *
 * WCAG 2.1 SC 2.2.1 — Timing Adjustable: page load ≤ 3s on 10 Mbps
 */

// ─── Core Web Vitals reporting ────────────────────────────────────────────────

export interface WebVitalMetric {
  name: string;
  value: number;
  rating: 'good' | 'needs-improvement' | 'poor';
  delta: number;
  id: string;
}

/**
 * Thresholds for Core Web Vitals (Google's recommended values)
 */
const THRESHOLDS = {
  LCP: { good: 2500, poor: 4000 },   // Largest Contentful Paint (ms)
  FID: { good: 100, poor: 300 },      // First Input Delay (ms)
  CLS: { good: 0.1, poor: 0.25 },    // Cumulative Layout Shift (score)
  FCP: { good: 1800, poor: 3000 },   // First Contentful Paint (ms)
  TTFB: { good: 800, poor: 1800 },   // Time to First Byte (ms)
  INP: { good: 200, poor: 500 },     // Interaction to Next Paint (ms)
} as const;

function getRating(name: string, value: number): 'good' | 'needs-improvement' | 'poor' {
  const threshold = THRESHOLDS[name as keyof typeof THRESHOLDS];
  if (!threshold) return 'good';
  if (value <= threshold.good) return 'good';
  if (value <= threshold.poor) return 'needs-improvement';
  return 'poor';
}

/**
 * Report a web vital metric.
 * In production, send to analytics endpoint.
 */
export function reportWebVital(metric: WebVitalMetric): void {
  const rating = getRating(metric.name, metric.value);

  if (process.env.NODE_ENV === 'development') {
    const emoji = rating === 'good' ? '✅' : rating === 'needs-improvement' ? '⚠️' : '❌';
    console.log(`${emoji} [Web Vital] ${metric.name}: ${metric.value.toFixed(2)}ms (${rating})`);
  }

  // In production, send to analytics
  if (process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT) {
    const body = JSON.stringify({
      name: metric.name,
      value: metric.value,
      rating,
      delta: metric.delta,
      id: metric.id,
      url: window.location.href,
      timestamp: Date.now(),
    });

    // Use sendBeacon for non-blocking analytics
    if (navigator.sendBeacon) {
      navigator.sendBeacon(process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT, body);
    }
  }
}

// ─── Audio preload verification ───────────────────────────────────────────────

/**
 * Verify that audio preloading is working correctly.
 * Returns true if the audio element has buffered data.
 */
export function isAudioPreloaded(audioElement: HTMLAudioElement): boolean {
  if (!audioElement.src) return false;
  if (audioElement.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return true;
  if (audioElement.buffered.length > 0) return true;
  return false;
}

/**
 * Measure time to first audio byte (TTFAB).
 * Used to verify audio preloading performance.
 */
export function measureAudioLoadTime(src: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    const startTime = performance.now();

    audio.addEventListener('canplay', () => {
      const loadTime = performance.now() - startTime;
      resolve(loadTime);
    }, { once: true });

    audio.addEventListener('error', () => {
      reject(new Error(`Failed to load audio: ${src}`));
    }, { once: true });

    audio.src = src;
    audio.load();
  });
}

// ─── Page load performance check ─────────────────────────────────────────────

/**
 * Check if the current page meets the ≤ 3 second load time requirement.
 * Returns performance data for debugging.
 */
export function checkPageLoadPerformance(): {
  loadTime: number;
  meetsTarget: boolean;
  details: Record<string, number>;
} {
  if (typeof window === 'undefined' || !window.performance) {
    return { loadTime: 0, meetsTarget: true, details: {} };
  }

  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
  if (!nav) return { loadTime: 0, meetsTarget: true, details: {} };

  const loadTime = nav.loadEventEnd - nav.startTime;
  const TARGET_MS = 3000; // 3 seconds

  return {
    loadTime,
    meetsTarget: loadTime <= TARGET_MS,
    details: {
      dns: nav.domainLookupEnd - nav.domainLookupStart,
      tcp: nav.connectEnd - nav.connectStart,
      ttfb: nav.responseStart - nav.requestStart,
      download: nav.responseEnd - nav.responseStart,
      domParsing: nav.domContentLoadedEventEnd - nav.responseEnd,
      resourceLoad: nav.loadEventEnd - nav.domContentLoadedEventEnd,
    },
  };
}
