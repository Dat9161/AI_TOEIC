'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Language = 'vi' | 'en';

interface LanguageState {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (vi: string, en: string) => string;
}

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set, get) => ({
      language: 'vi',

      setLanguage: (language) => set({ language }),

      t: (vi, en) => (get().language === 'vi' ? vi : en),
    }),
    {
      name: 'language-preference',
    },
  ),
);
