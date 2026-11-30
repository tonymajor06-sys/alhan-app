import { AppLanguage } from '@/hooks/use-settings';

import { copticMonths, copticToJdn, jdnToCoptic, toArabicDigits } from './coptic-calendar';
import { saintsData } from './saints-data';
import { normalizeForSearch, searchMatcher } from './search';

// The saints whose stories are well known, each with their story (see saints-data.ts),
// and the day of the Coptic year the Church remembers them

export interface Saint {
  id: string;
  month: number;
  day: number;
  name: Record<AppLanguage, string>;
  story: Record<AppLanguage, string>;
}

export const saints: Saint[] = saintsData.map(([month, day, index, nameEn, nameAr, storyEn, storyAr]) => ({
  id: `${month}-${day}-${index}`,
  month,
  day,
  name: { en: nameEn, ar: nameAr },
  story: { en: storyEn, ar: storyAr },
}));

export const saintById = (id: string) => saints.find((s) => s.id === id);

// "4 Babah" / "٤ بابه"
export const copticDayName = (month: number, day: number, lang: AppLanguage) =>
  `${lang === 'ar' ? toArabicDigits(day) : day} ${copticMonths[lang][month - 1]}`;

// That Coptic day in the church year around `today`
export const saintJdn = (month: number, day: number, today: number) => copticToJdn(jdnToCoptic(today).year, month, day);

// The soonest of a saint's feast days, on or after today
export function nextFeast(days: [number, number][], today: number) {
  const year = jdnToCoptic(today).year;
  const dates = days.map(([month, day]) => {
    const jdn = copticToJdn(year, month, day);
    return { month, day, jdn: jdn >= today ? jdn : copticToJdn(year + 1, month, day) };
  });
  return dates.sort((a, b) => a.jdn - b.jdn)[0] ?? null;
}

// Each saint's name and story folded for searching, made once (not again at every letter typed)
const foldedSaints = new Map<Saint, { name: string; story: string }>();
const folded = (s: Saint) => {
  let f = foldedSaints.get(s);
  if (!f) {
    f = { name: normalizeForSearch(`${s.name.en} ${s.name.ar}`), story: normalizeForSearch(`${s.story.en} ${s.story.ar}`) };
    foldedSaints.set(s, f);
  }
  return f;
};

// Names, or stories when no name fits; every word of the search has to be there
// (words found from their start, and a saint's other names: Abu Sefein is St Mercurius, see search-words.ts)
export function searchSaints(query: string, { namesOnly = false } = {}): Saint[] {
  const match = searchMatcher(query);
  if (!match) return [];
  // names with the very words typed first, then those found by another name (St Mary before "the Forty Virgins")
  const literal = (s: Saint) => (match.words.every((w) => folded(s).name.includes(w)) ? 0 : 1);
  const byName = saints.filter((s) => match.all(folded(s).name)).sort((a, b) => literal(a) - literal(b));
  // a name that fits is what was meant ("philo" is St Mercurius, not St Catherine's "philosophy"); stories only when no name fits
  if (namesOnly || byName.length) return byName;
  const byStory = saints.filter((s) => !byName.includes(s) && match.all(folded(s).story));
  return [...byName, ...byStory];
}

