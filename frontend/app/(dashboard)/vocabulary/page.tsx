'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, Trash2, BookOpen, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { useLanguageStore } from '@/lib/store/language.store';
import api from '@/lib/api';
import type { PaginatedResponse, VocabularyEntry } from '@/lib/types';
import { toast } from 'sonner';

export default function VocabularyPage() {
  const { t } = useLanguageStore();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const { data, isLoading } = useQuery({
    queryKey: ['vocabulary', search, page],
    queryFn: async () => {
      if (search.trim()) {
        const res = await api.get<PaginatedResponse<VocabularyEntry>>(
          `/vocabulary/search?q=${encodeURIComponent(search)}&page=${page}&pageSize=${pageSize}`,
        );
        return res.data;
      }
      const res = await api.get<PaginatedResponse<VocabularyEntry>>(
        `/vocabulary?page=${page}&pageSize=${pageSize}`,
      );
      return res.data;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/vocabulary/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vocabulary'] });
      toast.success(t('Đã xóa từ', 'Word deleted'));
    },
    onError: () => toast.error(t('Không thể xóa từ', 'Failed to delete word')),
  });

  const entries = data?.data ?? [];
  const pagination = data?.pagination;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t('Từ vựng của tôi', 'My Vocabulary')}</h1>
          {pagination && (
            <p className="text-muted-foreground text-sm mt-0.5">
              {pagination.total} {t('từ', 'words')}
            </p>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          placeholder={t('Tìm kiếm từ hoặc định nghĩa...', 'Search words or definitions...')}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="pl-9"
          aria-label={t('Tìm kiếm từ vựng', 'Search vocabulary')}
        />
      </div>

      {/* List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label={t('Đang tải...', 'Loading...')} />
        </div>
      ) : entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <BookOpen className="h-12 w-12 text-muted-foreground/30 mb-3" aria-hidden="true" />
          <p className="text-muted-foreground">
            {search
              ? t('Không tìm thấy từ nào', 'No words found')
              : t('Chưa có từ vựng nào. Hãy tra từ điển và lưu từ!', 'No vocabulary yet. Look up words and save them!')}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map((entry) => (
            <Card key={entry.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">{entry.word}</span>
                      {entry.pronunciationIpa && (
                        <span className="text-xs text-muted-foreground font-mono">
                          [{entry.pronunciationIpa}]
                        </span>
                      )}
                      {entry.partOfSpeech && (
                        <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                          {entry.partOfSpeech}
                        </span>
                      )}
                    </div>
                    <p className="text-sm mt-1">{entry.definitionEn}</p>
                    <p className="text-sm text-muted-foreground">{entry.definitionVi}</p>
                    {entry.exampleSentences?.[0] && (
                      <p className="text-xs text-muted-foreground italic mt-1">
                        &ldquo;{entry.exampleSentences[0]}&rdquo;
                      </p>
                    )}
                    {(entry.synonyms?.length > 0 || entry.antonyms?.length > 0) && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {entry.synonyms?.slice(0, 3).map((s) => (
                          <span key={s} className="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-700 dark:bg-green-950 dark:text-green-300">
                            {s}
                          </span>
                        ))}
                        {entry.antonyms?.slice(0, 3).map((a) => (
                          <span key={a} className="rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
                            {a}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground mt-1.5">
                      {new Date(entry.savedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive flex-shrink-0"
                    onClick={() => deleteMutation.mutate(entry.id)}
                    disabled={deleteMutation.isPending}
                    aria-label={t(`Xóa "${entry.word}"`, `Delete "${entry.word}"`)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            aria-label={t('Trang trước', 'Previous page')}
          >
            {t('Trước', 'Previous')}
          </Button>
          <span className="text-sm text-muted-foreground">
            {page} / {pagination.totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
            disabled={page === pagination.totalPages}
            aria-label={t('Trang sau', 'Next page')}
          >
            {t('Sau', 'Next')}
          </Button>
        </div>
      )}
    </div>
  );
}
