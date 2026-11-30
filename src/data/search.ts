import { displayTitle } from './arabic-titles';
import { copticToEnglish } from './english-coptic';
import { copticToTasbeha } from './tasbeha-coptic';
import { splitTitle } from './hymn-titles';
import { otherNames, soundKey } from './search-words';
import { deaconCategories, flattenHymns, Hymn, LanguageType, Season, seasons, Service } from './hymns';

// Marks people rarely type: Latin accents, Coptic overlines and jinkims, Arabic tashkeel and tatweel
const IGNORED_MARKS = /[̀-ͯ҃-҉ً-ٰٟۖ-ۭـ⳯-⳱︠-︯]/g;

const foldChar = (ch: string) =>
  ch
    .normalize('NFD')
    .replace(IGNORED_MARKS, '')
    .replace(/[ٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();

// The same folding over a whole text at once (many times faster than letter by letter, and the same result)
export const normalizeForSearch = (text: string) =>
  text
    .normalize('NFD')
    .replace(IGNORED_MARKS, '')
    .replace(/[ٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();

// Normalized text plus, for each of its characters, where it came from in the original (to cut snippets)
function normalizeWithMap(text: string): { folded: string; origin: number[] } {
  let folded = '';
  const origin: number[] = [];
  let i = 0;
  for (const ch of text) {
    const f = foldChar(ch);
    folded += f;
    for (let k = 0; k < f.length; k++) origin.push(i);
    i += ch.length;
  }
  return { folded, origin };
}

export interface HymnLocation {
  // Season or deacon category, then service
  group: { id: string; title: string };
  service: Service;
  kind: 'hymns' | 'responses';
}

export interface SearchResult {
  hymn: Hymn;
  location: HymnLocation;
  // Language whose text matched; null when the title matched
  language: LanguageType | null;
  snippet: string;
  // How many other places (services, seasons) have the same hymn
  alsoIn: number;
}

interface IndexEntry {
  hymn: Hymn;
  location: HymnLocation;
  titles: string[];
  // how each word of the English and English-letters titles sounds (see search-words.ts)
  titleSounds: string[];
  // the first words of each text (after a speaker's name), where a hymn is known by its opening
  openings: string[];
  // each language's text, as a number in `texts` (the "@" copies of a hymn share their texts, so each is looked at once)
  versions: { language: LanguageType; text: number }[];
  // the same hymn in another place (see searchHymns)
  sameKey: string;
}

// Every different hymn text, as written and folded for searching
const texts: { text: string; folded: string }[] = [];
const textIds = new Map<string, number>();
const textId = (text: string) => {
  let id = textIds.get(text);
  if (id === undefined) {
    id = texts.length;
    texts.push({ text, folded: normalizeForSearch(text) });
    textIds.set(text, id);
  }
  return id;
};

let index: IndexEntry[] | null = null;
// (while the index is built a little at a time, see prepareSearch)
let building: IndexEntry[] = [];
let buildNext = 0;
let locations: Map<string, { hymn: Hymn; location: HymnLocation }> | null = null;

// A hymn's id as it appears in links: a few generated ids contain spaces, which become dashes
export const hymnSlug = (id: string) => id.replace(/\s+/g, '-');

// Every hymn's slug, once each: the hymn and projector pages are built for each one on the website
export const allHymnSlugs = (): string[] =>
  [
    ...new Set(
      [...seasons, ...deaconCategories].flatMap((group) =>
        group.services.flatMap((service) => flattenHymns(service.hymns).map((h) => hymnSlug(h.id)))
      )
    ),
  ];

// Where a hymn lives (season or category, then service), found by its id or its link slug
export function locateHymn(id: string): { hymn: Hymn; location: HymnLocation } | undefined {
  if (!locations) {
    locations = new Map();
    for (const { group, kind } of [
      ...seasons.map((g) => ({ group: g, kind: 'hymns' as const })),
      ...deaconCategories.map((g) => ({ group: g, kind: 'responses' as const })),
    ]) {
      for (const service of group.services) {
        for (const hymn of flattenHymns(service.hymns)) {
          const entry = { hymn, location: { group, service, kind } };
          locations.set(hymn.id, entry);
          if (!locations.has(hymnSlug(hymn.id))) locations.set(hymnSlug(hymn.id), entry);
        }
      }
    }
  }
  return locations.get(id);
}

// The hymns just before and after this one in its service, in reading order (across groups,
// so the last part of a Theotokia leads on to the hymn after it)
export function neighborHymns(id: string): { previous?: Hymn; next?: Hymn } {
  const found = locateHymn(id);
  if (!found) return {};
  const order = flattenHymns(found.location.service.hymns);
  const i = order.findIndex((h) => h.id === found.hymn.id);
  return { previous: order[i - 1], next: order[i + 1] };
}

// ---- The same hymn in other seasons ----
// Matched by its English name, without a season's note ("Gospel Response (Coptic New Year)" is a Gospel Response)
const sameHymnKey = (title: string) =>
  (splitTitle(title).english ?? title)
    .toLowerCase()
    .replace(/\s*\((feast of [^)]*|[^)]*kiahk[^)]*|coptic new year|[^)]*sunday[^)]*|[^)]*lent[^)]*|nativity|theophany|vespers|matins)\)$/, '')
    .replace(/,\s*(vespers|matins|midnight praises)$/, '')
    .replace(/^(the|a) /, '')
    .replace(/^verses of the cymbals$/, 'verse of the cymbals')
    .replace(/^doxology intro$/, 'introduction to the doxologies')
    .trim();
