'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AccuracyChart } from '@/components/analytics/AccuracyChart';
import { PartBreakdown } from '@/components/analytics/PartBreakdown';
import { useLanguageStore } from '@/lib/store/language.store';
import api from '@/lib/api';
import type { ApiResponse } from '@/lib/types';

type TimeRange = '7d' | '30d' | '90d' | 'all';

interface ProgressData {
  timeRange: TimeRange;
  accuracyPerPart: Array<{ partNumber: number; accuracy: number; totalAnswers: number }>;
  dailyAccuracy: Array<{ date: string; accuracy: number }>;
}

export default function ProgressPage() {
  const { t } = useLanguageStore();
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');

  const { data: progress, isLoading } = useQuery({
    queryKey: ['progress', timeRange],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProgressData>>(`/analytics/progress?timeRange=${timeRange}`);
      return res.data.data;
    },
  });

  const timeRangeOptions: { value: TimeRange; labelVi: string; labelEn: string }[] = [
    { value: '7d', labelVi: '7 ngày', labelEn: '7 days' },
    { value: '30d', labelVi: '30 ngày', labelEn: '30 days' },
    { value: '90d', labelVi: '90 ngày', labelEn: '90 days' },
    { value: 'all', labelVi: 'Tất cả', labelEn: 'All time' },
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/dashboard">
          <Button variant="ghost" size="icon" aria-label={t('Quay lại', 'Back')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Link>
        <h1 className="text-2xl font-bold">{t('Báo cáo tiến độ', 'Progress Report')}</h1>
      </div>

      {/* Time range selector */}
      <div className="flex gap-2 flex-wrap" role="group" aria-label={t('Chọn khoảng thời gian', 'Select time range')}>
        {timeRangeOptions.map((opt) => (
          <Button
            key={opt.value}
            variant={timeRange === opt.value ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTimeRange(opt.value)}
            aria-pressed={timeRange === opt.value}
          >
            {t(opt.labelVi, opt.labelEn)}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label={t('Đang tải...', 'Loading...')} />
        </div>
      ) : (
        <>
          {/* Daily accuracy trend */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{t('Accuracy theo ngày', 'Daily accuracy')}</CardTitle>
            </CardHeader>
            <CardContent>
              <AccuracyChart data={progress?.dailyAccuracy ?? []} height={160} />
            </CardContent>
          </Card>

          {/* Per-part breakdown */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{t('Accuracy theo Part', 'Accuracy per Part')}</CardTitle>
            </CardHeader>
            <CardContent>
              <PartBreakdown data={progress?.accuracyPerPart ?? []} />
            </CardContent>
          </Card>

          {/* Summary table */}
          {(progress?.accuracyPerPart?.length ?? 0) > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{t('Chi tiết theo Part', 'Part details')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm" aria-label={t('Bảng chi tiết accuracy theo Part', 'Part accuracy detail table')}>
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left py-2 font-medium text-muted-foreground">Part</th>
                        <th className="text-right py-2 font-medium text-muted-foreground">{t('Số câu', 'Questions')}</th>
                        <th className="text-right py-2 font-medium text-muted-foreground">Accuracy</th>
                      </tr>
                    </thead>
                    <tbody>
                      {progress?.accuracyPerPart.map((item) => (
                        <tr key={item.partNumber} className="border-b border-border/50">
                          <td className="py-2">Part {item.partNumber}</td>
                          <td className="py-2 text-right text-muted-foreground">{item.totalAnswers}</td>
                          <td className="py-2 text-right font-medium">
                            <span
                              className={
                                item.accuracy >= 70
                                  ? 'text-green-600 dark:text-green-400'
                                  : item.accuracy >= 50
                                  ? 'text-yellow-600 dark:text-yellow-400'
                                  : 'text-red-600 dark:text-red-400'
                              }
                            >
                              {item.accuracy.toFixed(1)}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
