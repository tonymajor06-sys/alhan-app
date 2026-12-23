import type { AppLanguage } from '@/hooks/use-settings';

import type { Hymn } from './hymns';
import { Saint, saints } from './saints';
import { stSaintTabs } from './saint-lists';
import { stSaints } from './st-saints';

// What the Coptic calendar shows for a day: the saints remembered on it (those with a story in the app), and the
// hymns sung for its saints from Hymns > Other (Veneration, Other Doxologies, Intercessions, Praxis and Gospel
// Responses, Verses of the Cymbals), as Spirit & Truth's Saint Selection has them.

// What each of those lists is called next to a hymn from it
export const saintHymnKind: Record<string, Record<AppLanguage, string>> = {
  veneration: { en: 'Veneration', ar: 'التمجيد' },
  'other-doxologies': { en: 'Doxology', ar: 'ذكصولوجية' },
  'other-intercessions': { en: 'Intercessions', ar: 'الهيتنيات' },
  'other-praxis-responses': { en: 'Praxis Response', ar: 'مرد الإبركسيس' },
  'other-gospel-responses': { en: 'Gospel Response', ar: 'مرد الإنجيل' },
  'other-cymbals': { en: 'Verses of the Cymbals', ar: 'أرباع الناقوس' },
};

const dayKey = (month: number, day: number) => `${month}-${day}`;

// The saints with a story, by day
const storySaintsByDay = new Map<string, Saint[]>();
// (the Four Incorporeal Creatures' story is in Saints, but they stay off the Calendar: the owner, 2026-11-17)
const STORIES_NOT_ON_CALENDAR = new Set(['3-8-0']);
for (const saint of saints) {
  if (STORIES_NOT_ON_CALENDAR.has(saint.id)) continue;
  const key = dayKey(saint.month, saint.day);
  storySaintsByDay.set(key, [...(storySaintsByDay.get(key) ?? []), saint]);
}

// Spirit & Truth's saints (keys of stSaints), by day; not the Four Incorporeal Creatures (the owner, 2026-11-17)
const NOT_ON_CALENDAR = new Set(['four-creatures']);
const stSaintsByDay = new Map<string, string[]>();
for (const [id, saint] of Object.entries(stSaints)) {
  if (NOT_ON_CALENDAR.has(id)) continue;
  for (const [month, day] of saint.days) {
    const key = dayKey(month, day);
    stSaintsByDay.set(key, [...(stSaintsByDay.get(key) ?? []), id]);
  }
}

export const storySaintsOn = (month: number, day: number): Saint[] => storySaintsByDay.get(dayKey(month, day)) ?? [];

export interface SaintHymn {
  hymn: Hymn;
  // The list it is in (a key of saintHymnKind)
  tab: string;
  saint: Record<AppLanguage, string>;
}

// The hymns for the day's saints, list by list in the order of Hymns > Other
export function saintHymnsOn(month: number, day: number): SaintHymn[] {
  const ids = new Set(stSaintsByDay.get(dayKey(month, day)) ?? []);
  if (!ids.size) return [];
  return stSaintTabs.flatMap((tab) =>
    tab.hymns.flatMap((hymn) => {
      const saintId = tab.saintOf[hymn.id];
      return saintId && ids.has(saintId) ? [{ hymn, tab: tab.id, saint: stSaints[saintId].name }] : [];
    })
  );
}

// The day's saints who have a Veneration, each once with their first one (for the morning reminder)
export function venerationsOn(month: number, day: number): { saint: Record<AppLanguage, string>; hymnId: string }[] {
  return saintHymnsOn(month, day)
    .filter((h) => h.tab === 'veneration')
    .filter((h, i, all) => all.findIndex((o) => o.saint.en === h.saint.en) === i)
    .map((h) => ({ saint: h.saint, hymnId: h.hymn.id }));
}

