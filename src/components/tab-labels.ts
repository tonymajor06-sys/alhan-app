import { AppLanguage } from '../hooks/use-settings';

// The tab bar's names (the playlist tab is Learn since 2026-12-22: Classroom, Hymns to learn, then the playlists)
export const tabLabels: Record<AppLanguage, { home: string; hymns: string; calendar: string; playlist: string; settings: string }> = {
  en: { home: 'Home', hymns: 'Hymns', calendar: 'Calendar', playlist: 'Learn', settings: 'Settings' },
  ar: { home: 'الرئيسية', hymns: 'الألحان', calendar: 'التقويم', playlist: 'تعلّم', settings: 'الإعدادات' },
};
