'use client';

import { cn } from '@/lib/utils';
import type { Question, AnswerOption } from '@/lib/types';
import { AudioPlayer } from './AudioPlayer';
import { useLanguageStore } from '@/lib/store/language.store';

interface QuestionCardProps {
  question: Question;
  questionIndex: number;
  totalQuestions: number;
  selectedAnswer: string | null;
  onSelectAnswer: (label: string) => void;
  showResult?: boolean;
  correctAnswer?: string;
  disabled?: boolean;
}

export function QuestionCard({
  question,
  questionIndex,
  totalQuestions,
  selectedAnswer,
  onSelectAnswer,
  showResult = false,
  correctAnswer,
  disabled = false,
}: QuestionCardProps) {
  const { t } = useLanguageStore();

  const getOptionState = (option: AnswerOption) => {
    if (!showResult) {
      return selectedAnswer === option.label ? 'selected' : 'default';
    }
    if (option.label === correctAnswer) return 'correct';
    if (option.label === selectedAnswer && selectedAnswer !== correctAnswer) return 'incorrect';
    return 'default';
  };

  const optionStyles: Record<string, string> = {
    default: 'border-border hover:border-primary/50 hover:bg-accent/30',
    selected: 'border-primary bg-primary/10 text-primary',
    correct: 'border-green-500 bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300',
    incorrect: 'border-destructive bg-destructive/10 text-destructive',
  };

  return (
    <div className="space-y-4">
      {/* Question header */}
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          {t('Câu', 'Question')} {questionIndex + 1}/{totalQuestions}
        </span>
        <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium">
          Part {question.partNumber}
        </span>
      </div>

      {/* Passage */}
      {question.passage && (
        <div className="rounded-lg border border-border bg-muted/30 p-4 text-sm leading-relaxed">
          {question.passage.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={question.passage.imageUrl}
              alt={t('Hình ảnh bài đọc', 'Passage image')}
              className="mb-3 max-h-64 w-full rounded object-contain"
            />
          )}
          <p className="whitespace-pre-wrap">{question.passage.content}</p>
        </div>
      )}

      {/* Audio player for Listening */}
      {question.audioUrl && (
        <AudioPlayer
          src={question.audioUrl}
          aria-label={t('Audio cho câu hỏi này', 'Audio for this question')}
        />
      )}

      {/* Question text */}
      <p className="text-base font-medium leading-relaxed">{question.questionText}</p>

      {/* Answer options */}
      <fieldset>
        <legend className="sr-only">
          {t('Chọn đáp án', 'Select an answer')}
        </legend>
        <div className="space-y-2" role="radiogroup">
          {question.answerOptions.map((option) => {
            const state = getOptionState(option);
            return (
              <label
                key={option.id}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                  optionStyles[state],
                  disabled && 'cursor-not-allowed opacity-70',
                )}
              >
                <input
                  type="radio"
                  name={`question-${question.id}`}
                  value={option.label}
                  checked={selectedAnswer === option.label}
                  onChange={() => !disabled && onSelectAnswer(option.label)}
                  disabled={disabled}
                  className="mt-0.5 h-4 w-4 accent-primary"
                  aria-label={`${option.label}: ${option.content}`}
                />
                <span className="flex-1 text-sm leading-relaxed">
                  <span className="font-semibold">{option.label}.</span>{' '}
                  {option.content}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Explanation (shown after review) */}
      {showResult && question.explanation && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm dark:border-blue-800 dark:bg-blue-950">
          <p className="mb-1 font-semibold text-blue-700 dark:text-blue-300">
            {t('Giải thích', 'Explanation')}
          </p>
          <p className="text-blue-600 dark:text-blue-400 leading-relaxed">
            {question.explanation}
          </p>
        </div>
      )}
    </div>
  );
}
