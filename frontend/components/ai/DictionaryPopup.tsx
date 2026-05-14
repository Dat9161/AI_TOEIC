'use client';

import { useEffect, useRef, useState } from 'react';
import { X, BookmarkPlus, Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguageStore } from '@/lib/store/language.store';
import api from '@/lib/api';
import type { ApiResponse } from '@/lib/types';
import { toast } from 'sonner';

interface DictionaryResult {
  word: string;
  definitionEn: string;
  definitionVi: string;
  pronunciationIpa: string;
  partOfSpeech: string;
  exampleSentences: string[];
  synonyms: string[];
  antonyms: string[];
}

interface DictionaryJobResponse {
  jobId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  data?: DictionaryResult;
}

interface DictionaryPopupProps {
  word: string;
  position: { x: number; y: number };
  onClose: () => void;
  onSaveWord?: (word: string, result: DictionaryResult) => void;
}

const POLL_INTERVAL = 1500;
const MAX_POLLS = 20;

export function DictionaryPopup({ word, position, onClose, onSaveWord }: DictionaryPopupProps) {
  const { t } = useLanguageStore();
  const popupRef = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<DictionaryResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const pollCountRef = useRef(0);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;

    const lookup = async () => {
      try {
        const res = await api.post<ApiResponse<DictionaryJobResponse>>('/ai/dictionary', { word });
        const { jobId, status, data } = res.data.data;

        if (status === 'completed' && data) {
          if (!cancelled) {
            setResult(data);
            setIsLoading(false);
          }
          return;
        }

        // Poll for result
        const poll = async () => {
          if (cancelled || pollCountRef.current >= MAX_POLLS) {
            if (!cancelled) {
              setError(t('Hết thời gian chờ', 'Request timed out'));
              setIsLoading(false);
            }
            return;
          }

          pollCountRef.current++;
          try {
            const pollRes = await api.get<ApiResponse<DictionaryJobResponse>>(`/ai/jobs/${jobId}`);
            const job = pollRes.data.data;

            if (job.status === 'completed' && job.data) {
              if (!cancelled) {
                setResult(job.data);
                setIsLoading(false);
              }
            } else if (job.status === 'failed') {
              if (!cancelled) {
                setError(t('Không thể tra từ điển', 'Dictionary lookup failed'));
                setIsLoading(false);
              }
            } else {
              pollTimerRef.current = setTimeout(poll, POLL_INTERVAL);
            }
          } catch {
            if (!cancelled) {
              setError(t('Lỗi kết nối', 'Connection error'));
              setIsLoading(false);
            }
          }
        };

        pollTimerRef.current = setTimeout(poll, POLL_INTERVAL);
      } catch (err: unknown) {
        if (!cancelled) {
          const error = err as { response?: { data?: { message?: string } } };
          setError(error.response?.data?.message ?? t('Không thể tra từ điển', 'Dictionary lookup failed'));
          setIsLoading(false);
        }
      }
    };

    lookup();

    return () => {
      cancelled = true;
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    };
  }, [word, t]);

  // Close on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose]);

  // Close on Escape
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const handleSave = async () => {
    if (!result) return;
    setIsSaving(true);
    try {
      await api.post('/vocabulary', {
        word: result.word,
        definitionEn: result.definitionEn,
        definitionVi: result.definitionVi,
        pronunciationIpa: result.pronunciationIpa,
        partOfSpeech: result.partOfSpeech,
        exampleSentences: result.exampleSentences,
        synonyms: result.synonyms,
        antonyms: result.antonyms,
      });
      toast.success(t(`Đã lưu "${result.word}"`, `Saved "${result.word}"`));
      onSaveWord?.(result.word, result);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { code?: string; message?: string } } };
      if (error.response?.data?.code === 'VOCABULARY_DUPLICATE') {
        toast.info(t(`"${result.word}" đã có trong danh sách từ vựng`, `"${result.word}" is already in your vocabulary`));
      } else {
        toast.error(t('Không thể lưu từ', 'Failed to save word'));
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Adjust position to stay within viewport
  const style: React.CSSProperties = {
    position: 'fixed',
    left: Math.min(position.x, window.innerWidth - 340),
    top: position.y + 8,
    zIndex: 50,
    width: 320,
  };

  return (
    <div
      ref={popupRef}
      style={style}
      className="rounded-xl border border-border bg-popover shadow-lg"
      role="dialog"
      aria-label={t(`Từ điển: ${word}`, `Dictionary: ${word}`)}
      aria-modal="false"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <span className="font-semibold text-sm">{word}</span>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={onClose}
          aria-label={t('Đóng', 'Close')}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>

      {/* Content */}
      <div className="p-4 max-h-80 overflow-y-auto">
        {isLoading && (
          <div className="flex items-center justify-center gap-2 py-6 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span className="text-sm">{t('Đang tra từ điển...', 'Looking up...')}</span>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 py-4 text-destructive">
            <AlertCircle className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
            <span className="text-sm">{error}</span>
          </div>
        )}

        {result && (
          <div className="space-y-3 text-sm">
            {/* IPA + part of speech */}
            <div className="flex items-center gap-2 text-muted-foreground">
              {result.pronunciationIpa && (
                <span className="font-mono text-xs">[{result.pronunciationIpa}]</span>
              )}
              {result.partOfSpeech && (
                <span className="rounded bg-muted px-1.5 py-0.5 text-xs">{result.partOfSpeech}</span>
              )}
            </div>

            {/* Definitions */}
            <div className="space-y-1">
              <p className="font-medium text-foreground">{result.definitionEn}</p>
              <p className="text-muted-foreground">{result.definitionVi}</p>
            </div>

            {/* Examples */}
            {result.exampleSentences?.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">
                  {t('Ví dụ', 'Examples')}
                </p>
                <ul className="space-y-1">
                  {result.exampleSentences.slice(0, 2).map((ex, i) => (
                    <li key={i} className="text-xs text-muted-foreground italic">
                      &ldquo;{ex}&rdquo;
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Synonyms */}
            {result.synonyms?.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">
                  {t('Từ đồng nghĩa', 'Synonyms')}
                </p>
                <div className="flex flex-wrap gap-1">
                  {result.synonyms.slice(0, 5).map((s) => (
                    <span key={s} className="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-700 dark:bg-green-950 dark:text-green-300">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Antonyms */}
            {result.antonyms?.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">
                  {t('Từ trái nghĩa', 'Antonyms')}
                </p>
                <div className="flex flex-wrap gap-1">
                  {result.antonyms.slice(0, 5).map((a) => (
                    <span key={a} className="rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
                      {a}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer — save button */}
      {result && (
        <div className="border-t border-border px-4 py-2.5">
          <Button
            variant="outline"
            size="sm"
            className="w-full gap-1.5"
            onClick={handleSave}
            disabled={isSaving}
          >
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            {isSaving
              ? t('Đang lưu...', 'Saving...')
              : t('Lưu vào từ vựng', 'Save to vocabulary')}
          </Button>
        </div>
      )}
    </div>
  );
}

// Hook to detect text selection and show dictionary popup
export function useDictionaryPopup() {
  const [popup, setPopup] = useState<{ word: string; position: { x: number; y: number } } | null>(null);

  const handleMouseUp = (e: React.MouseEvent) => {
    const selection = window.getSelection();
    const selected = selection?.toString().trim();

    if (selected && selected.length > 0 && selected.length <= 50 && /^[a-zA-Z\s'-]+$/.test(selected)) {
      const range = selection!.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      setPopup({
        word: selected,
        position: { x: rect.left, y: rect.bottom },
      });
    }
  };

  const closePopup = () => setPopup(null);

  return { popup, handleMouseUp, closePopup };
}
