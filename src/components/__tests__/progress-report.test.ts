import { getListeningLog, noteListening } from '../../hooks/use-listening';
import { progressReport } from '../progress-report';

jest.mock('../../hooks/settings-storage', () => ({ readSetting: () => null, writeSetting: () => {} }));
jest.mock('../../hooks/use-playlist', () => ({
  findHymn: (id: string) => ({ id, title: id === 'a' ? 'Ⲧⲉⲛⲟⲩⲱϣⲧ (Verse of the Cymbals)' : 'Ⲁⲓⲕⲱϯ (Aikoti)', versions: [] }),
}));
jest.mock('../../data/hymn-titles', () => ({
  titleLines: (h: { title: string }) => {
    const [coptic, english] = h.title.replace(')', '').split(' (');
    return { main: english, coptic };
  },
}));

// The player sends an update about every half second while a recording plays
const play = (key: string, hymnId: string, from: number, to: number, duration = 300) => {
  for (let t = from; t <= to; t += 0.5) noteListening(key, hymnId, true, t, duration);
  noteListening(key, hymnId, false, to, duration);
};

describe('listening log', () => {
  it('counts a play once 15 seconds are heard, and adds up the time', () => {
    play('1', 'a', 0, 60);
    play('2', 'a', 0, 10); // too short to count as a play
    play('3', 'a', 0, 120);
    expect(getListeningLog().a.plays).toBe(2);
    expect(getListeningLog().a.seconds).toBe(190);
  });
  it('does not count a seek as listening', () => {
    noteListening('4', 'b', true, 0, 300);
    noteListening('4', 'b', true, 200, 300);
    noteListening('4', 'b', false, 200.5, 300);
    expect(getListeningLog().b?.seconds ?? 0).toBeLessThan(2);
  });
});

describe('progress report', () => {
  it('lists each hymn with its plays, minutes and when last', () => {
    const now = new Date(getListeningLog().a.last);
    const text = progressReport('Mina', { a: { status: 'learning', added: 1 }, c: { status: 'known', added: 2 } }, getListeningLog(), [], 'en', now);
    expect(text).toContain('Mina · ');
    expect(text).toContain('Learning:\n• Verse of the Cymbals (Ⲧⲉⲛⲟⲩⲱϣⲧ): played 2 times, 3 min, last today');
    expect(text).toContain('Learnt:\n• Aikoti (Ⲁⲓⲕⲱϯ): not played yet');
  });
});
