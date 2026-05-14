'use client';

import { useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/lib/store/auth.store';
import { useLanguageStore } from '@/lib/store/language.store';
import { setTokens } from '@/lib/api';
import api from '@/lib/api';
import type { ApiResponse, User } from '@/lib/types';
import { toast } from 'sonner';
import { BookOpen } from 'lucide-react';

export default function OAuthCallbackPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setUser, setTokens: storeSetTokens } = useAuthStore();
  const { t } = useLanguageStore();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    const accessToken = searchParams.get('access_token');
    const refreshToken = searchParams.get('refresh_token');
    const error = searchParams.get('error');

    if (error) {
      toast.error(t('Đăng nhập OAuth thất bại', 'OAuth login failed'));
      router.replace('/login');
      return;
    }

    if (!accessToken || !refreshToken) {
      toast.error(t('Không nhận được token từ OAuth provider', 'No tokens received from OAuth provider'));
      router.replace('/login');
      return;
    }

    // Store tokens
    setTokens(accessToken, refreshToken);
    storeSetTokens(accessToken, refreshToken);

    // Fetch user profile
    api
      .get<ApiResponse<User>>('/users/me')
      .then((res) => {
        setUser(res.data.data);
        toast.success(t('Đăng nhập thành công!', 'Logged in successfully!'));
        router.replace('/dashboard');
      })
      .catch(() => {
        toast.error(t('Không thể lấy thông tin người dùng', 'Failed to fetch user profile'));
        router.replace('/login');
      });
  }, [searchParams, router, setUser, storeSetTokens, t]);

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 animate-pulse">
          <BookOpen className="h-6 w-6 text-primary" aria-hidden="true" />
        </div>
        <p className="text-muted-foreground">
          {t('Đang xử lý đăng nhập...', 'Processing login...')}
        </p>
      </div>
    </div>
  );
}
