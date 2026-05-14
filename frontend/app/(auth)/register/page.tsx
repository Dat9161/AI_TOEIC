'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthStore } from '@/lib/store/auth.store';
import { useLanguageStore } from '@/lib/store/language.store';
import api from '@/lib/api';
import type { ApiResponse, AuthTokens, User } from '@/lib/types';
import { toast } from 'sonner';

interface RegisterResponse {
  user: User;
  access_token: string;
  refresh_token: string;
}

function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validatePassword(password: string): boolean {
  return password.length >= 8;
}

export default function RegisterPage() {
  const router = useRouter();
  const { setUser, setTokens } = useAuthStore();
  const { t } = useLanguageStore();

  const [form, setForm] = useState({ email: '', password: '', displayName: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [consent, setConsent] = useState(false);

  const validate = () => {
    const newErrors: Record<string, string> = {};

    if (!form.email) {
      newErrors.email = t('Email là bắt buộc', 'Email is required');
    } else if (!validateEmail(form.email)) {
      newErrors.email = t('Email không hợp lệ', 'Invalid email format');
    }

    if (!form.password) {
      newErrors.password = t('Mật khẩu là bắt buộc', 'Password is required');
    } else if (!validatePassword(form.password)) {
      newErrors.password = t('Mật khẩu phải có ít nhất 8 ký tự', 'Password must be at least 8 characters');
    }

    if (!consent) {
      newErrors.consent = t('Bạn phải đồng ý với điều khoản sử dụng', 'You must agree to the terms');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsLoading(true);
    try {
      const res = await api.post<ApiResponse<RegisterResponse>>('/auth/register', {
        email: form.email,
        password: form.password,
        displayName: form.displayName || undefined,
      });

      const { user, access_token, refresh_token } = res.data.data;
      setUser(user);
      setTokens(access_token, refresh_token);
      toast.success(t('Đăng ký thành công!', 'Registration successful!'));
      router.push('/dashboard');
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string; code?: string } } };
      const code = error.response?.data?.code;
      const message = error.response?.data?.message;

      if (code === 'EMAIL_ALREADY_EXISTS' || message?.toLowerCase().includes('email')) {
        setErrors({ email: t('Email này đã được sử dụng', 'This email is already in use') });
      } else {
        toast.error(message ?? t('Đăng ký thất bại', 'Registration failed'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
            <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" />
          </div>
          <CardTitle className="text-2xl">
            {t('Tạo tài khoản', 'Create an account')}
          </CardTitle>
          <CardDescription>
            {t('Bắt đầu hành trình luyện TOEIC của bạn', 'Start your TOEIC practice journey')}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Display name */}
            <div className="space-y-1.5">
              <Label htmlFor="displayName">
                {t('Tên hiển thị', 'Display name')}{' '}
                <span className="text-muted-foreground text-xs">({t('tùy chọn', 'optional')})</span>
              </Label>
              <Input
                id="displayName"
                type="text"
                autoComplete="name"
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                placeholder={t('Nguyễn Văn A', 'John Doe')}
              />
            </div>

            {/* Email */}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                aria-required="true"
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? 'email-error' : undefined}
                value={form.email}
                onChange={(e) => {
                  setForm({ ...form, email: e.target.value });
                  if (errors.email) setErrors({ ...errors, email: '' });
                }}
                placeholder="you@example.com"
              />
              {errors.email && (
                <p id="email-error" className="text-sm text-destructive" role="alert">
                  {errors.email}
                </p>
              )}
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <Label htmlFor="password">
                {t('Mật khẩu', 'Password')}
              </Label>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                aria-required="true"
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? 'password-error' : undefined}
                value={form.password}
                onChange={(e) => {
                  setForm({ ...form, password: e.target.value });
                  if (errors.password) setErrors({ ...errors, password: '' });
                }}
                placeholder={t('Ít nhất 8 ký tự', 'At least 8 characters')}
              />
              {errors.password && (
                <p id="password-error" className="text-sm text-destructive" role="alert">
                  {errors.password}
                </p>
              )}
            </div>

            {/* Consent checkbox */}
            <div className="flex items-start gap-2">
              <input
                id="consent"
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
                checked={consent}
                onChange={(e) => {
                  setConsent(e.target.checked);
                  if (errors.consent) setErrors({ ...errors, consent: '' });
                }}
                aria-required="true"
                aria-invalid={!!errors.consent}
                aria-describedby={errors.consent ? 'consent-error' : undefined}
              />
              <div>
                <Label htmlFor="consent" className="text-sm font-normal leading-snug">
                  {t('Tôi đồng ý với ', 'I agree to the ')}{' '}
                  <Link href="/terms" className="underline underline-offset-2 hover:text-primary">
                    {t('Điều khoản sử dụng', 'Terms of Service')}
                  </Link>{' '}
                  {t('và ', 'and ')}{' '}
                  <Link href="/privacy" className="underline underline-offset-2 hover:text-primary">
                    {t('Chính sách bảo mật', 'Privacy Policy')}
                  </Link>
                </Label>
                {errors.consent && (
                  <p id="consent-error" className="text-sm text-destructive mt-0.5" role="alert">
                    {errors.consent}
                  </p>
                )}
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading
                ? t('Đang đăng ký...', 'Creating account...')
                : t('Đăng ký', 'Create account')}
            </Button>
          </form>

          <p className="mt-4 text-center text-sm text-muted-foreground">
            {t('Đã có tài khoản?', 'Already have an account?')}{' '}
            <Link href="/login" className="font-medium underline underline-offset-2 hover:text-primary">
              {t('Đăng nhập', 'Log in')}
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
