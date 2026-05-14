'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Moon, Sun, Menu, X, BookOpen, BarChart2, CreditCard, LogOut, User } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/lib/store/auth.store';
import { useLanguageStore } from '@/lib/store/language.store';
import { cn } from '@/lib/utils';
import api from '@/lib/api';

const navLinks = [
  { href: '/practice', labelVi: 'Luyện tập', labelEn: 'Practice' },
  { href: '/test', labelVi: 'Thi thử', labelEn: 'Full Test' },
  { href: '/vocabulary', labelVi: 'Từ vựng', labelEn: 'Vocabulary' },
  { href: '/flashcards', labelVi: 'Flashcard', labelEn: 'Flashcards' },
  { href: '/dashboard', labelVi: 'Thống kê', labelEn: 'Analytics' },
];

export function Navbar() {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isAuthenticated, logout } = useAuthStore();
  const { language, setLanguage, t } = useLanguageStore();

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore errors — logout locally regardless
    }
    logout();
    window.location.href = '/login';
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-14 max-w-screen-2xl items-center px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <Link href="/" className="mr-6 flex items-center gap-2 font-semibold">
          <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" />
          <span className="hidden sm:inline">TOEIC Practice</span>
        </Link>

        {/* Desktop nav */}
        {isAuthenticated && (
          <nav className="hidden md:flex items-center gap-1 flex-1" aria-label="Main navigation">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  'px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
                  pathname.startsWith(link.href)
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-accent/50',
                )}
                aria-current={pathname.startsWith(link.href) ? 'page' : undefined}
              >
                {language === 'vi' ? link.labelVi : link.labelEn}
              </Link>
            ))}
          </nav>
        )}

        <div className="ml-auto flex items-center gap-2">
          {/* Language switcher */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
            aria-label={t('Chuyển sang tiếng Anh', 'Switch to Vietnamese')}
            className="text-xs font-medium"
          >
            {language === 'vi' ? 'EN' : 'VI'}
          </Button>

          {/* Dark/light mode toggle */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={t('Chuyển chế độ tối/sáng', 'Toggle dark/light mode')}
          >
            <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" aria-hidden="true" />
            <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" aria-hidden="true" />
          </Button>

          {/* Auth actions */}
          {isAuthenticated ? (
            <div className="hidden md:flex items-center gap-2">
              {user?.role === 'ADMIN' && (
                <Link href="/admin">
                  <Button variant="ghost" size="sm" aria-label="Admin panel">
                    Admin
                  </Button>
                </Link>
              )}
              <Link href="/profile">
                <Button variant="ghost" size="icon" aria-label={t('Hồ sơ', 'Profile')}>
                  <User className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleLogout}
                aria-label={t('Đăng xuất', 'Log out')}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-2">
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  {t('Đăng nhập', 'Log in')}
                </Button>
              </Link>
              <Link href="/register">
                <Button size="sm">{t('Đăng ký', 'Sign up')}</Button>
              </Link>
            </div>
          )}

          {/* Mobile menu toggle */}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? t('Đóng menu', 'Close menu') : t('Mở menu', 'Open menu')}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-border/40 bg-background px-4 py-3" role="navigation" aria-label="Mobile navigation">
          {isAuthenticated && (
            <nav className="flex flex-col gap-1 mb-3">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'px-3 py-2 rounded-md text-sm font-medium transition-colors',
                    pathname.startsWith(link.href)
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:text-foreground hover:bg-accent/50',
                  )}
                  aria-current={pathname.startsWith(link.href) ? 'page' : undefined}
                >
                  {language === 'vi' ? link.labelVi : link.labelEn}
                </Link>
              ))}
            </nav>
          )}

          <div className="flex flex-col gap-2 pt-2 border-t border-border/40">
            {isAuthenticated ? (
              <>
                <Link href="/profile" onClick={() => setMobileOpen(false)}>
                  <Button variant="ghost" size="sm" className="w-full justify-start gap-2">
                    <User className="h-4 w-4" aria-hidden="true" />
                    {t('Hồ sơ', 'Profile')}
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start gap-2"
                  onClick={handleLogout}
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  {t('Đăng xuất', 'Log out')}
                </Button>
              </>
            ) : (
              <>
                <Link href="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="ghost" size="sm" className="w-full">
                    {t('Đăng nhập', 'Log in')}
                  </Button>
                </Link>
                <Link href="/register" onClick={() => setMobileOpen(false)}>
                  <Button size="sm" className="w-full">
                    {t('Đăng ký', 'Sign up')}
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

// Flashcard badge showing due count
export function FlashcardBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span
      className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground"
      aria-label={`${count} cards due`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}