// The saints a morning reminder names on a day, and the page it opens: every saint with a Veneration (its first
// Veneration), or only the saints chosen in Settings (their Veneration, or their page of hymns when they have none)
export function saintRemindersOn(
  month: number,
  day: number,
  chosen: string[] | null
): { saint: Record<AppLanguage, string>; url: string; veneration: boolean }[] {
  if (!chosen) return venerationsOn(month, day).map((v) => ({ saint: v.saint, url: `/hymn/${v.hymnId}`, veneration: true }));
  return chosen
    .filter((id) => stSaints[id]?.days.some(([m, d]) => m === month && d === day))
    .map((id) => {
      const veneration = hymnsOfSaint(id).find((h) => h.tab === 'veneration');
      return {
        saint: stSaints[id].name,
        url: veneration ? `/hymn/${veneration.hymn.id}` : `/hymns/other/saint/${id}`,
        veneration: !!veneration,
      };
    });
}

// Whether a day remembers a saint (the calendar marks it with a dot)
export const hasSaints = (month: number, day: number) =>
  storySaintsByDay.has(dayKey(month, day)) || stSaintsByDay.has(dayKey(month, day));

// ---- Hymns > Other, saint by saint ----

// The saints in Spirit & Truth's order (that of its Doxologies: St Mary, the angels, St John the Baptist...), then any
// saint found only in the other lists, in the order of those lists
export const saintsInOrder: string[] = (() => {
  const tabs = [...stSaintTabs.filter((t) => t.id === 'other-doxologies'), ...stSaintTabs.filter((t) => t.id !== 'other-doxologies')];
  const order: string[] = [];
  for (const tab of tabs) for (const hymn of tab.hymns) {
    const id = tab.saintOf[hymn.id];
    if (id && !order.includes(id)) order.push(id);
  }
  return order;
})();

// A saint's hymns, list by list in the order of Hymns > Other (Veneration, Doxology, Intercessions, Praxis Response,
// Gospel Response, Verses of the Cymbals)
export const hymnsOfSaint = (saintId: string): { hymn: Hymn; tab: string }[] =>
  stSaintTabs.flatMap((tab) => tab.hymns.filter((hymn) => tab.saintOf[hymn.id] === saintId).map((hymn) => ({ hymn, tab: tab.id })));

// The story in the app (Saints) of each of Spirit & Truth's saints whose name is written differently there, checked
// by hand (St Mena is "St. Mina the Wonder-Worker"); the others are found by the same name on one of their days
const STORY_OF: Record<string, string> = {
  children: '5-3-0', 'peter-paul': '11-5-0', paul: '11-5-0', peter: '11-5-0', theodore: '11-20-0', 'theodore-anatolius': '5-12-2',
  mercurius: '3-25-0', mena: '3-15-0', apanoub: '11-24-0', sergius: '2-10-0', cosmas: '3-22-0', apakir: '6-6-0',
  demiana: '5-13-1', barbara: '4-8-1', severus: '6-14-0', cyril: '11-3-0', antony: '5-22-0', 'antony-paul': '5-22-0',
  'paul-hermit': '6-2-0', 'pishoy-paul': '11-8-0', pishoy: '11-8-0', maximus: '5-17-0', moses: '10-24-0', parsouma: '13-5-3',
  roweis: '2-21-3', takla: '12-24-1', 'three-youth': '9-10-0', habib: '12-15-1', 'pishoy-kamel': '7-12-202', eskhyron: '10-7-0',
  libya: '6-8-900', nopher: '10-16-0', simon: '4-6-0',
  // added 2026-12-03 from the Coptic Synaxarium (copticchurch.net)
  suriel: '5-27-1', 'four-creatures': '3-8-0', 'twenty-four': '3-24-0', sarapamon: '3-28-0', cyriacus: '11-15-1',
  'george-new': '10-19-2', justina: '1-21-1', timothy: '5-23-0', hilaria: '5-21-2', constantine: '7-28-0',
  'john-kame': '4-25-0', misael: '4-13-2', 'macarius-alexandria': '9-6-0',
};

export function storyOfSaint(saintId: string): Saint | undefined {
  const saint = stSaints[saintId];
  if (!saint) return undefined;
  if (STORY_OF[saintId]) return saints.find((s) => s.id === STORY_OF[saintId]);
  const plain = (name: string) => name.toLowerCase().replace(/^(sts?\.?|saint|the)\s+/, '').replace(/[^a-z]/g, '');
  return saint.days
    .flatMap(([month, day]) => storySaintsOn(month, day))
    .find((s) => plain(s.name.en) === plain(saint.name.en));
}
