'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CreditCard, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FlashcardViewer } from '@/components/flashcard/FlashcardViewer';
import { RatingButtons } from '@/components/flashcard/RatingButtons';
import { useLanguageStore } from '@/lib/store/language.store';
import api from '@/lib/api';
import type { ApiResponse, Flashcard } from '@/lib/types';
import { toast } from 'sonner';

interface FlashcardStats {
  totalCards: number;
  dueToday: number;
  distribution: { Easy: number; Medium: number; Hard: number };
}

export default function FlashcardsPage() {
  const { t } = useLanguageStore();
  const queryClient = useQueryClient();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [sessionStarted, setSessionStarted] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);
  const [ratings, setRatings] = useState<Record<string, string>>({});

  const { data: stats } = useQuery({
    queryKey: ['flashcard-stats'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<FlashcardStats>>('/flashcards/stats');
      return res.data.data;
    },
  });

  const { data: dueCards, isLoading } = useQuery({
    queryKey: ['flashcards-due'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<Flashcard[]>>('/flashcards/due');
      return res.data.data;
    },
    enabled: sessionStarted,
  });

  const rateMutation = useMutation({
    mutationFn: ({ id, rating }: { id: string; rating: string }) =>
      api.post(`/flashcards/${id}/rate`, { rating }),
    onSuccess: (_, { id, rating }) => {
      setRatings((prev) => ({ ...prev, [id]: rating }));
      queryClient.invalidateQueries({ queryKey: ['flashcard-stats'] });

      const cards = dueCards ?? [];
      if (currentIndex < cards.length - 1) {
        setCurrentIndex((i) => i + 1);
      } else {
        setSessionDone(true);
      }
    },
    onError: () => toast.error(t('Không thể lưu đánh giá', 'Failed to save rating')),
  });

  const handleRate = (rating: 'Easy' | 'Medium' | 'Hard') => {
    const cards = dueCards ?? [];
    const card = cards[currentIndex];
    if (!card) return;
    rateMutation.mutate({ id: card.id, rating });
  };

  // Pre-session stats view
  if (!sessionStarted) {
    return (
      <div className="mx-auto max-w-lg px-4 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold">{t('Ôn tập Flashcard', 'Flashcard Review')}</h1>
          <p className="text-muted-foreground mt-1">
            {t('Ôn tập từ vựng với spaced repetition', 'Review vocabulary with spaced repetition')}
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          <Card>
            <CardContent className="flex flex-col items-center p-4">
              <p className="text-2xl font-bold">{stats?.totalCards ?? 0}</p>
              <p className="text-xs text-muted-foreground text-center">{t('Tổng cards', 'Total cards')}</p>
            </CardContent>
          </Card>
          <Card className="border-primary/30">
            <CardContent className="flex flex-col items-center p-4">
              <p className="text-2xl font-bold text-primary">{stats?.dueToday ?? 0}</p>
              <p className="text-xs text-muted-foreground text-center">{t('Cần ôn hôm nay', 'Due today')}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex flex-col items-center p-4">
              <p className="text-2xl font-bold text-green-600">{stats?.distribution.Easy ?? 0}</p>
              <p className="text-xs text-muted-foreground text-center">{t('Đã thuộc', 'Mastered')}</p>
            </CardContent>
          </Card>
        </div>

        <Button
          className="w-full"
          size="lg"
          onClick={() => setSessionStarted(true)}
          disabled={(stats?.dueToday ?? 0) === 0}
        >
          <CreditCard className="mr-2 h-4 w-4" aria-hidden="true" />
          {stats?.dueToday === 0
            ? t('Không có card nào cần ôn hôm nay', 'No cards due today')
            : t(`Bắt đầu ôn ${stats?.dueToday} cards`, `Start reviewing ${stats?.dueToday} cards`)}
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label={t('Đang tải...', 'Loading...')} />
      </div>
    );
  }

  const cards = dueCards ?? [];

  // Session complete
  if (sessionDone || cards.length === 0) {
    const easyCount = Object.values(ratings).filter((r) => r === 'Easy').length;
    const mediumCount = Object.values(ratings).filter((r) => r === 'Medium').length;
    const hardCount = Object.values(ratings).filter((r) => r === 'Hard').length;

    return (
      <div className="mx-auto max-w-lg px-4 py-8 space-y-6 text-center">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-100 dark:bg-green-950">
            <CheckCircle2 className="h-8 w-8 text-green-600 dark:text-green-400" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold">{t('Hoàn thành!', 'Session complete!')}</h1>
          <p className="text-muted-foreground">
            {t(`Đã ôn ${cards.length} cards`, `Reviewed ${cards.length} cards`)}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Card>
            <CardContent className="flex flex-col items-center p-4">
              <p className="text-2xl font-bold text-green-600">{easyCount}</p>
              <p className="text-xs text-muted-foreground">{t('Dễ', 'Easy')}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex flex-col items-center p-4">
              <p className="text-2xl font-bold text-yellow-600">{mediumCount}</p>
              <p className="text-xs text-muted-foreground">{t('Bình thường', 'Medium')}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex flex-col items-center p-4">
              <p className="text-2xl font-bold text-red-600">{hardCount}</p>
              <p className="text-xs text-muted-foreground">{t('Khó', 'Hard')}</p>
            </CardContent>
          </Card>
        </div>

        <Button
          onClick={() => {
            setSessionStarted(false);
            setSessionDone(false);
            setCurrentIndex(0);
            setRatings({});
            queryClient.invalidateQueries({ queryKey: ['flashcards-due'] });
          }}
        >
          {t('Quay lại', 'Back to overview')}
        </Button>
      </div>
    );
  }

  const currentCard = cards[currentIndex];

  return (
    <div className="mx-auto max-w-lg px-4 py-8 space-y-6">
      <FlashcardViewer
        flashcard={currentCard}
        cardNumber={currentIndex + 1}
        totalCards={cards.length}
      />

      <RatingButtons
        onRate={handleRate}
        disabled={rateMutation.isPending}
      />
    </div>
  );
}
