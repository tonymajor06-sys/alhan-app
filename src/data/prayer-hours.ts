import { toArabicDigits } from './coptic-calendar';

// The hours of the Agpeya (the Coptic Book of Hours), for the reminders to pray them (Settings > Notifications > Prayer
// of the Hours, 2026-12-22, the owner's request). Each has the time it is usually prayed (minutes after midnight; the
// person can move it) and what it remembers, as the Agpeya itself says at its start.
export interface PrayerHour {
  id: string;
  name: { en: string; ar: string };
  minutes: number;
  remembers: { en: string; ar: string };
}

export const prayerHours: PrayerHour[] = [
  {
    id: 'prime',
    name: { en: 'Prime (the First Hour)', ar: 'صلاة باكر' },
    minutes: 6 * 60,
    remembers: { en: 'The Resurrection of Christ, the true Light', ar: 'قيامة المسيح، النور الحقيقي' },
  },
  {
    id: 'terce',
    name: { en: 'The Third Hour', ar: 'الساعة الثالثة' },
    minutes: 9 * 60,
    remembers: {
      en: 'The coming down of the Holy Spirit, and the trial of Christ before Pilate',
      ar: 'حلول الروح القدس، ومحاكمة المسيح أمام بيلاطس',
    },
  },
  {
    id: 'sext',
    name: { en: 'The Sixth Hour', ar: 'الساعة السادسة' },
    minutes: 12 * 60,
    remembers: { en: 'The Crucifixion of Christ', ar: 'صلب المسيح' },
  },
  {
    id: 'none',
    name: { en: 'The Ninth Hour', ar: 'الساعة التاسعة' },
    minutes: 15 * 60,
    remembers: { en: 'The death of Christ in the flesh on the Cross', ar: 'موت المسيح بالجسد على الصليب' },
  },
  {
    id: 'vespers',
    name: { en: 'Vespers (the Eleventh Hour)', ar: 'صلاة الغروب (الساعة الحادية عشرة)' },
    minutes: 17 * 60,
    remembers: { en: 'The taking down of the Body of Christ from the Cross', ar: 'إنزال جسد المسيح من على الصليب' },
  },
  {
    id: 'compline',
    name: { en: 'Compline (the Twelfth Hour)', ar: 'صلاة النوم (الساعة الثانية عشرة)' },
    minutes: 18 * 60,
    remembers: { en: 'The burial of Christ, and the end of our life', ar: 'دفن المسيح، ونهاية حياتنا' },
  },
  {
    id: 'veil',
    name: { en: 'The Prayer of the Veil', ar: 'صلاة الستار' },
    minutes: 21 * 60,
    remembers: { en: 'Looking back over the day before sleep (prayed by monks)', ar: 'محاسبة النفس قبل النوم (يصليها الرهبان)' },
  },
  {
    id: 'midnight',
    name: { en: 'The Midnight Prayer', ar: 'صلاة نصف الليل' },
    minutes: 0,
    remembers: { en: 'The Second Coming of Christ, as the wise virgins waited for the Bridegroom', ar: 'مجيء المسيح الثاني، كالعذارى الحكيمات المنتظرات العريس' },
  },
];

// "6:00 am", "٦:٠٠ ص"
export function formatHourTime(minutes: number, lang: 'en' | 'ar'): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const text = `${h12}:${String(m).padStart(2, '0')}`;
  return lang === 'ar' ? `${toArabicDigits(text)} ${h < 12 ? 'ص' : 'م'}` : `${text} ${h < 12 ? 'am' : 'pm'}`;
}
