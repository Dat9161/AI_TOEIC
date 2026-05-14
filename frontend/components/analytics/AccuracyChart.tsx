'use client';

import { useLanguageStore } from '@/lib/store/language.store';

interface DataPoint {
  date: string;
  accuracy: number;
}

interface AccuracyChartProps {
  data: DataPoint[];
  height?: number;
}

export function AccuracyChart({ data, height = 120 }: AccuracyChartProps) {
  const { t } = useLanguageStore();

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-sm text-muted-foreground"
        style={{ height }}
      >
        {t('Chưa có dữ liệu', 'No data yet')}
      </div>
    );
  }

  const maxAccuracy = 100;
  const minAccuracy = 0;
  const range = maxAccuracy - minAccuracy;
  const width = 600;
  const padding = { top: 10, right: 10, bottom: 24, left: 36 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const points = data.map((d, i) => ({
    x: padding.left + (i / Math.max(data.length - 1, 1)) * chartWidth,
    y: padding.top + chartHeight - ((d.accuracy - minAccuracy) / range) * chartHeight,
    accuracy: d.accuracy,
    date: d.date,
  }));

  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');

  const areaD = `${pathD} L ${points[points.length - 1].x} ${padding.top + chartHeight} L ${points[0].x} ${padding.top + chartHeight} Z`;

  // Y-axis labels
  const yLabels = [0, 25, 50, 75, 100];

  return (
    <div role="img" aria-label={t('Biểu đồ accuracy theo thời gian', 'Accuracy over time chart')}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        style={{ height }}
        aria-hidden="true"
      >
        {/* Y-axis grid lines and labels */}
        {yLabels.map((label) => {
          const y = padding.top + chartHeight - ((label - minAccuracy) / range) * chartHeight;
          return (
            <g key={label}>
              <line
                x1={padding.left}
                y1={y}
                x2={padding.left + chartWidth}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.1}
                strokeWidth={1}
              />
              <text
                x={padding.left - 4}
                y={y + 4}
                textAnchor="end"
                fontSize={10}
                fill="currentColor"
                opacity={0.5}
              >
                {label}%
              </text>
            </g>
          );
        })}

        {/* Area fill */}
        <path d={areaD} fill="hsl(var(--primary))" fillOpacity={0.1} />

        {/* Line */}
        <path
          d={pathD}
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Data points */}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={3}
            fill="hsl(var(--primary))"
          >
            <title>{`${p.date}: ${p.accuracy}%`}</title>
          </circle>
        ))}

        {/* X-axis labels (show first, middle, last) */}
        {[0, Math.floor(data.length / 2), data.length - 1]
          .filter((i, idx, arr) => arr.indexOf(i) === idx && i < data.length)
          .map((i) => (
            <text
              key={i}
              x={points[i].x}
              y={height - 4}
              textAnchor="middle"
              fontSize={9}
              fill="currentColor"
              opacity={0.5}
            >
              {data[i].date.slice(5)} {/* MM-DD */}
            </text>
          ))}
      </svg>
    </div>
  );
}
