'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Save, Zap, Flag, FileText, ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLanguageStore } from '@/lib/store/language.store';
import api from '@/lib/api';
import type { ApiResponse } from '@/lib/types';
import { toast } from 'sonner';

interface AiConfig {
  aiExplanationEnabled: boolean;
  aiDictionaryEnabled: boolean;
  aiChatEnabled: boolean;
  freeRateLimit: number;
  premiumRateLimit: number;
}

interface FeatureFlag {
  id: string;
  flagKey: string;
  isEnabled: boolean;
  description: string;
}

interface AiPrompt {
  id: string;
  promptType: string;
  version: number;
  isActive: boolean;
  promptTemplate: string;
  createdAt: string;
}

export default function AdminSettingsPage() {
  const { t } = useLanguageStore();
  const queryClient = useQueryClient();

  const { data: aiConfig, isLoading: configLoading } = useQuery({
    queryKey: ['admin-ai-config'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<AiConfig>>('/admin/ai-config');
      return res.data.data;
    },
  });

  const { data: featureFlags } = useQuery({
    queryKey: ['admin-feature-flags'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<FeatureFlag[]>>('/admin/feature-flags');
      return res.data.data;
    },
  });

  const { data: aiPrompts } = useQuery({
    queryKey: ['admin-ai-prompts'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<AiPrompt[]>>('/admin/ai-prompts');
      return res.data.data;
    },
  });

  const [freeLimit, setFreeLimit] = useState('');
  const [premiumLimit, setPremiumLimit] = useState('');

  const updateConfigMutation = useMutation({
    mutationFn: (data: Partial<AiConfig>) => api.patch('/admin/ai-config', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-ai-config'] });
      toast.success(t('Đã cập nhật cấu hình', 'Configuration updated'));
    },
    onError: () => toast.error(t('Không thể cập nhật', 'Update failed')),
  });

  const updateFlagMutation = useMutation({
    mutationFn: ({ key, isEnabled }: { key: string; isEnabled: boolean }) =>
      api.patch(`/admin/feature-flags/${key}`, { isEnabled }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-feature-flags'] });
      toast.success(t('Đã cập nhật feature flag', 'Feature flag updated'));
    },
  });

  const activatePromptMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/admin/ai-prompts/${id}/activate`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-ai-prompts'] });
      toast.success(t('Đã kích hoạt prompt', 'Prompt activated'));
    },
  });

  if (configLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label={t('Đang tải...', 'Loading...')} />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-xl font-bold">{t('Cài đặt', 'Settings')}</h1>

      {/* AI Config */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Zap className="h-4 w-4 text-primary" aria-hidden="true" />
            {t('Cấu hình AI', 'AI Configuration')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="freeLimit">{t('Giới hạn Free tier (req/ngày)', 'Free tier limit (req/day)')}</Label>
              <Input
                id="freeLimit"
                type="number"
                defaultValue={aiConfig?.freeRateLimit}
                value={freeLimit || String(aiConfig?.freeRateLimit ?? 50)}
                onChange={(e) => setFreeLimit(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="premiumLimit">{t('Giới hạn Premium tier (req/ngày)', 'Premium tier limit (req/day)')}</Label>
              <Input
                id="premiumLimit"
                type="number"
                defaultValue={aiConfig?.premiumRateLimit}
                value={premiumLimit || String(aiConfig?.premiumRateLimit ?? 200)}
                onChange={(e) => setPremiumLimit(e.target.value)}
              />
            </div>
          </div>
          <Button
            size="sm"
            className="gap-1.5"
            onClick={() =>
              updateConfigMutation.mutate({
                freeRateLimit: freeLimit ? Number(freeLimit) : undefined,
                premiumRateLimit: premiumLimit ? Number(premiumLimit) : undefined,
              })
            }
            disabled={updateConfigMutation.isPending}
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {t('Lưu', 'Save')}
          </Button>
        </CardContent>
      </Card>

      {/* Feature Flags */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Flag className="h-4 w-4 text-primary" aria-hidden="true" />
            {t('Feature Flags', 'Feature Flags')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(featureFlags ?? []).map((flag) => (
            <div key={flag.id} className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium font-mono">{flag.flagKey}</p>
                <p className="text-xs text-muted-foreground">{flag.description}</p>
              </div>
              <button
                role="switch"
                aria-checked={flag.isEnabled}
                aria-label={`${flag.flagKey}: ${flag.isEnabled ? t('Bật', 'On') : t('Tắt', 'Off')}`}
                onClick={() => updateFlagMutation.mutate({ key: flag.flagKey, isEnabled: !flag.isEnabled })}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  flag.isEnabled ? 'bg-primary' : 'bg-muted'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    flag.isEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* AI Prompts */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
            {t('AI Prompt Versions', 'AI Prompt Versions')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {(aiPrompts ?? []).map((prompt) => (
            <div key={prompt.id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{prompt.promptType}</span>
                  <span className="text-xs text-muted-foreground">v{prompt.version}</span>
                  {prompt.isActive && (
                    <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-700 dark:bg-green-950 dark:text-green-300">
                      {t('Đang dùng', 'Active')}
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {new Date(prompt.createdAt).toLocaleDateString()}
                </p>
              </div>
              {!prompt.isActive && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => activatePromptMutation.mutate(prompt.id)}
                  disabled={activatePromptMutation.isPending}
                >
                  {t('Kích hoạt', 'Activate')}
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Audit Logs link */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="text-sm font-medium">{t('Audit Logs', 'Audit Logs')}</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                const res = await api.get('/admin/audit-logs?pageSize=10');
                console.log('Audit logs:', res.data);
                toast.info(t('Xem console để xem audit logs', 'Check console for audit logs'));
              }}
            >
              {t('Xem logs', 'View logs')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