const servicePart = (serviceId: string) => serviceId.match(/(vesper-praises|vespers|morning-praises|matins|liturgy|distribution|midnight)$/)?.[1] ?? '';

let bySameKey: Map<string, { season: Season; service: Service; hymn: Hymn }[]> | null = null;

// One version of this hymn in each season that has it, in the seasons' order; this hymn's own season included.
// Within a season, a copy of this very hymn wins, then the one in the same service (Vespers, Matins, ...).
export function hymnAcrossSeasons(id: string): { season: Season; hymn: Hymn }[] {
  const found = locateHymn(id);
  if (!found || found.location.kind !== 'hymns') return [];
  if (!bySameKey) {
    bySameKey = new Map();
    for (const season of seasons)
      for (const service of season.services)
        for (const hymn of flattenHymns(service.hymns)) {
          const key = sameHymnKey(hymn.title);
          bySameKey.set(key, [...(bySameKey.get(key) ?? []), { season, service, hymn }]);
        }
  }
  const matches = bySameKey.get(sameHymnKey(found.hymn.title)) ?? [];
  const part = servicePart(found.location.service.id);
  const base = (hymnId: string) => hymnId.split('@')[0];
  return seasons.flatMap((season) => {
    if (season.id === found.location.group.id) return [{ season, hymn: found.hymn }];
    const inSeason = matches.filter((m) => m.season === season);
    const best =
      inSeason.find((m) => base(m.hymn.id) === base(found.hymn.id)) ??
      inSeason.find((m) => servicePart(m.service.id) === part) ??
      inSeason[0];
    return best ? [{ season, hymn: best.hymn }] : [];
  });
}

const cleanText = (text: string) => text.replace(/(?:\\n)+/g, '\n\n');

// "Ⲡⲓⲗⲁⲟⲥ:", "People:", "الشعب:" and the like, alone on the first line
const SPEAKER_LINE = /^\s*\(?[^\n:]{1,30}\)?:\s*\n+/;
const openingOf = (text: string) => normalizeForSearch(text.replace(SPEAKER_LINE, '').slice(0, 80));

