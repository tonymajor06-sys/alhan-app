import type { LanguageType } from './hymns';

// Recordings the owner added to assets/audio by hand (not from Archdeacon Arsani Sidarous's SoundCloud playlist, see
// arsani-audio.ts), given out the same way: each to the hymns it is for, in the language it is sung in; a hymn that
// already has a recording keeps it and gets this one as another recording to choose.
export const addedAudio: { file: string; hymns: string[]; language: LanguageType }[] = [
  // Ⲡⲓⲱⲓⲕ ⲛ̀ⲧⲉ ⲡ̀ⲱⲛϧ (The Bread of Life), Distribution (2026-12-03)
  // (the same hymn in the other seasons' Distributions too)
  {
    file: 'pioik-bread-of-life.mp3',
    hymns: ['annual-distribution-pi-oik', ...['nativity-fast-distribution', 'theophany-distribution', 'jonah-distribution', 'lent-weekend', 'apostles-distribution', 'stmary-distribution'].map((g) => `annual-distribution-pi-oik@${g}`)],
    language: 'coptic',
  },
  // Ⲭⲉⲣⲉ Ⲙⲁⲣⲓⲁ ϯⲟⲩⲣⲱ (Hail to Mary), the offertory hymn: Archdeacon Arsani Sidarous, and Matthew Gundy (2026-12-03)
  { file: 'shere-maria-arsani.mp3', hymns: ['annual-liturgy-offering-hail-to-mary'], language: 'coptic' },
  { file: 'shere-maria-matthew-gundy.mp3', hymns: ['annual-liturgy-offering-hail-to-mary'], language: 'coptic' },
  // Ⲁⲥⲡⲁⲍⲉⲥⲑⲉ ⲁⲗⲗⲏⲗⲟⲩⲥ (Greet one another with a holy kiss... Lord have mercy), before the Reconciliation (2026-12-03)
  { file: 'greet-one-another-coptic.mp3', hymns: ['d-annual-liturgy-faithful-greet-one-another', 'rites-filling-cup-greet-one-another'], language: 'coptic' },
  // Ⲡⲣⲟⲥⲉⲩⲝⲁⲥⲑⲉ (Pray.), the deacon's word in Vespers, Matins and the Offering of the Lamb (2026-12-03)
  { file: 'pray-coptic.mp3', hymns: ['d-annual-vespers-pray', 'd-annual-matins-pray', 'd-annual-offering-lamb-pray'], language: 'coptic' },
];
