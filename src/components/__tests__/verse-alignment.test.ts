import { flattenHymns } from '../../data/hymn-types';
import { deaconCategories, seasons } from '../../data/hymns-build';
import { hymnPlainText } from '../hymn-reader';
import { speakerOf, toVerses } from '../alhan-ui';

jest.mock('react-native-worklets', () => ({}));
jest.mock('react-native-reanimated', () => ({
  default: { View: 'View', createAnimatedComponent: (c: unknown) => c },
  useSharedValue: jest.fn(),
  useAnimatedStyle: jest.fn(),
  withTiming: jest.fn(),
  withRepeat: jest.fn(),
  cancelAnimation: jest.fn(),
}));
jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), setAudioModeAsync: jest.fn() }));

// Side by Side pairs verses by their place. Coptic in English and Arabic letters are written from the Coptic, and Arabic
// in English letters stands beside the Arabic, so they must have exactly the same verses (2026-12-05: Tasbeha's
// "Pilaos:" wasn't known as a speaker label, so 237 hymns were a verse off).
const families = [
  ['coptic', 'englishCoptic', 'arabicCoptic'],
  ['arabic', 'englishArabic'],
] as const;

const everyHymn = [...seasons, ...deaconCategories].flatMap((g) => g.services.flatMap((s) => flattenHymns(s.hymns)));

test('every speaker label is known in every language', () => {
  for (const label of ['Pilaos:', 'Pithiakon:', 'Pioweeb:', 'Pi-anaghnostees:', 'بي لاؤس:', 'بيذياكون:', "Esh-Sha'b:", 'Esh-Shammas:', 'Reader:', 'القارئ:'])
    expect(speakerOf(label)).toBeDefined();
});

test('written-out letters line up verse by verse with the text they come from', () => {
  const off: string[] = [];
  for (const hymn of everyHymn)
    for (const family of families) {
      const counts = family
        .filter((l) => hymn.versions.some((v) => v.language === l && v.text))
        .map((l) => [l, toVerses(hymnPlainText(hymn, l)).length] as const);
      if (new Set(counts.map(([, n]) => n)).size > 1) off.push(`${hymn.id}: ${counts.map(([l, n]) => `${l} ${n}`).join(', ')}`);
    }
  expect(off).toEqual([]);
});

test('no "Coptic" tab is a copy of the English', () => {
  const english = everyHymn.filter((h) => {
    const coptic = h.versions.find((v) => v.language === 'coptic')?.text ?? '';
    const letters = [...coptic.replace(/\([^)]*\)/g, '')].filter((c) => /\p{L}/u.test(c));
    const copticLetters = letters.filter((c) => /[Ⲁ-⳿Ϣ-ϯ]/u.test(c)).length;
    const recorded = h.versions.some((v) => v.language === 'coptic' && v.audio);
    return letters.length >= 40 && copticLetters / letters.length < 0.05 && !recorded;
  });
  expect(english.map((h) => h.id)).toEqual([]);
});
