'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguageStore } from '@/lib/store/language.store';

interface WeakArea {
  partNumber: number;
  accuracy: number;
  totalAnswers: number;
}

interface WeakAreasPanelProps {
  weakAreas: WeakArea[];
}

export function WeakAreasPanel({ weakAreas }: WeakAreasPanelProps) {
  const { t } = useLanguageStore();

  if (weakAreas.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {t('Chưa đủ dữ liệu để xác định điểm yếu', 'Not enough data to identify weak areas')}
      </p>
    );
  }

  return (
    <div className="space-y-3" role="list" aria-label={t('Khu vực cần cải thiện', 'Areas for improvement')}>
      {weakAreas.map((area) => (
        <div
          key={area.partNumber}
          className="flex items-center justify-between gap-3 rounded-lg border border-yellow-200 bg-yellow-50 p-3 dark:border-yellow-800 dark:bg-yellow-950"
          role="listitem"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-yellow-600 dark:text-yellow-400 flex-shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-medium">
                Part {area.partNumber}
              </p>
              <p className="text-xs text-muted-foreground">
                {area.accuracy.toFixed(1)}% {t('chính xác', 'accuracy')} · {area.totalAnswers} {t('câu', 'questions')}
              </p>
            </div>
          </div>
          <Link
            href={`/practice?parts=${area.partNumber}`}
            aria-label={`${t('Luyện tập Part', 'Practice Part')} ${area.partNumber}`}
          >
            <Button variant="outline" size="sm" className="gap-1 text-xs">
              {t('Luyện tập', 'Practice')}
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      ))}
    </div>
  );
}
