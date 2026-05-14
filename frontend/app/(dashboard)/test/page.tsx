'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, FileText, Headphones, BookText, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useLanguageStore } from '@/lib/store/language.store';
import api from '@/lib/api';
import type { ApiResponse, Session } from '@/lib/types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

type TestFormat = 'L_R' | 'FOUR_SKILLS';

const TEST_OPTIONS = [
  {
    format: 'L_R' as TestFormat,
    titleVi: 'TOEIC Listening & Reading',
    titleEn: 'TOEIC Listening & Reading',
    descVi: '200 câu — 120 phút — Part 1–7',
    descEn: '200 questions — 120 minutes — Parts 1–7',
    parts: [1, 2, 3, 4, 5, 6, 7],
    questionCount: 200,
    timeLimitMinutes: 120,
    icons: [Headphones, BookText],
  },
  {
    format: 'FOUR_SKILLS' as TestFormat,
    titleVi: 'TOEIC 4 Kỹ năng',
    titleEn: 'TOEIC 4 Skills',
    descVi: 'Listening, Reading, Speaking, Writing',
    descEn: 'Listening, Reading, Speaking, Writing',
    parts: [1, 2, 3, 4, 5, 6, 7],
    questionCount: 200,
    timeLimitMinutes: 120,
    icons: [Headphones, BookText],
  },
];

export default function TestPage() {
  const router = useRouter();
  const { t } = useLanguageStore();
  const [selectedFormat, setSelectedFormat] = useState<TestFormat>('L_R');
  const [isLoading, setIsLoading] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const selected = TEST_OPTIONS.find((o) => o.format === selectedFormat)!;

  const handleStart = async () => {
    if (!confirmed) {
      toast.warning(t(
        'Vui lòng xác nhận bạn đã sẵn sàng trước khi bắt đầu',
        'Please confirm you are ready before starting',
      ));
      return;
    }

    setIsLoading(true);
    try {
      const res = await api.post<ApiResponse<Session>>('/sessions', {
        sessionType: 'FULL_TEST',
        toeicFormat: selectedFormat,
        selectedParts: selected.parts,
        questionCount: selected.questionCount,
      });

      router.push(`/test/${res.data.data.id}`);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast.error(error.response?.data?.message ?? t('Không thể tạo bài thi', 'Failed to create test'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('Thi thử', 'Full Test')}</h1>
        <p className="text-muted-foreground mt-1">
          {t('Mô phỏng điều kiện thi thật', 'Simulate real exam conditions')}
        </p>
      </div>

      {/* Format selection */}
      <div className="grid gap-3 sm:grid-cols-2">
        {TEST_OPTIONS.map((option) => {
          const isSelected = selectedFormat === option.format;
          return (
            <button
              key={option.format}
              onClick={() => setSelectedFormat(option.format)}
              className={cn(
                'rounded-xl border p-4 text-left transition-colors',
                isSelected
                  ? 'border-primary bg-primary/10'
                  : 'border-border hover:border-primary/50 hover:bg-accent/30',
              )}
              aria-pressed={isSelected}
            >
              <div className="flex items-center gap-2 mb-2">
                {option.icons.map((Icon, i) => (
                  <Icon key={i} className="h-4 w-4 text-primary" aria-hidden="true" />
                ))}
              </div>
              <p className="font-semibold text-sm">{t(option.titleVi, option.titleEn)}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{t(option.descVi, option.descEn)}</p>
            </button>
          );
        })}
      </div>

      {/* Test info */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
            {t('Thông tin bài thi', 'Test information')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t('Số câu hỏi', 'Questions')}</span>
            <span className="font-medium">{selected.questionCount}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t('Thời gian', 'Time limit')}</span>
            <span className="font-medium flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {selected.timeLimitMinutes} {t('phút', 'minutes')}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t('Định dạng', 'Format')}</span>
            <span className="font-medium">{t(selected.titleVi, selected.titleEn)}</span>
          </div>
        </CardContent>
      </Card>

      {/* Warning */}
      <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 dark:border-yellow-800 dark:bg-yellow-950">
        <div className="flex gap-3">
          <AlertTriangle className="h-5 w-5 text-yellow-600 dark:text-yellow-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-sm text-yellow-700 dark:text-yellow-300 space-y-1">
            <p className="font-semibold">{t('Lưu ý quan trọng', 'Important notice')}</p>
            <ul className="list-disc list-inside space-y-0.5 text-xs">
              <li>{t('Không thể tạm dừng bài thi sau khi bắt đầu', 'You cannot pause the test once started')}</li>
              <li>{t('Bài thi sẽ tự động nộp khi hết giờ', 'The test will auto-submit when time expires')}</li>
              <li>{t('Câu chưa trả lời sẽ bị tính là sai', 'Unanswered questions will be marked incorrect')}</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Confirmation checkbox */}
      <label className="flex items-center gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="h-4 w-4 accent-primary"
          aria-label={t('Tôi đã sẵn sàng bắt đầu bài thi', 'I am ready to start the test')}
        />
        <span className="text-sm">
          {t('Tôi đã sẵn sàng và hiểu các quy định của bài thi', 'I am ready and understand the test rules')}
        </span>
      </label>

      <Button
        className="w-full"
        size="lg"
        onClick={handleStart}
        disabled={isLoading || !confirmed}
      >
        {isLoading
          ? t('Đang tạo bài thi...', 'Creating test...')
          : t('Bắt đầu thi', 'Start test')}
      </Button>
    </div>
  );
}
