'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BarChart2, BookOpen, CreditCard, Target, TrendingUp, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AccuracyChart } from '@/components/analytics/AccuracyChart';
import { PartBreakdown } from '@/components/analytics/PartBreakdown';
import { WeakAreasPanel } from '@/components/analytics/WeakAreasPanel';
import { useLanguageStore } from '@/lib/store/language.store';
import api from '@/lib/api';
import type { ApiResponse, DashboardData } from '@/lib/types';

type TimeRange = '7d' | '30d' | '90d' | 'all';

interface ProgressData {
  timeRange: TimeRange;
  accuracyPerPart: Array<{ partNumber: number; accuracy: number; totalAnswers: number }>;
  dailyAccuracy: Array<{ date: string; accuracy: number }>;
}

interface RecommendationData {
  weakParts: Array<{ partNumber: number; accuracy: number; totalAnswers: number }>;
  recommendations: Array<{ partNumber: number; accuracy: number; message: string }>;
}

export default function DashboardPage() {
  const { t } = useLanguageStore();
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');

  const { data: dashboard, isLoading: dashLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<DashboardData>>('/analytics/dashboard');
      return res.data.data;
    },
  });

  const { data: progress } = useQuery({
    queryKey: ['progress', timeRange],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProgressData>>(`/analytics/progress?timeRange=${timeRange}`);
      return res.data.data;
    },
  });

  const { data: recommendations } = useQuery({
    queryKey: ['recommendations'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<RecommendationData>>('/analytics/recommendations');
      return res.data.data;
    },
  });

  const timeRangeOptions: { value: TimeRange; labelVi: string; labelEn: string }[] = [
    { value: '7d', labelVi: '7 ngày', labelEn: '7 days' },
    { value: '30d', labelVi: '30 ngày', labelEn: '30 days' },
    { value: '90d', labelVi: '90 ngày', labelEn: '90 days' },
    { value: 'all', labelVi: 'Tất cả', labelEn: 'All time' },
  ];

  if (dashLoading) {
    return (
      <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label={t('Đang tải...', 'Loading...')} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('Thống kê', 'Analytics')}</h1>
        <div className="flex gap-2">
          <Link href="/practice">
            <Button size="sm">{t('Luyện tập', 'Practice')}</Button>
          </Link>
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="flex flex-col items-center p-4">
            <BarChart2 className="mb-1 h-5 w-5 text-primary" aria-hidden="true" />
            <p className="text-2xl font-bold">{dashboard?.totalSessions ?? 0}</p>
            <p className="text-xs text-muted-foreground text-center">{t('Tổng sessions', 'Total sessions')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col items-center p-4">
            <Target className="mb-1 h-5 w-5 text-primary" aria-hidden="true" />
            <p className="text-2xl font-bold">
              {dashboard?.overallAccuracyTrend?.length
                ? `${dashboard.overallAccuracyTrend[dashboard.overallAccuracyTrend.length - 1]?.accuracy.toFixed(0)}%`
                : '—'}
            </p>
            <p className="text-xs text-muted-foreground text-center">{t('Accuracy gần nhất', 'Latest accuracy')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col items-center p-4">
            <BookOpen className="mb-1 h-5 w-5 text-primary" aria-hidden="true" />
            <p className="text-2xl font-bold">{dashboard?.totalVocabularySaved ?? 0}</p>
            <p className="text-xs text-muted-foreground text-center">{t('Từ vựng đã lưu', 'Words saved')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col items-center p-4">
            <CreditCard className="mb-1 h-5 w-5 text-primary" aria-hidden="true" />
            <p className="text-2xl font-bold">{dashboard?.cardsDueToday ?? 0}</p>
            <p className="text-xs text-muted-foreground text-center">{t('Cards cần ôn', 'Cards due')}</p>
          </CardContent>
        </Card>
      </div>

      {/* Accuracy trend */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
              {t('Xu hướng accuracy', 'Accuracy trend')}
            </CardTitle>
            <div className="flex gap-1" role="group" aria-label={t('Chọn khoảng thời gian', 'Select time range')}>
              {timeRangeOptions.map((opt) => (
                <Button
                  key={opt.value}
                  variant={timeRange === opt.value ? 'default' : 'ghost'}
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => setTimeRange(opt.value)}
                  aria-pressed={timeRange === opt.value}
                >
                  {t(opt.labelVi, opt.labelEn)}
                </Button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <AccuracyChart
            data={progress?.dailyAccuracy ?? dashboard?.overallAccuracyTrend ?? []}
            height={140}
          />
        </CardContent>
      </Card>

      {/* Accuracy per Part */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart2 className="h-4 w-4 text-primary" aria-hidden="true" />
            {t('Accuracy theo Part', 'Accuracy per Part')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <PartBreakdown data={progress?.accuracyPerPart ?? dashboard?.accuracyPerPart ?? []} />
        </CardContent>
      </Card>

      {/* Weak areas */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {t('Khu vực cần cải thiện', 'Areas for Improvement')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <WeakAreasPanel weakAreas={recommendations?.weakParts ?? []} />
        </CardContent>
      </Card>
    </div>
  );
}
