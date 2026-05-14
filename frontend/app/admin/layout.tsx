'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { Users, FileText, Settings, BarChart2, Shield } from 'lucide-react';
import { useAuthStore } from '@/lib/store/auth.store';
import { useLanguageStore } from '@/lib/store/language.store';
import { cn } from '@/lib/utils';

const adminLinks = [
  { href: '/admin/questions', icon: FileText, labelVi: 'Câu hỏi', labelEn: 'Questions' },
  { href: '/admin/users', icon: Users, labelVi: 'Người dùng', labelEn: 'Users' },
  { href: '/admin/settings', icon: Settings, labelVi: 'Cài đặt', labelEn: 'Settings' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuthStore();
  const { t } = useLanguageStore();

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/login');
    } else if (user?.role !== 'ADMIN') {
      router.replace('/dashboard');
    }
  }, [isAuthenticated, user, router]);

  if (!isAuthenticated || user?.role !== 'ADMIN') {
    return null;
  }

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)]">
      {/* Sidebar */}
      <aside
        className="w-56 flex-shrink-0 border-r border-border bg-muted/30 p-4"
        aria-label={t('Admin navigation', 'Admin navigation')}
      >
        <div className="flex items-center gap-2 mb-6 px-2">
          <Shield className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="font-semibold text-sm">{t('Quản trị', 'Admin Panel')}</span>
        </div>

        <nav className="space-y-1">
          {adminLinks.map((link) => {
            const Icon = link.icon;
            const isActive = pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-accent/50',
                )}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                {t(link.labelVi, link.labelEn)}
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 pt-4 border-t border-border">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
          >
            <BarChart2 className="h-4 w-4" aria-hidden="true" />
            {t('Về trang chính', 'Back to app')}
          </Link>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto p-6">
        {children}
      </main>
    </div>
  );
}