function titleVariants(coptic: string): string[] {
  const base = copticToEnglish(coptic);
  // the hymns' own spelling (Tasbeha's) and the alphabet chart's, so either one finds it
  const variants = [base, copticToTasbeha(coptic)];

  // Split after common Coptic demonstratives / articles (Ⲧⲁⲓ, Ϯ, Ⲡⲓ, Ⲧⲓ, Ⲛⲓ, Ⲫⲁⲓ)
  const prefixMatch = coptic.match(/^(Ⲧⲁⲓ|Ϯ|Ⲡⲓ|Ⲧⲓ|Ⲛⲓ|Ⲫⲁⲓ|ⲧⲁⲓ|ϯ|ⲡⲓ|ⲧⲓ|ⲛⲓ|ⲫⲁⲓ)(.+)$/);
  if (prefixMatch) {
    const p = copticToEnglish(prefixMatch[1]);
    const rest = copticToEnglish(prefixMatch[2]);
    variants.push(`${p} ${rest}`);
  }

  // Common vowel variants in English transliteration (ē -> i/e, ou -> o)
  for (const v of [...variants]) {
    variants.push(v.replace(/ē/g, 'i'));
    variants.push(v.replace(/ē/g, 'e'));
    variants.push(v.replace(/ou/g, 'o'));
    variants.push(v.replace(/ē/g, 'i').replace(/ou/g, 'o'));
  }

  return [...new Set(variants)];
}

// Every hymn in every season and deacon category, in order
let places: { hymn: Hymn; location: HymnLocation }[] | null = null;
const allPlaces = () =>
  (places ??= [
    ...seasons.map((g) => ({ group: g, kind: 'hymns' as const })),
    ...deaconCategories.map((g) => ({ group: g, kind: 'responses' as const })),
  ].flatMap(({ group, kind }) =>
    group.services.flatMap((service) => flattenHymns(service.hymns).map((hymn) => ({ hymn, location: { group, service, kind } })))
  ));

function indexEntry({ hymn, location }: { hymn: Hymn; location: HymnLocation }): IndexEntry {
  const versions = [...hymn.versions, ...(hymn.bishop ?? [])].filter((v) => v.text);
  const { coptic } = splitTitle(hymn.title);
  const titles = [hymn.title, displayTitle(hymn, 'ar'), ...(coptic ? titleVariants(coptic) : [])].map(normalizeForSearch);
  const firstText = hymn.versions.find((v) => v.text)?.text ?? '';
  return {
    hymn,
    location,
    // the title as written, in Arabic, and its Coptic words in English letters ("Ⲡⲟⲩⲣⲟ" is found by "pouro")
    titles,
    titleSounds: [...new Set(titles.flatMap((t) => t.split(/[^a-z]+/).map(soundKey).filter((k) => k.length >= 3)))],
    openings: hymn.versions.filter((v) => v.text).map((v) => openingOf(cleanText(v.text))),
    // the words said in the presence of the Pope or a bishop are found too
    versions: versions.map((v) => ({ language: v.language, text: textId(cleanText(v.text)) })),
    sameKey: `${normalizeForSearch(hymn.title)}|${normalizeForSearch(firstText.slice(0, 160))}`,
  };
}

// Index the hymns not indexed yet, for up to `ms` milliseconds (all of them when no time is given)
function buildSome(ms = Infinity): boolean {
  if (index) return true;
  const all = allPlaces();
  const until = Date.now() + ms;
  while (buildNext < all.length) {
    building.push(indexEntry(all[buildNext++]));
    if (buildNext % 50 === 0 && Date.now() > until) return false;
  }
  index = building;
  building = [];
  return true;
}

export const searchIsReady = () => index !== null;

// Builds the search index a little at a time, so the screen never freezes while it is made (the first search would
// otherwise read every hymn in the app at once). Search boxes call it as they appear.
let preparing: Promise<void> | null = null;
export function prepareSearch(): Promise<void> {
  if (index) return Promise.resolve();
  return (preparing ??= new Promise<void>((resolve) => {
    const step = () => (buildSome(12) ? resolve() : setTimeout(step, 0));
    setTimeout(step, 0);
  }));
}

