'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Send } from 'lucide-react';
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

const OFFLINE_KEY = (id: string) => `session_answers_${id}`;

export default function PracticeSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const { t } = useLanguageStore();

  const [sessionData, setSessionData] = useState<SessionData | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({}); // questionId -> label
  const [isLoading, setIsLoading] = useState(true);
  const [isCompleted, setIsCompleted] = useState(false);
  const [completedSession, setCompletedSession] = useState<Session | null>(null);
  const [isReviewing, setIsReviewing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const submittingRef = useRef<Set<string>>(new Set());

  // Load session
  useEffect(() => {
    const load = async () => {
      try {
        // Try to resume first
        const res = await api.post<ApiResponse<SessionData>>(`/sessions/${sessionId}/resume`);
        const data = res.data.data;
        setSessionData(data);

        // Restore answers from session
        const restored: Record<string, string> = {};
        for (const ans of data.answers) {
          if (ans.selectedAnswer) restored[ans.questionId] = ans.selectedAnswer;
        }

        // Merge with offline cache
        const offlineRaw = localStorage.getItem(OFFLINE_KEY(sessionId));
        if (offlineRaw) {
          const offline = JSON.parse(offlineRaw) as Record<string, string>;
          Object.assign(restored, offline);
        }

        setAnswers(restored);
      } catch {
        // Session not resumable — load fresh
        try {
          const res = await api.get<ApiResponse<SessionData>>(`/sessions/${sessionId}`);
          setSessionData(res.data.data);
        } catch {
          toast.error(t('Không thể tải session', 'Failed to load session'));
          router.push('/practice');
        }
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [sessionId, router, t]);

  // Online/offline detection
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      // Sync offline answers
      syncOfflineAnswers();
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncOfflineAnswers = useCallback(async () => {
    const offlineRaw = localStorage.getItem(OFFLINE_KEY(sessionId));
    if (!offlineRaw) return;

    const offline = JSON.parse(offlineRaw) as Record<string, string>;
    for (const [questionId, label] of Object.entries(offline)) {
      try {
        await submitAnswer(questionId, label);
      } catch {
        // Will retry next time
      }
    }
    localStorage.removeItem(OFFLINE_KEY(sessionId));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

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

      if (isOnline) {
        try {
          await submitAnswer(question.id, label);
        } catch {
          // Save offline
          const offlineRaw = localStorage.getItem(OFFLINE_KEY(sessionId)) ?? '{}';
          const offline = JSON.parse(offlineRaw) as Record<string, string>;
          offline[question.id] = label;
          localStorage.setItem(OFFLINE_KEY(sessionId), JSON.stringify(offline));
        }
      } else {
        // Save offline
        const offlineRaw = localStorage.getItem(OFFLINE_KEY(sessionId)) ?? '{}';
        const offline = JSON.parse(offlineRaw) as Record<string, string>;
        offline[question.id] = label;
        localStorage.setItem(OFFLINE_KEY(sessionId), JSON.stringify(offline));
      }
    },
    [sessionData, currentIndex, isOnline, submitAnswer, sessionId],
  );

  const handleComplete = useCallback(async () => {
    try {
      const res = await api.post<ApiResponse<Session>>(`/sessions/${sessionId}/complete`);
      setCompletedSession(res.data.data);
      setIsCompleted(true);
      localStorage.removeItem(OFFLINE_KEY(sessionId));
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      toast.error(error.response?.data?.message ?? t('Không thể hoàn thành session', 'Failed to complete session'));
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

  const { session, questions } = sessionData;

  // Completed — show summary
  if (isCompleted && completedSession && !isReviewing) {
    return (
      <SessionSummary
        session={completedSession}
        onReview={() => setIsReviewing(true)}
      />
    );
  }

  const currentQuestion = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const nextQuestion = questions[currentIndex + 1];

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 space-y-4">
      {/* Header bar */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>{answeredCount}/{questions.length} {t('đã trả lời', 'answered')}</span>
          {!isOnline && (
            <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-xs text-yellow-700 dark:bg-yellow-950 dark:text-yellow-300">
              {t('Offline', 'Offline')}
            </span>
          )}
        </div>

        {session.timeLimitSeconds && (
          <TimerDisplay
            secondsRemaining={
              session.timeLimitSeconds - (session.timeTakenSeconds ?? 0)
            }
            onExpire={handleTimerExpire}
          />
        )}
      </div>

      {/* Question navigator dots */}
      <div
        className="flex flex-wrap gap-1.5"
        role="navigation"
        aria-label={t('Điều hướng câu hỏi', 'Question navigation')}
      >
        {questions.map((q, idx) => (
          <button
            key={q.id}
            onClick={() => setCurrentIndex(idx)}
            className={cn(
              'h-6 w-6 rounded text-xs font-medium transition-colors',
              idx === currentIndex
                ? 'bg-primary text-primary-foreground'
                : answers[q.id]
                ? 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300'
                : 'bg-muted text-muted-foreground hover:bg-accent',
            )}
            aria-label={`${t('Câu', 'Question')} ${idx + 1}${answers[q.id] ? ` (${t('đã trả lời', 'answered')})` : ''}`}
            aria-current={idx === currentIndex ? 'true' : undefined}
          >
            {idx + 1}
          </button>
        ))}
      </div>

      {/* Question card */}
      <QuestionCard
        question={currentQuestion}
        questionIndex={currentIndex}
        totalQuestions={questions.length}
        selectedAnswer={answers[currentQuestion.id] ?? null}
        onSelectAnswer={handleSelectAnswer}
        showResult={isReviewing}
        correctAnswer={
          isReviewing
            ? currentQuestion.answerOptions.find((o) => o.isCorrect)?.label
            : undefined
        }
        disabled={isCompleted && !isReviewing}
      />

      {/* Navigation */}
      <div className="flex items-center justify-between gap-3 pt-2">
        <Button
          variant="outline"
          onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
          disabled={currentIndex === 0}
          aria-label={t('Câu trước', 'Previous question')}
        >
          <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />
          {t('Trước', 'Previous')}
        </Button>

        {currentIndex < questions.length - 1 ? (
          <Button
            onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
            aria-label={t('Câu tiếp theo', 'Next question')}
          >
            {t('Tiếp', 'Next')}
            <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Button>
        ) : !isCompleted ? (
          <Button
            onClick={handleComplete}
            className="bg-green-600 hover:bg-green-700"
            aria-label={t('Nộp bài', 'Submit')}
          >
            <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {t('Nộp bài', 'Submit')}
          </Button>
        ) : null}
      </div>

      {/* Preload next audio */}
      {nextQuestion?.audioUrl && (
        <audio src={nextQuestion.audioUrl} preload="auto" className="hidden" aria-hidden="true" />
      )}
    </div>
  );
}
