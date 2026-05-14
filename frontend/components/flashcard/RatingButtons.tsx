'use client';

import { Button } from '@/components/ui/button';
import { useLanguageStore } from '@/lib/store/language.store';

type Rating = 'Easy' | 'Medium' | 'Hard';

interface RatingButtonsProps {
  onRate: (rating: Rating) => void;
  disabled?: boolean;
}

export function RatingButtons({ onRate, disabled }: RatingButtonsProps) {
  const { t } = useLanguageStore();

  return (
    <div className="flex gap-3 justify-center" role="group" aria-label={t('Đánh giá độ khó', 'Rate difficulty')}>
      <Button
        variant="outline"
        className="flex-1 border-red-300 text-red-600 hover:bg-red-50 hover:border-red-400 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950"
        onClick={() => onRate('Hard')}
        disabled={disabled}
        aria-label={t('Khó — ôn lại sớm hơn', 'Hard — review sooner')}
      >
        {t('Khó', 'Hard')}
      </Button>
      <Button
        variant="outline"
        className="flex-1 border-yellow-300 text-yellow-600 hover:bg-yellow-50 hover:border-yellow-400 dark:border-yellow-800 dark:text-yellow-400 dark:hover:bg-yellow-950"
        onClick={() => onRate('Medium')}
        disabled={disabled}
        aria-label={t('Bình thường — giữ nguyên lịch', 'Medium — keep schedule')}
      >
        {t('Bình thường', 'Medium')}
      </Button>
      <Button
        variant="outline"
        className="flex-1 border-green-300 text-green-600 hover:bg-green-50 hover:border-green-400 dark:border-green-800 dark:text-green-400 dark:hover:bg-green-950"
        onClick={() => onRate('Easy')}
        disabled={disabled}
        aria-label={t('Dễ — ôn lại muộn hơn', 'Easy — review later')}
      >
        {t('Dễ', 'Easy')}
      </Button>
    </div>
  );
}
