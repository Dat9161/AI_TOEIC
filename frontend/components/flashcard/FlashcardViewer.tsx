'use client';

import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguageStore } from '@/lib/store/language.store';
import type { Flashcard } from '@/lib/types';
import { cn } from '@/lib/utils';

interface FlashcardViewerProps {
  flashcard: Flashcard;
  cardNumber: number;
  totalCards: number;
}

export function FlashcardViewer({ flashcard, cardNumber, totalCards }: FlashcardViewerProps) {
  const { t } = useLanguageStore();
  const [isFlipped, setIsFlipped] = useState(false);
  const entry = flashcard.vocabularyEntry;

  return (
    <div className="space-y-4">
      <div className="text-center text-sm text-muted-foreground">
        {cardNumber} / {totalCards}
      </div>

      {/* Flip card */}
      <div
        className="relative h-64 cursor-pointer"
        style={{ perspective: '1000px' }}
        onClick={() => setIsFlipped(!isFlipped)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' || e.key === ' ' ? setIsFlipped(!isFlipped) : undefined}
        aria-label={isFlipped
          ? t('Nhấn để xem mặt trước', 'Click to see front')
          : t('Nhấn để xem mặt sau', 'Click to see back')}
        aria-pressed={isFlipped}
      >
        <div
          className={cn(
            'relative h-full w-full transition-transform duration-500',
            isFlipped && '[transform:rotateY(180deg)]',
          )}
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* Front — word */}
          <div
            className="absolute inset-0 flex flex-col items-center justify-center rounded-xl border border-border bg-card p-6 shadow-sm"
            style={{ backfaceVisibility: 'hidden' }}
          >
            <p className="text-3xl font-bold text-center">{entry.word}</p>
            {entry.pronunciationIpa && (
              <p className="mt-2 text-muted-foreground font-mono text-sm">
                [{entry.pronunciationIpa}]
              </p>
            )}
            {entry.partOfSpeech && (
              <span className="mt-2 rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                {entry.partOfSpeech}
              </span>
            )}
            <p className="mt-4 text-xs text-muted-foreground">
              {t('Nhấn để xem định nghĩa', 'Click to reveal definition')}
            </p>
          </div>

          {/* Back — definition */}
          <div
            className="absolute inset-0 flex flex-col items-start justify-center rounded-xl border border-primary/30 bg-primary/5 p-6 shadow-sm overflow-y-auto"
            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
          >
            <p className="font-semibold text-lg mb-1">{entry.word}</p>
            <p className="text-sm mb-1">{entry.definitionEn}</p>
            <p className="text-sm text-muted-foreground mb-3">{entry.definitionVi}</p>
            {entry.exampleSentences?.[0] && (
              <p className="text-xs text-muted-foreground italic border-l-2 border-primary/30 pl-2">
                &ldquo;{entry.exampleSentences[0]}&rdquo;
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Flip button */}
      <div className="flex justify-center">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setIsFlipped(!isFlipped)}
          className="gap-1.5 text-muted-foreground"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          {isFlipped ? t('Xem mặt trước', 'Show front') : t('Xem mặt sau', 'Show back')}
        </Button>
      </div>
    </div>
  );
}
