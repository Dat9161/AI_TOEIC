'use client';

import { useLanguageStore } from '@/lib/store/language.store';

interface PartData {
  partNumber: number;
  accuracy: number;
}

interface PartBreakdownProps {
  data: PartData[];
}

const PART_NAMES: Record<number, { vi: string; en: string }> = {
  1: { vi: 'Part 1\nHình ảnh', en: 'Part 1\nPhotos' },
  2: { vi: 'Part 2\nHỏi đáp', en: 'Part 2\nQ&R' },
  3: { vi: 'Part 3\nHội thoại', en: 'Part 3\nConv.' },
  4: { vi: 'Part 4\nBài nói', en: 'Part 4\nTalks' },
  5: { vi: 'Part 5\nĐiền từ', en: 'Part 5\nSent.' },
  6: { vi: 'Part 6\nĐoạn văn', en: 'Part 6\nText' },
  7: { vi: 'Part 7\nĐọc hiểu', en: 'Part 7\nReading' },
};

export function PartBreakdown({ data }: PartBreakdownProps) {
  const { language, t } = useLanguageStore();

  if (data.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-4">
        {t('Chưa có dữ liệu', 'No data yet')}
      </p>
    );
  }

  return (
    <div
      className="space-y-2"
      role="list"
      aria-label={t('Accuracy theo từng Part', 'Accuracy per Part')}
    >
      {data.map((item) => {
        const name = PART_NAMES[item.partNumber];
        const label = name ? (language === 'vi' ? name.vi : name.en).replace('\n', ' ') : `Part ${item.partNumber}`;
        const color =
          item.accuracy >= 70
            ? 'bg-green-500'
            : item.accuracy >= 50
            ? 'bg-yellow-500'
            : 'bg-red-500';

        return (
          <div key={item.partNumber} className="flex items-center gap-3" role="listitem">
            <span className="w-20 text-xs text-muted-foreground flex-shrink-0">{label}</span>
            <div className="flex-1 h-5 bg-muted rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${color}`}
                style={{ width: `${item.accuracy}%` }}
                role="progressbar"
                aria-valuenow={item.accuracy}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${label}: ${item.accuracy}%`}
              />
            </div>
            <span className="w-10 text-right text-xs font-medium tabular-nums">
              {item.accuracy.toFixed(0)}%
            </span>
          </div>
        );
      })}
    </div>
  );
}
