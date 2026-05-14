'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Headphones, BookText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useLanguageStore } from '@/lib/store/language.store';
import api from '@/lib/api';
import type { ApiResponse, Session } from '@/lib/types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const PARTS = [
  { number: 1, labelVi: 'Part 1 — Mô tả hình ảnh', labelEn: 'Part 1 — Photographs', skill: 'LISTENING' },
  { number: 2, labelVi: 'Part 2 — Hỏi & Đáp', labelEn: 'Part 2 — Question-Response', skill: 'LISTENING' },
  { number: 3, labelVi: 'Part 3 — Đoạn hội thoại', labelEn: 'Part 3 — Conversations', skill: 'LISTENING' },
  { number: 4, labelVi: 'Part 4 — Bài nói', labelEn: 'Part 4 — Talks', skill: 'LISTENING' },
  { number: 5, labelVi: 'Part 5 — Điền vào chỗ trống', labelEn: 'Part 5 — Incomplete Sentences', skill: 'READING' },
  { number: 6, labelVi: 'Part 6 — Hoàn thành đoạn văn', labelEn: 'Part 6 — Text Completion', skill: 'READING' },
  { number: 7, labelVi: 'Part 7 — Đọc hiểu', labelEn: 'Part 7 — Reading Comprehension', skill: 'READING' },
];

export default function PracticePage() {
  const router = useRouter();
  const { t } = useLanguageStore();

  const [selectedParts, setSelectedParts] = useState<number[]>([]);
  const [questionCount, setQuestionCount] = useState(20);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const togglePart = (partNumber: number) => {
    setSelectedParts((prev) =>
      prev.includes(partNumber)
        ? prev.filter((p) => p !== partNumber)
        : [...prev, partNumber],
    );
    if (errors.parts) setErrors({ ...errors, parts: '' });
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (selectedParts.length === 0) {
      newErrors.parts = t('Vui lòng chọn ít nhất một Part', 'Please select at least one Part');
    }
    if (questionCount < 5 || questionCount > 100) {
      newErrors.count = t('Số câu phải từ 5 đến 100', 'Question count must be between 5 and 100');
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleStart = async () => {
    if (!validate()) return;

    setIsLoading(true);
    try {
      const res = await api.post<ApiResponse<Session>>('/sessions', {
        sessionType: 'PRACTICE',
        toeicFormat: 'L_R',
        selectedParts,
        questionCount,
      });

      router.push(`/practice/${res.data.data.id}`);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast.error(error.response?.data?.message ?? t('Không thể tạo session', 'Failed to create session'));
    } finally {
      setIsLoading(false);
    }
  };

  const listeningParts = PARTS.filter((p) => p.skill === 'LISTENING');
  const readingParts = PARTS.filter((p) => p.skill === 'READING');

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('Luyện tập', 'Practice')}</h1>
        <p className="text-muted-foreground mt-1">
          {t('Chọn các Part bạn muốn luyện tập', 'Select the Parts you want to practice')}
        </p>
      </div>

      {/* Listening parts */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Headphones className="h-4 w-4 text-primary" aria-hidden="true" />
            {t('Listening', 'Listening')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {listeningParts.map((part) => (
            <label
              key={part.number}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors',
                selectedParts.includes(part.number)
                  ? 'border-primary bg-primary/10'
                  : 'border-border hover:border-primary/50 hover:bg-accent/30',
              )}
            >
              <input
                type="checkbox"
                checked={selectedParts.includes(part.number)}
                onChange={() => togglePart(part.number)}
                className="h-4 w-4 accent-primary"
                aria-label={t(part.labelVi, part.labelEn)}
              />
              <span className="text-sm">{t(part.labelVi, part.labelEn)}</span>
            </label>
          ))}
        </CardContent>
      </Card>

      {/* Reading parts */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <BookText className="h-4 w-4 text-primary" aria-hidden="true" />
            {t('Reading', 'Reading')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {readingParts.map((part) => (
            <label
              key={part.number}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors',
                selectedParts.includes(part.number)
                  ? 'border-primary bg-primary/10'
                  : 'border-border hover:border-primary/50 hover:bg-accent/30',
              )}
            >
              <input
                type="checkbox"
                checked={selectedParts.includes(part.number)}
                onChange={() => togglePart(part.number)}
                className="h-4 w-4 accent-primary"
                aria-label={t(part.labelVi, part.labelEn)}
              />
              <span className="text-sm">{t(part.labelVi, part.labelEn)}</span>
            </label>
          ))}
        </CardContent>
      </Card>

      {errors.parts && (
        <p className="text-sm text-destructive" role="alert">{errors.parts}</p>
      )}

      {/* Quick select buttons */}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setSelectedParts([1, 2, 3, 4])}
        >
          {t('Tất cả Listening', 'All Listening')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setSelectedParts([5, 6, 7])}
        >
          {t('Tất cả Reading', 'All Reading')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setSelectedParts([1, 2, 3, 4, 5, 6, 7])}
        >
          {t('Tất cả', 'All Parts')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setSelectedParts([])}
        >
          {t('Bỏ chọn', 'Clear')}
        </Button>
      </div>

      {/* Question count */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
            {t('Số câu hỏi', 'Number of questions')}
          </CardTitle>
          <CardDescription>
            {t('Từ 5 đến 100 câu', 'Between 5 and 100 questions')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <input
              type="range"
              min={5}
              max={100}
              step={5}
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="flex-1 accent-primary"
              aria-label={t('Số câu hỏi', 'Number of questions')}
            />
            <div className="w-20">
              <Input
                type="number"
                min={5}
                max={100}
                value={questionCount}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setQuestionCount(v);
                  if (errors.count) setErrors({ ...errors, count: '' });
                }}
                className="text-center"
                aria-label={t('Nhập số câu', 'Enter question count')}
              />
            </div>
          </div>
          {errors.count && (
            <p className="mt-1 text-sm text-destructive" role="alert">{errors.count}</p>
          )}
        </CardContent>
      </Card>

      <Button
        className="w-full"
        size="lg"
        onClick={handleStart}
        disabled={isLoading}
      >
        {isLoading
          ? t('Đang tạo session...', 'Creating session...')
          : t('Bắt đầu luyện tập', 'Start practice')}
      </Button>
    </div>
  );
}
