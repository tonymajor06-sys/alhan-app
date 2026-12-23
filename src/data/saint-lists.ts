import { Hymn, seasons } from './hymns';
import { StSaintTabInfo, stSaintTabInfo } from './st-saints';

// Hymns of the Saints' lists (Veneration, Other Doxologies...) with their hymns as built (words, recordings, as in
// the Hymns of the Saints season), for the screens. Their words come from st-saint-hymns.ts, read only when the hymns
// are built, so the phone app's release carries them once (2026-12-22).
export interface StSaintTab extends StSaintTabInfo {
  // In Spirit & Truth's order; a hymn without a saint is sung for every saint
  hymns: Hymn[];
}

const saintsSeason = seasons.find((s) => s.id === 'other');
export const stSaintTabs: StSaintTab[] = stSaintTabInfo.map((tab) => ({
  ...tab,
  hymns: saintsSeason?.services.find((s) => s.id === tab.id)?.hymns ?? [],
}));
