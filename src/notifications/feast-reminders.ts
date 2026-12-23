import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { dateToJdn, formatCopticDate, getSeasonInfo, jdnToCoptic, jdnToDate } from '@/data/coptic-calendar';
import { seasons } from '@/data/hymns';
import { prayerHours } from '@/data/prayer-hours';
import type { AppLanguage } from '@/hooks/use-settings';

// A reminder the evening before each feast, fast and season, e.g. "Tomorrow: Nayrouz",
// that opens its hymns when tapped. Scheduled on the phone, so no server or account is needed.

const CHANNEL_ID = 'feast-reminders';
const REMINDER_HOUR = 19; // 7 pm the day before
const DAYS_AHEAD = 200;
// iOS keeps at most 64 scheduled notifications per app: 34 for feasts (fewer by one for each prayer hour chosen, at
// most 8, each a single notification that repeats every day), 28 for saints
const MAX_REMINDERS = 34;
const SAINT_HOUR = 8; // 8 am on the saint's day
const MAX_SAINT_REMINDERS = 28;
const SAINT_CHANNEL_ID = 'saint-reminders';
const HOURS_CHANNEL_ID = 'prayer-hours';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// Asks for permission; false if the person said no
export async function requestReminderPermission(): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const asked = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: true },
    });
    return asked.granted;
  } catch {
    return false;
  }
}

// Replaces every scheduled reminder with a fresh set; runs whenever the app opens
export async function syncFeastReminders(
  lang: AppLanguage,
  enabled: boolean,
  saints = false,
  mySaints: string[] | null = null,
  hours: Record<string, number> = {}
) {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    const hourCount = await scheduleHourReminders(lang, hours);
    if (saints) await scheduleSaintReminders(lang, mySaints);
    if (!enabled) return;

    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: lang === 'ar' ? 'تذكير بالأعياد والأصوام' : 'Feast & fast reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    });

    const now = new Date();
    const upcoming = getSeasonInfo(dateToJdn(now), 200).upcoming.filter((ev) => ev.daysUntil <= DAYS_AHEAD);
    let scheduled = 0;
    for (const ev of upcoming) {
      if (scheduled >= MAX_REMINDERS - hourCount) break;
      const date = jdnToDate(ev.start - 1);
      date.setHours(REMINDER_HOUR, 0, 0, 0);
      if (date <= now) continue;

      const hasHymns = !!ev.seasonId && seasons.some((s) => s.id === ev.seasonId);
      const name = ev.name[lang];
      const title =
        ev.kind === 'feast'
          ? lang === 'ar' ? `غداً: ${name}` : `Tomorrow: ${name}`
          : lang === 'ar' ? `يبدأ غداً: ${name}` : `${name} begins tomorrow`;
      const body = hasHymns
        ? lang === 'ar' ? 'اضغط لفتح ألحان المناسبة.' : 'Tap to open its hymns.'
        : lang === 'ar' ? 'اضغط لفتح التقويم القبطي.' : 'Tap to open the Coptic calendar.';

      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          data: { url: hasHymns ? `/hymns/${ev.seasonId}` : '/calendar' },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL_ID },
      });
      scheduled += 1;
    }
  } catch {
    // Notifications unavailable (e.g. denied, or a simulator without support)
  }
}

// The morning of a saint's day with a Veneration: "Today: St Mina the Wonderworker" and today's Coptic date (its
// month), opening the Veneration (the Calendar when two saints share the day)
// (every saint with a Veneration, or only the saints chosen in Settings)
async function scheduleSaintReminders(lang: AppLanguage, mySaints: string[] | null) {
  const { saintRemindersOn } = await import('@/data/calendar-day');
  await Notifications.setNotificationChannelAsync(SAINT_CHANNEL_ID, {
    name: lang === 'ar' ? 'تذكير بتماجيد القديسين' : "Saints' days",
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  const now = new Date();
  const today = dateToJdn(now);
  let scheduled = 0;
  for (let jdn = today; jdn < today + DAYS_AHEAD && scheduled < MAX_SAINT_REMINDERS; jdn++) {
    const c = jdnToCoptic(jdn);
    const saints = saintRemindersOn(c.month, c.day, mySaints);
    if (!saints.length) continue;
    const date = jdnToDate(jdn);
    date.setHours(SAINT_HOUR, 0, 0, 0);
    if (date <= now) continue;
    const names = saints.map((s) => s.saint[lang]).join(lang === 'ar' ? ' و' : ' & ');
    const copticDate = formatCopticDate(jdn, lang);
    await Notifications.scheduleNotificationAsync({
      content: {
        title: lang === 'ar' ? `اليوم تذكار ${names}` : `Today: ${names}`,
        body: !saints.every((s) => s.veneration)
          ? lang === 'ar'
            ? `${copticDate} · اضغط لألحان ${saints.length > 1 ? 'القديسين' : 'القديس'}.`
            : `${copticDate} · Tap for ${saints.length > 1 ? 'their hymns' : 'the hymns'}.`
          : lang === 'ar'
            ? `${copticDate} · اضغط لترتيل ${saints.length > 1 ? 'التماجيد' : 'التمجيد'}.`
            : `${copticDate} · Tap to sing ${saints.length > 1 ? 'their Venerations' : 'the Veneration'}.`,
        data: { url: saints.length > 1 ? '/calendar' : saints[0].url },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: SAINT_CHANNEL_ID },
    });
    scheduled += 1;
  }
}

// Prayer of the Hours: every day at each hour chosen, "Time to pray the Sixth Hour" and what it remembers ("The
// Crucifixion of Christ"). Returns how
// many were scheduled.
async function scheduleHourReminders(lang: AppLanguage, hours: Record<string, number>): Promise<number> {
  const chosen = prayerHours.filter((h) => typeof hours[h.id] === 'number');
  if (!chosen.length) return 0;
  await Notifications.setNotificationChannelAsync(HOURS_CHANNEL_ID, {
    name: lang === 'ar' ? 'صلوات السواعي' : 'Prayer of the Hours',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  for (const hour of chosen) {
    const minutes = hours[hour.id];
    await Notifications.scheduleNotificationAsync({
      content: {
        title: lang === 'ar' ? `حان وقت ${hour.name.ar}` : `Time to pray ${hour.name.en.replace(/^The /, 'the ')}`,
        body: `${hour.remembers[lang]}.`,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: Math.floor(minutes / 60) % 24,
        minute: minutes % 60,
        channelId: HOURS_CHANNEL_ID,
      },
    });
  }
  return chosen.length;
}

// Opens the page a tapped reminder points to, including when the tap launched the app. Each tap opens its page once:
// the last response is remembered, so a layout shown again would otherwise open it again.
let openedResponse: string | null = null;
export function useReminderNavigation() {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response) return;
    const key = `${response.notification.request.identifier}@${response.notification.date}`;
    if (key === openedResponse) return;
    openedResponse = key;
    const url = response.notification.request.content.data?.url;
    if (typeof url === 'string') router.push(url as never);
  }, [response]);
}
