'use client';

import Link from 'next/link';
import { CheckCircle2, XCircle, Clock, Target, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLanguageStore } from '@/lib/store/language.store';
import type { Session } from '@/lib/types';

interface SessionSummaryProps {
  session: Session;
  estimatedScore?: number;
  onReview?: () => void;
}

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function SessionSummary({ session, estimatedScore, onReview }: SessionSummaryProps) {
  const { t } = useLanguageStore();

  const accuracy = session.accuracyPercentage ?? 0;
  const isGood = accuracy >= 70;
  const isOk = accuracy >= 50;

  return (
    <div className="mx-auto max-w-lg space-y-6 py-8 px-4">
      {/* Header */}
      <div className="text-center">
        <div
          className={`mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full ${
            isGood ? 'bg-green-100 dark:bg-green-950' : isOk ? 'bg-yellow-100 dark:bg-yellow-950' : 'bg-red-100 dark:bg-red-950'
          }`}
        >
          <Trophy
            className={`h-8 w-8 ${
              isGood ? 'text-green-600 dark:text-green-400' : isOk ? 'text-yellow-600 dark:text-yellow-400' : 'text-red-600 dark:text-red-400'
            }`}
            aria-hidden="true"
          />
        </div>
        <h1 className="text-2xl font-bold">
          {t('Kết quả', 'Results')}
        </h1>
        <p className="text-muted-foreground">
          {session.sessionType === 'FULL_TEST'
            ? t('Thi thử hoàn thành', 'Full test completed')
            : t('Luyện tập hoàn thành', 'Practice session completed')}
        </p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardContent className="flex flex-col items-center justify-center p-4">
            <Target className="mb-1 h-5 w-5 text-primary" aria-hidden="true" />
            <p className="text-2xl font-bold">{accuracy.toFixed(1)}%</p>
            <p className="text-xs text-muted-foreground">{t('Độ chính xác', 'Accuracy')}</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col items-center justify-center p-4">
            <Clock className="mb-1 h-5 w-5 text-primary" aria-hidden="true" />
            <p className="text-2xl font-bold">{formatTime(session.timeTakenSeconds ?? 0)}</p>
            <p className="text-xs text-muted-foreground">{t('Thời gian', 'Time taken')}</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col items-center justify-center p-4">
            <CheckCircle2 className="mb-1 h-5 w-5 text-green-500" aria-hidden="true" />
            <p className="text-2xl font-bold text-green-600 dark:text-green-400">
              {session.correctCount}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('Câu đúng', 'Correct')} / {session.totalQuestions}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col items-center justify-center p-4">
            <XCircle className="mb-1 h-5 w-5 text-destructive" aria-hidden="true" />
            <p className="text-2xl font-bold text-destructive">{session.incorrectCount}</p>
            <p className="text-xs text-muted-foreground">
              {t('Câu sai', 'Incorrect')} / {session.totalQuestions}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* TOEIC estimated score */}
      {estimatedScore !== undefined && (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-center text-sm font-medium text-muted-foreground">
              {t('Điểm TOEIC ước tính', 'Estimated TOEIC Score')}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-center">
            <p className="text-4xl font-bold text-primary">{estimatedScore}</p>
            <p className="text-xs text-muted-foreground mt-1">/ 990</p>
          </CardContent>
        </Card>
      )}

      {/* Actions */}
      <div className="flex flex-col gap-2 sm:flex-row">
        {onReview && (
          <Button variant="outline" className="flex-1" onClick={onReview}>
            {t('Xem lại bài làm', 'Review answers')}
          </Button>
        )}
        <Link href="/practice" className="flex-1">
          <Button className="w-full">
            {t('Luyện tập tiếp', 'Practice again')}
          </Button>
        </Link>
      </div>

      <div className="text-center">
        <Link href="/dashboard" className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground">
          {t('Xem thống kê', 'View analytics')}
        </Link>
      </div>
    </div>
  );
}
