'use client';

import { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Volume2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useLanguageStore } from '@/lib/store/language.store';

interface AudioPlayerProps {
  src: string;
  nextSrc?: string; // URL to preload for next question
  className?: string;
  'aria-label'?: string;
}

export function AudioPlayer({ src, nextSrc, className, 'aria-label': ariaLabel }: AudioPlayerProps) {
  const { t } = useLanguageStore();
  const audioRef = useRef<HTMLAudioElement>(null);
  const preloadRef = useRef<HTMLAudioElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    // Reset state when src changes
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setError(false);
    setIsLoading(true);

    const onLoadedMetadata = () => {
      setDuration(audio.duration);
      setIsLoading(false);
    };
    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onEnded = () => setIsPlaying(false);
    const onError = () => {
      setError(true);
      setIsLoading(false);
    };
    const onCanPlay = () => setIsLoading(false);

    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    audio.addEventListener('canplay', onCanPlay);

    return () => {
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('canplay', onCanPlay);
    };
  }, [src]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || error) return;

    try {
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        await audio.play();
        setIsPlaying(true);
      }
    } catch {
      setError(true);
    }
  };

  const handleRetry = () => {
    const audio = audioRef.current;
    if (!audio) return;
    setError(false);
    setIsLoading(true);
    audio.load();
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    const time = Number(e.target.value);
    audio.currentTime = time;
    setCurrentTime(time);
  };

  const formatTime = (seconds: number) => {
    if (!isFinite(seconds)) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3',
        className,
      )}
      role="region"
      aria-label={ariaLabel ?? t('Trình phát audio', 'Audio player')}
    >
      {/* Hidden audio elements */}
      <audio ref={audioRef} src={src} preload="metadata" />
      {nextSrc && <audio ref={preloadRef} src={nextSrc} preload="auto" className="hidden" />}

      {error ? (
        <div className="flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-destructive flex-shrink-0" aria-hidden="true" />
          <span className="flex-1 text-sm text-destructive">
            {t('Không thể phát audio', 'Failed to load audio')}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRetry}
            aria-label={t('Thử lại', 'Retry')}
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {t('Thử lại', 'Retry')}
          </Button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <Volume2 className="h-4 w-4 text-muted-foreground flex-shrink-0" aria-hidden="true" />

            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-full"
              onClick={togglePlay}
              disabled={isLoading}
              aria-label={isPlaying ? t('Tạm dừng', 'Pause') : t('Phát', 'Play')}
            >
              {isLoading ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-hidden="true" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>

            {/* Progress bar */}
            <div className="flex flex-1 items-center gap-2">
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={0.1}
                value={currentTime}
                onChange={handleSeek}
                className="h-1.5 w-full cursor-pointer accent-primary"
                aria-label={t('Vị trí phát', 'Playback position')}
                aria-valuemin={0}
                aria-valuemax={duration}
                aria-valuenow={currentTime}
                aria-valuetext={`${formatTime(currentTime)} / ${formatTime(duration)}`}
                style={{
                  background: `linear-gradient(to right, hsl(var(--primary)) ${progress}%, hsl(var(--muted)) ${progress}%)`,
                }}
              />
              <span className="min-w-[4rem] text-right text-xs text-muted-foreground tabular-nums">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