function snippetAround(text: string, start: number, end: number): string {
  const from = Math.max(0, start - 40);
  const to = Math.min(text.length, end + 80);
  const body = text.slice(from, to).replace(/\s+/g, ' ').trim();
  return `${from > 0 ? '…' : ''}${body}${to < text.length ? '…' : ''}`;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---- Matching a search ----
// A word typed in English letters or Arabic must start a word ("philo" finds Philopater, not "philosophers"; Arabic
// may have و ف ب ل ك or ال in front); Coptic is found anywhere in a word, since Coptic joins its articles to the word.
const ARABIC = /[\u0600-\u06ff]/;
const COPTIC = /[\u2c80-\u2cff\u03e2-\u03ef]/;
const wordPattern = (word: string) => {
  const w = escapeRegExp(word);
  if (COPTIC.test(word)) return w;
  if (ARABIC.test(word)) return `(?:^|[^\\p{L}\\p{N}])(?:[وفبلك])?(?:ال)?${w}`;
  return `(?:^|[^\\p{L}\\p{N}])${w}`;
};
const phrasePattern = (words: string[]) => wordPattern(words[0]) + words.slice(1).map((w) => `[\\s\\p{P}]+${escapeRegExp(w)}`).join('');

// One thing the search looks for: a word, or a name with every other way it is written (see search-words.ts)
interface Term {
  pattern: RegExp;
  // the longest word of each way of writing it: a text without any of them is passed over without trying the pattern
  needles: string[];
  // a title before a name (St, Anba, Abba, Pope...): it helps a hymn come first but a hymn needn't have it
  optional?: boolean;
  // the word typed, in English letters, for words that sound the same in a title
  sound: string;
}

export interface SearchMatcher {
  words: string[];
  terms: Term[];
  // every term is somewhere in the text
  all: (folded: string) => boolean;
  // ...or in the title's words as they sound
  allBySound: (titleSounds: string[]) => boolean;
}

// Titles before a saint's name, which hymns write in many ways or leave out ("anba moses" finds St Moses the Strong)
const HONORIFICS = [
  'st', 'saint', 'sts', 'saints', 'anba', 'amba', 'abba', 'ava', 'mar', 'mari', 'fr', 'father', 'abouna', 'abuna', 'pope', 'papa',
  'القديس', 'القديسة', 'القديسين', 'الانبا', 'انبا', 'الأنبا', 'أنبا', 'مار', 'البابا', 'ابونا', 'أبونا', 'الشهيد', 'الشهيدة',
];
let honorifics: Set<string> | null = null;

export function searchMatcher(query: string): SearchMatcher | null {
  honorifics ??= new Set(HONORIFICS.map(normalizeForSearch));
  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.join('').length < 2) return null;
  const terms: Term[] = [];
  for (let i = 0; i < words.length; ) {
    const other = otherNames(words, i, normalizeForSearch);
    const length = other?.length ?? 1;
    const typed = words.slice(i, i + length);
    const names = other ? [...new Set([typed.join(' '), ...other.names])] : [typed.join(' ')];
    terms.push({
      pattern: new RegExp(names.map((n) => `(?:${phrasePattern(n.split(' '))})`).join('|'), 'u'),
      needles: [...new Set(names.map((n) => n.split(' ').reduce((a, b) => (b.length > a.length ? b : a))))],
      sound: length === 1 ? soundKey(typed[0]) : '',
      optional: length === 1 && honorifics.has(typed[0]),
    });
    i += length;
  }
  const required = terms.some((t) => !t.optional) ? terms.filter((t) => !t.optional) : terms;
  return {
    words,
    terms,
    all: (folded) => required.every((t) => t.needles.some((n) => folded.includes(n)) && t.pattern.test(folded)),
    allBySound: (titleSounds) =>
      required.every((t) => t.sound.length >= 3 && titleSounds.some((k) => k.startsWith(t.sound))),
  };
}

// Every word of the query must appear (in any order) in the title or in one language's text.
// The hymn whose name is what was typed comes first: titles that start with it, then titles that contain it, then
// titles that sound like it, then hymns that open with those words, then texts containing them as a phrase, then the rest.
// A hymn sung in many services is one result, in its own place, with how many other places have it (alsoIn).
// `within` keeps to one season or service.
let lastSearch: { key: string; results: SearchResult[] } | null = null;

