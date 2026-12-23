import { toArabicDigits } from '../data/coptic-calendar';
import { titleLines } from '../data/hymn-titles';
import { currentStreak, hymnsWithStatus, LearnList, longestStreak } from '../hooks/use-learning';
import { ListeningLog } from '../hooks/use-listening';
import { findHymn } from '../hooks/use-playlist';
import { AppLanguage } from '../hooks/use-settings';

// The progress a student sends their teacher (Hymns to learn > Send my progress to my teacher): their name, their
// streak, and for each hymn they are learning or have learnt how many times they played it, for how long and when
// last; then other hymns heard in the last week. Plain text, for WhatsApp, Messages or email.
const WEEK = 7 * 86400000;
const MAX_OTHERS = 8;

const words = {
  en: {
    heading: 'My hymn practice · Coptic Psalmody',
    streak: (n: number, best: number) => `${n} ${n === 1 ? 'day' : 'days'} in a row${best > n ? ` (best ${best})` : ''}`,
    noStreak: (best: number) => (best ? `No practice yet today (best ${best} days in a row)` : 'No days of practice yet'),
    learning: 'Learning',
    known: 'Learnt',
    others: 'Also listened to this week',
    assigned: 'Assigned',
    classroom: (name: string, teacher: string) => `Classroom: ${name}${teacher ? ` (${teacher})` : ''}`,
    notYet: 'not played yet',
    times: (n: number) => (n === 1 ? 'played once' : `played ${n} times`),
    minutes: (s: number) => (s < 60 ? 'under a minute' : `${Math.round(s / 60)} min`),
    last: 'last',
    today: 'today',
    yesterday: 'yesterday',
    days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    nothing: 'No hymns on my list yet.',
  },
  ar: {
    heading: 'تدريبي على الألحان · التسبحة القبطية',
    streak: (n: number, best: number) =>
      `${toArabicDigits(n)} ${n === 1 ? 'يوم' : 'أيام'} متتالية${best > n ? ` (الأفضل ${toArabicDigits(best)})` : ''}`,
    noStreak: (best: number) => (best ? `لا تدريب اليوم بعد (الأفضل ${toArabicDigits(best)} أيام متتالية)` : 'لا أيام تدريب بعد'),
    learning: 'أتعلّمها',
    known: 'تعلّمتها',
    others: 'استمعت أيضًا هذا الأسبوع',
    assigned: 'المطلوب',
    classroom: (name: string, teacher: string) => `الفصل: ${name}${teacher ? ` (${teacher})` : ''}`,
    notYet: 'لم يُشغَّل بعد',
    times: (n: number) => (n === 1 ? 'شُغّل مرة' : `شُغّل ${toArabicDigits(n)} مرات`),
    minutes: (s: number) => (s < 60 ? 'أقل من دقيقة' : `${toArabicDigits(Math.round(s / 60))} دقيقة`),
    last: 'آخر مرة',
    today: 'اليوم',
    yesterday: 'أمس',
    days: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
    months: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
    nothing: 'لا ألحان في قائمتي بعد.',
  },
};

// "today 7:40 pm", "yesterday 9:05 am", "Mon 21 Dec 7:40 pm"
function when(ms: number, lang: AppLanguage, now: Date): string {
  const w = words[lang];
  const d = new Date(ms);
  const h = d.getHours();
  const time = `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, '0')}`;
  const clock = lang === 'ar' ? `${toArabicDigits(time)} ${h < 12 ? 'ص' : 'م'}` : `${time} ${h < 12 ? 'am' : 'pm'}`;
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const daysAgo = Math.round((startOf(now) - startOf(d)) / 86400000);
  const day =
    daysAgo === 0
      ? w.today
      : daysAgo === 1
        ? w.yesterday
        : lang === 'ar'
          ? `${w.days[d.getDay()]} ${toArabicDigits(d.getDate())} ${w.months[d.getMonth()]}`
          : `${w.days[d.getDay()]} ${d.getDate()} ${w.months[d.getMonth()]}`;
  return `${day} ${clock}`;
}

// "Tue 22 Dec 2026"
const fullDate = (d: Date, lang: AppLanguage) => {
  const w = words[lang];
  const text = `${w.days[d.getDay()]} ${d.getDate()} ${w.months[d.getMonth()]} ${d.getFullYear()}`;
  return lang === 'ar' ? toArabicDigits(text) : text;
};

export function progressReport(
  name: string,
  entries: LearnList,
  log: ListeningLog,
  practiceDays: number[],
  lang: AppLanguage,
  now = new Date(),
  // Sent from a classroom: only its hymns, under its name
  classroom?: { name: string; teacher: string; hymnIds: string[] }
): string {
  const w = words[lang];
  const sep = lang === 'ar' ? '، ' : ', ';
  const line = (id: string) => {
    const hymn = findHymn(id);
    if (!hymn) return null;
    const { main, coptic } = titleLines(hymn, lang, 'both');
    const title = coptic ? `${main} (${coptic})` : main;
    const heard = log[id];
    const detail = heard?.seconds
      ? [w.times(heard.plays), w.minutes(heard.seconds), `${w.last} ${when(heard.last, lang, now)}`].join(sep)
      : w.notYet;
    return `• ${title}: ${detail}`;
  };
  const section = (title: string, ids: string[]) => {
    const lines = ids.map(line).filter((l): l is string => !!l);
    return lines.length ? [`${title}:`, ...lines, ''] : [];
  };

  const learning = hymnsWithStatus(entries, 'learning');
  const known = hymnsWithStatus(entries, 'known');
  const others = Object.entries(log)
    .filter(([id, l]) => !entries[id] && now.getTime() - l.last < WEEK && l.seconds >= 60 && findHymn(id))
    .sort(([, a], [, b]) => b.seconds - a.seconds)
    .slice(0, MAX_OTHERS)
    .map(([id]) => id);

  const streak = currentStreak(practiceDays);
  const best = longestStreak(practiceDays);
  const body = classroom
    ? [...section(w.assigned, classroom.hymnIds), ...section(w.others, others.filter((id) => !classroom.hymnIds.includes(id)))]
    : [...section(w.learning, learning), ...section(w.known, known), ...section(w.others, others)];
  return [
    w.heading,
    `${name.trim()} · ${fullDate(now, lang)}`,
    ...(classroom ? [w.classroom(classroom.name, classroom.teacher)] : []),
    streak ? `🔥 ${w.streak(streak, best)}` : w.noStreak(best),
    '',
    ...(body.length ? body : [w.nothing]),
  ]
    .join('\n')
    .trim();
}
