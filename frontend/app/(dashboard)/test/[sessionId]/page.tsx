'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ChevronRight, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QuestionCard } from '@/components/practice/QuestionCard';
import { TimerDisplay } from '@/components/practice/TimerDisplay';
import { SessionSummary } from '@/components/practice/SessionSummary';
import { useLanguageStore } from '@/lib/store/language.store';
import api from '@/lib/api';
import type { ApiResponse, Question, Session, SessionAnswer } from '@/lib/types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface SessionData {
  session: Session;
  questions: Question[];
  answers: SessionAnswer[];
  nextAudioUrl?: string;
}

interface CompletedSessionData extends Session {
  estimatedScore?: number;
}

export default function FullTestSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const { t } = useLanguageStore();

  const [sessionData, setSessionData] = useState<SessionData | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isCompleted, setIsCompleted] = useState(false);
  const [completedSession, setCompletedSession] = useState<CompletedSessionData | null>(null);
  const [navRestriction, setNavRestriction] = useState(true);
  const [highestVisited, setHighestVisited] = useState(0);
  const submittingRef = useRef<Set<string>>(new Set());
  const isCompletingRef = useRef(false);

  // Load session
  useEffect(() => {
    const load = async () => {
      try {
        // Try resume first
        const res = await api.post<ApiResponse<SessionData>>(`/sessions/${sessionId}/resume`);
        const data = res.data.data;
        setSessionData(data);

        // Restore answers
        const restored: Record<string, string> = {};
        for (const ans of data.answers) {
          if (ans.selectedAnswer) restored[ans.questionId] = ans.selectedAnswer;
        }
        setAnswers(restored);

        // Find highest answered index for nav restriction
        const lastAnsweredIdx = data.questions.findLastIndex(
          (q) => restored[q.id],
        );
        setHighestVisited(Math.max(0, lastAnsweredIdx));
      } catch {
        try {
          const res = await api.get<ApiResponse<SessionData>>(`/sessions/${sessionId}`);
          setSessionData(res.data.data);
        } catch {
          toast.error(t('Không thể tải bài thi', 'Failed to load test'));
          router.push('/test');
        }
      } finally {
        setIsLoading(false);
      }
    };

    // Check feature flag for nav restriction
    api
      .get<ApiResponse<{ isEnabled: boolean }>>('/admin/feature-flags')
      .then((res) => {
        // Default to true if flag not found
        const flags = res.data.data as unknown as Array<{ flagKey: string; isEnabled: boolean }>;
        const flag = flags.find((f) => f.flagKey === 'full_test_nav_restriction');
        setNavRestriction(flag?.isEnabled ?? true);
      })
      .catch(() => setNavRestriction(true));

    load();
  }, [sessionId, router, t]);

  const submitAnswer = useCallback(
    async (questionId: string, label: string) => {
      if (submittingRef.current.has(questionId)) return;
      submittingRef.current.add(questionId);
      try {
        await api.post(`/sessions/${sessionId}/answers`, {
          questionId,
          selectedAnswer: label,
          idempotencyKey: `${sessionId}-${questionId}`,
        });
      } finally {
        submittingRef.current.delete(questionId);
      }
    },
    [sessionId],
  );

  const handleSelectAnswer = useCallback(
    async (label: string) => {
      if (!sessionData) return;
      const question = sessionData.questions[currentIndex];
      setAnswers((prev) => ({ ...prev, [question.id]: label }));
      try {
        await submitAnswer(question.id, label);
      } catch {
        // Silently fail — answer is stored locally
      }
    },
    [sessionData, currentIndex, submitAnswer],
  );

  const handleNext = useCallback(() => {
    if (!sessionData) return;
    const next = currentIndex + 1;
    if (next < sessionData.questions.length) {
      setCurrentIndex(next);
      setHighestVisited((prev) => Math.max(prev, next));
    }
  }, [currentIndex, sessionData]);

  const handleComplete = useCallback(async () => {
    if (isCompletingRef.current) return;
    isCompletingRef.current = true;

    try {
      const res = await api.post<ApiResponse<CompletedSessionData>>(`/sessions/${sessionId}/complete`);
      setCompletedSession(res.data.data);
      setIsCompleted(true);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast.error(error.response?.data?.message ?? t('Không thể nộp bài', 'Failed to submit test'));
      isCompletingRef.current = false;
    }
  }, [sessionId, t]);

  const handleTimerExpire = useCallback(() => {
    toast.warning(t('Hết giờ! Đang nộp bài...', 'Time is up! Submitting...'));
    handleComplete();
  }, [handleComplete, t]);

  if (isLoading) {
    return (
      <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" aria-label={t('Đang tải...', 'Loading...')} />
      </div>
    );
  }

  if (!sessionData) return null;

  // Completed — show summary with TOEIC score
  if (isCompleted && completedSession) {
    return (
      <SessionSummary
        session={completedSession}
        estimatedScore={completedSession.estimatedScore}
      />
    );
  }

  const { session, questions } = sessionData;
  const currentQuestion = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const isLastQuestion = currentIndex === questions.length - 1;
  const remainingSeconds = session.timeLimitSeconds
    ? session.timeLimitSeconds - (session.timeTakenSeconds ?? 0)
    : undefined;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="text-sm text-muted-foreground">
          {answeredCount}/{questions.length} {t('đã trả lời', 'answered')}
        </div>

        {remainingSeconds !== undefined && (
          <TimerDisplay
            secondsRemaining={remainingSeconds}
            onExpire={handleTimerExpire}
            warningThreshold={600}
            dangerThreshold={120}
          />
        )}
      </div>

      {/* Question navigator — only forward navigation in full test */}
      <div
        className="flex flex-wrap gap-1.5"
        role="navigation"
        aria-label={t('Điều hướng câu hỏi', 'Question navigation')}
      >
        {questions.map((q, idx) => {
          const canNavigate = !navRestriction || idx <= highestVisited + 1;
          return (
            <button
              key={q.id}
              onClick={() => canNavigate && setCurrentIndex(idx)}
              disabled={!canNavigate}
              className={cn(
                'h-6 w-6 rounded text-xs font-medium transition-colors',
                idx === currentIndex
                  ? 'bg-primary text-primary-foreground'
                  : answers[q.id]
                  ? 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300'
                  : canNavigate
                  ? 'bg-muted text-muted-foreground hover:bg-accent'
                  : 'bg-muted/50 text-muted-foreground/50 cursor-not-allowed',
              )}
              aria-label={`${t('Câu', 'Question')} ${idx + 1}${answers[q.id] ? ` (${t('đã trả lời', 'answered')})` : ''}${!canNavigate ? ` (${t('chưa mở khóa', 'locked')})` : ''}`}
              aria-current={idx === currentIndex ? 'true' : undefined}
              aria-disabled={!canNavigate}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      {/* Question */}
      <QuestionCard
        question={currentQuestion}
        questionIndex={currentIndex}
        totalQuestions={questions.length}
        selectedAnswer={answers[currentQuestion.id] ?? null}
        onSelectAnswer={handleSelectAnswer}
      />

      {/* Navigation — forward only in full test */}
      <div className="flex justify-end gap-3 pt-2">
        {!isLastQuestion ? (
          <Button onClick={handleNext} aria-label={t('Câu tiếp theo', 'Next question')}>
            {t('Tiếp', 'Next')}
            <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            onClick={handleComplete}
            className="bg-green-600 hover:bg-green-700"
            aria-label={t('Nộp bài', 'Submit test')}
          >
            <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {t('Nộp bài', 'Submit test')}
          </Button>
        )}
      </div>

      {/* Preload next audio */}
      {questions[currentIndex + 1]?.audioUrl && (
        <audio
          src={questions[currentIndex + 1].audioUrl}
          preload="auto"
          className="hidden"
          aria-hidden="true"
        />
      )}
    </div>
  );
}