// Strips liturgical prefixes ("The Departure of", "The Martyrdom of", "استشهاد", "نياحة", etc.)
// and titles ("St.", "Pope", "القديس", "البابا") so saints can be sorted and browsed by their actual name
export function saintSortKey(title: string, lang: AppLanguage): string {
  if (lang === 'ar') {
    let s = title.replace(/[\u064B-\u065F\u0670]/g, '').trim();
    s = s.replace(/^[أإآ]/, 'ا');
    s = s.replace(/^(نياحة|استشهاد|تذكار|ظهور|تدشين|تكريس|نقل|معجزة|عيد|عودة|حضور|مجمع|اجتماع|دخول)\s+/, '');
    s = s.replace(/^(كنيسة\s+|دير\s+|مغارة\s+|رفات\s+|جسد\s+|رأس\s+|أعضاء\s+|شفاء\s+)/, '');
    let prev = '';
    while (prev !== s) {
      prev = s;
      s = s.replace(/^(القديس(?:ة|ان|ين|ات)?|الشهيد[ةين]*|الأنبا|البابا|أبونا|رئيس الملائكة|النبي|الصدّيق[ة]*|الاب|الأب|مار\s+|المكرم[ة]*|العظيم[ة]*|الأمير|القمص|الأرشيدياكون)\s*/, '');
    }
    s = s.replace(/^[أإآ]/, 'ا');
    return s.trim();
  }
  let s = title.trim();
  let prev = '';
  while (prev !== s) {
    prev = s;
    s = s.replace(/^(the\s+)?(departure|martyrdom|commemoration|apparition|consecration|relocation|appearance|feast|miracle|translation|return|discovery|assembly|memorial|healing|entry)\s+(of\s+)?(the\s+)?/i, '');
    s = s.replace(/^(church\s+of\s+|relics\s+of\s+|body\s+of\s+|head\s+of\s+)/i, '');
    s = s.replace(/^(the\s+)?(holy\s+|great\s+|blessed\s+|honored\s+|righteous\s+)/i, '');
    s = s.replace(/^(sts?\.|saints?\b|pope\b|anba\b|abba\b|father\b|fr\.\b|prophet\b|archangel\b|righteous\b)\s*/i, '');
  }
  s = s.replace(/^["'\u2018\u2019]/, '').replace(/^the\s+/i, '');
  return s.trim();
}

export function saintSortLetter(saint: Saint, lang: AppLanguage): string {
  const key = saintSortKey(saint.name[lang], lang);
  const first = key.charAt(0);
  if (lang === 'ar') {
    if (/[أإآا]/.test(first)) return 'ا';
    return first || 'ا';
  }
  const upper = first.toUpperCase();
  return /[A-Z]/.test(upper) ? upper : '#';
}

export interface SaintLetterGroup {
  letter: string;
  saints: Saint[];
}

export function saintsByAlphabet(lang: AppLanguage): SaintLetterGroup[] {
  const map = new Map<string, Saint[]>();
  const sorted = [...saints].sort((a, b) =>
    saintSortKey(a.name[lang], lang).localeCompare(saintSortKey(b.name[lang], lang), lang === 'ar' ? 'ar' : 'en')
  );
  for (const s of sorted) {
    const letter = saintSortLetter(s, lang);
    if (!map.has(letter)) map.set(letter, []);
    map.get(letter)!.push(s);
  }
  return [...map.entries()].map(([letter, group]) => ({ letter, saints: group }));
}

export const saintsStrings = {
  en: {
    title: 'Saints',
    subtitle: 'The stories of the saints',
    today: 'Today',
    todayFeast: "Today's Feast",
    readStory: 'Read commemoration ›',
    search: 'Search saints by name or story',
    noResults: 'No saints found',
    alphabetical: 'All Saints (A–Z)',
    allLetters: 'All',
    results: (n: number) => `${n} ${n === 1 ? 'saint' : 'saints'}`,
    none: 'This saint was not found',
    clear: 'Clear',
  },
  ar: {
    title: 'القديسون',
    subtitle: 'سير القديسين',
    today: 'اليوم',
    todayFeast: 'تذكار اليوم',
    readStory: 'اقرأ التذكار ‹',
    search: 'ابحث عن قديس بالاسم أو القصة',
    noResults: 'لا يوجد قديسون بهذا البحث',
    alphabetical: 'جميع القديسين (أبجدياً)',
    allLetters: 'الكل',
    results: (n: number) => `${toArabicDigits(n)} ${n === 1 ? 'قديس' : 'قديسين'}`,
    none: 'لم يُعثر على هذا القديس',
    clear: 'مسح',
  },
};