export function searchHymns(query: string, limit = 50, within?: string): SearchResult[] {
  const key = `${query}|${limit}|${within ?? ''}`;
  if (lastSearch?.key === key && index) return lastSearch.results;
  const match = searchMatcher(query);
  if (!match) return [];
  const { words } = match;
  buildSome();
  // The words in order, allowing punctuation between them ("holy god" finds "Holy God,")
  const phrase = new RegExp(phrasePattern(words), 'u');
  // ...and at the very start, or right after an opening bracket ("Ⲡⲟⲩⲣⲟ (Hymn of Joy)" for "hymn of joy")
  const atStart = new RegExp(`(^|\\()[\\s\\p{P}]*${words.map(escapeRegExp).join('[\\s\\p{P}]+')}`, 'u');

  // What each text holds is worked out once per search (0 not yet, 1 no, 2 yes)
  const hasPhrase = new Uint8Array(texts.length);
  const hasAll = new Uint8Array(texts.length);
  const phraseIn = (id: number) =>
    (hasPhrase[id] ||= texts[id].folded.includes(words[0]) && phrase.test(texts[id].folded) ? 2 : 1) === 2;
  const allIn = (id: number) => (hasAll[id] ||= match.all(texts[id].folded) ? 2 : 1) === 2;

  type Found = { entry: IndexEntry; tier: number; language: LanguageType | null; text: number; withPhrase: boolean };
  const tiers: Found[][] = [[], [], [], [], [], []];
  for (const entry of index!) {
    if (within && entry.location.group.id !== within && entry.location.service.id !== within) continue;
    const titleStarts = entry.titles.some((t) => atStart.test(t));
    const titleTier = titleStarts ? 0 : entry.titles.some(match.all) ? 1 : match.allBySound(entry.titleSounds) ? 2 : -1;
    if (titleTier >= 0) {
      tiers[titleTier].push({ entry, tier: titleTier, language: null, text: entry.versions[0]?.text ?? -1, withPhrase: false });
      continue;
    }
    const withPhrase = entry.versions.find((v) => phraseIn(v.text));
    const version = withPhrase ?? entry.versions.find((v) => allIn(v.text));
    if (version) {
      const opens = entry.openings.some((o) => phrase.test(o) && phrase.exec(o)!.index === o.search(/\S/));
      const tier = opens ? 3 : withPhrase ? 4 : 5;
      tiers[tier].push({ entry, tier, language: version.language, text: version.text, withPhrase: !!withPhrase });
    }
  }
  // One result for a hymn found in many places: its own place first, then its copies; the same words in another
  // service (a doxology sung at Vespers, Matins and Midnight) count as the same hymn
  const isCopy = (f: Found) => (f.entry.hymn.id.includes('@') ? 1 : 0);
  const found: Found[] = [];
  const alsoIn = new Map<string, number>();
  for (const tier of tiers) {
    for (const f of tier.sort((a, b) => isCopy(a) - isCopy(b))) {
      const seen = alsoIn.get(f.entry.sameKey);
      if (seen !== undefined) alsoIn.set(f.entry.sameKey, seen + 1);
      else {
        alsoIn.set(f.entry.sameKey, 0);
        found.push(f);
      }
    }
  }
  // Only the results shown get a snippet, cut around the words found
  const results = found.slice(0, limit).map((f): SearchResult => {
    const text = texts[f.text]?.text ?? '';
    let snippet = snippetAround(text, 0, 0);
    if (f.language) {
      const { folded, origin } = normalizeWithMap(text);
      const hit = (f.withPhrase ? phrase : match.terms[0].pattern).exec(folded);
      const at = hit ? hit.index + (hit[0].length - hit[0].trimStart().length) : 0;
      const length = hit ? hit[0].trim().length : 0;
      const start = origin[at] ?? 0;
      const end = origin[at + Math.max(length, 1) - 1] ?? start;
      snippet = snippetAround(text, start, end + 1);
    }
    return {
      hymn: f.entry.hymn,
      location: f.entry.location,
      language: f.language,
      snippet,
      alsoIn: alsoIn.get(f.entry.sameKey) ?? 0,
    };
  });
  lastSearch = { key, results };
  return results;
}
