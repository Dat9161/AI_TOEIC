'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Edit, Upload, Loader2, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { useLanguageStore } from '@/lib/store/language.store';
import api from '@/lib/api';
import type { PaginatedResponse, Question } from '@/lib/types';
import { toast } from 'sonner';

export default function AdminQuestionsPage() {
  const { t } = useLanguageStore();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [partFilter, setPartFilter] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-questions', page, partFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: '20',
        ...(partFilter ? { part_number: partFilter } : {}),
      });
      const res = await api.get<PaginatedResponse<Question>>(`/questions?${params}`);
      return res.data;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/questions/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-questions'] });
      toast.success(t('Đã xóa câu hỏi', 'Question deleted'));
    },
    onError: () => toast.error(t('Không thể xóa câu hỏi', 'Failed to delete question')),
  });

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await api.post('/questions/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const result = res.data as { data?: { imported?: number; failed?: number } };
      toast.success(
        t(
          `Import thành công: ${result.data?.imported ?? 0} câu, ${result.data?.failed ?? 0} lỗi`,
          `Import complete: ${result.data?.imported ?? 0} imported, ${result.data?.failed ?? 0} failed`,
        ),
      );
      queryClient.invalidateQueries({ queryKey: ['admin-questions'] });
    } catch {
      toast.error(t('Import thất bại', 'Import failed'));
    }

    e.target.value = '';
  };

  const questions = data?.data ?? [];
  const pagination = data?.pagination;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-bold">{t('Quản lý câu hỏi', 'Question Management')}</h1>
        <div className="flex gap-2">
          <label className="cursor-pointer">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {t('Import', 'Import')}
            </span>
            <input
              type="file"
              accept=".xlsx,.csv,.json"
              className="hidden"
              onChange={handleImport}
              aria-label={t('Import câu hỏi từ file', 'Import questions from file')}
            />
          </label>
          <Button size="sm" className="gap-1.5">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {t('Thêm câu hỏi', 'Add question')}
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <Input
            placeholder={t('Tìm kiếm...', 'Search...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
            aria-label={t('Tìm kiếm câu hỏi', 'Search questions')}
          />
        </div>
        <select
          value={partFilter}
          onChange={(e) => { setPartFilter(e.target.value); setPage(1); }}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
          aria-label={t('Lọc theo Part', 'Filter by Part')}
        >
          <option value="">{t('Tất cả Parts', 'All Parts')}</option>
          {[1, 2, 3, 4, 5, 6, 7].map((p) => (
            <option key={p} value={String(p)}>Part {p}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label={t('Đang tải...', 'Loading...')} />
        </div>
      ) : (
        <div className="space-y-2">
          {questions.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              {t('Không có câu hỏi nào', 'No questions found')}
            </p>
          ) : (
            questions.map((q) => (
              <Card key={q.id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
                          Part {q.partNumber}
                        </span>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                          {q.difficulty}
                        </span>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                          {q.skill}
                        </span>
                      </div>
                      <p className="text-sm line-clamp-2">{q.questionText}</p>
                    </div>
                    <div className="flex gap-1 flex-shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={t('Sửa câu hỏi', 'Edit question')}
                      >
                        <Edit className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => deleteMutation.mutate(q.id)}
                        disabled={deleteMutation.isPending}
                        aria-label={t('Xóa câu hỏi', 'Delete question')}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
            {t('Trước', 'Previous')}
          </Button>
          <span className="text-sm text-muted-foreground">{page} / {pagination.totalPages}</span>
          <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))} disabled={page === pagination.totalPages}>
            {t('Sau', 'Next')}
          </Button>
        </div>
      )}
    </div>
  );
}
