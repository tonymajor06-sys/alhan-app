import { hasSaints, saintHymnsOn, saintRemindersOn, storySaintsOn, venerationsOn } from '../calendar-day';

describe("the calendar's day", () => {
  it('finds the saints remembered on a day, and their hymns', () => {
    expect(storySaintsOn(3, 12).map((s) => s.name.en)).toContain('Archangel Michael');
    const hymns = saintHymnsOn(3, 12);
    expect(hymns.some((h) => h.tab === 'veneration' && /michael/i.test(h.hymn.id))).toBe(true);
    expect(hymns.every((h) => h.saint.en)).toBe(true);
    expect(hasSaints(3, 12)).toBe(true);
  });

  it("gives the morning reminder each saint's Veneration once, and not the Four Incorporeal Creatures", () => {
    const mina = venerationsOn(3, 15);
    expect(mina.map((v) => v.hymnId)).toEqual(['veneration-melody-for-st-mena-the-wonderworker']);
    expect(saintHymnsOn(3, 8).some((h) => h.saint.en === 'Four Incorporeal Creatures')).toBe(false);
  });
});

describe("Saints' days reminders", () => {
  it('name every saint with a Veneration when no saints are chosen', () => {
    const all = saintRemindersOn(3, 25, null);
    expect(all.map((s) => s.saint.en)).toContain('St. Philopater Mercurius');
    expect(all.every((s) => s.veneration && s.url.startsWith('/hymn/'))).toBe(true);
  });

  it('name only the chosen saints, opening their hymns when they have no Veneration', () => {
    const chosen = ['mercurius', 'gabriel', 'kyrillos'];
    expect(saintRemindersOn(3, 25, chosen).map((s) => s.saint.en)).toEqual(['St. Philopater Mercurius']);
    expect(saintRemindersOn(3, 15, chosen)).toEqual([]); // St Mina's day, not chosen
    const gabriel = saintRemindersOn(4, 22, chosen)[0];
    expect(gabriel).toMatchObject({ veneration: false, url: '/hymns/other/saint/gabriel' });
  });
});
