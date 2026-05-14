'use client';

import { useState } from 'react';
import { Loader2, Flag, CheckCircle2, XCircle, Lightbulb } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguageStore } from '@/lib/store/language.store';
import api from '@/lib/api';
import type { ApiResponse } from '@/lib/types';
import { toast } from 'sonner';

interface ExplanationData {
  id: string;
  explanationText: string;
  tokenCount: number;
  isFlagged: boolean;
}

interface ExplanationPanelProps {
  questionId: string;
  correctAnswer: string;
  incorrectAnswers: string[];
}

export function ExplanationPanel({ questionId, correctAnswer, incorrectAnswers }: ExplanationPanelProps) {
  const { t } = useLanguageStore();
  const [explanation, setExplanation] = useState<ExplanationData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isFlagging, setIsFlagging] = useState(false);
  const [flagged, setFlagged] = useState(false);

  const loadExplanation = async () => {
    setIsLoading(true);
    try {
      const res = await api.post<ApiResponse<ExplanationData>>(`/ai/explain/${questionId}`);
      setExplanation(res.data.data);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast.error(error.response?.data?.message ?? t('Không thể tải giải thích', 'Failed to load explanation'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleFlag = async () => {
    if (!explanation || flagged) return;
    setIsFlagging(true);
    try {
      await api.post(`/ai/reports/${explanation.id}/flag`);
      setFlagged(true);
      toast.success(t('Đã báo cáo giải thích', 'Explanation reported'));
    } catch {
      toast.error(t('Không thể báo cáo', 'Failed to report'));
    } finally {
      setIsFlagging(false);
    }
  };

  if (!explanation && !isLoading) {
    return (
      <div className="rounded-lg border border-border bg-muted/30 p-4">
        <Button
          variant="outline"
          size="sm"
          onClick={loadExplanation}
          className="gap-1.5"
        >
          <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
          {t('Xem giải thích AI', 'Get AI explanation')}
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="rounded-lg border border-border bg-muted/30 p-4 flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        <span className="text-sm">{t('Đang tạo giải thích...', 'Generating explanation...')}</span>
      </div>
    );
  }

  if (!explanation) return null;

  // Parse structured explanation
  const lines = explanation.explanationText.split('\n').filter(Boolean);

  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-blue-200 dark:border-blue-800">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-blue-700 dark:text-blue-300">
          <Lightbulb className="h-4 w-4" aria-hidden="true" />
          {t('Giải thích AI', 'AI Explanation')}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1 text-xs text-muted-foreground hover:text-destructive"
          onClick={handleFlag}
          disabled={isFlagging || flagged}
          aria-label={t('Báo cáo giải thích không chính xác', 'Report incorrect explanation')}
        >
          <Flag className="h-3 w-3" aria-hidden="true" />
          {flagged ? t('Đã báo cáo', 'Reported') : t('Báo cáo', 'Report')}
        </Button>
      </div>

      {/* Content */}
      <div className="p-4 space-y-3 text-sm">
        {/* Correct answer section */}
        <div className="flex gap-2">
          <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold text-green-700 dark:text-green-300 mb-0.5">
              {t('Đáp án đúng', 'Correct answer')}: {correctAnswer}
            </p>
            <p className="text-blue-700 dark:text-blue-300 leading-relaxed">
              {lines[0] ?? explanation.explanationText}
            </p>
          </div>
        </div>

        {/* Incorrect answers */}
        {incorrectAnswers.length > 0 && lines.length > 1 && (
          <div className="flex gap-2">
            <XCircle className="h-4 w-4 text-red-500 flex-shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold text-red-600 dark:text-red-400 mb-0.5">
                {t('Tại sao các đáp án khác sai', 'Why other answers are wrong')}
              </p>
              <div className="space-y-1 text-blue-700 dark:text-blue-300 leading-relaxed">
                {lines.slice(1).map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
