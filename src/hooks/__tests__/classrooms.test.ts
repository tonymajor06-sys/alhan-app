import { classPath, parseListItems } from '../../constants/site';
import { assignHymn, createClassroom, joinClassroom, unassignHymn, useTeaching } from '../use-classrooms';
import { getLearnList, setLearnStatus } from '../use-learning';

jest.mock('../settings-storage', () => ({ readSetting: () => null, writeSetting: () => {} }));
jest.mock('../../data/search', () => ({ hymnSlug: (id: string) => id }));

// The teacher's classrooms outside a screen (the hook reads the same list)
jest.mock('react', () => ({ ...jest.requireActual('react'), useSyncExternalStore: (_s: unknown, get: () => unknown) => get() }));

describe('classrooms', () => {
  it('make a link that reads back as the same classroom', () => {
    const id = createClassroom(' Deacons class ', 'Mina');
    assignHymn(id, { hymnId: 'annual-vespers-blessed-is-he', language: 'coptic' });
    assignHymn(id, { hymnId: 'annual-vespers-blessed-is-he', language: 'coptic' }); // once only
    assignHymn(id, { hymnId: 'kiahk-midnight-hymn-36', language: 'arabic' });
    const classroom = useTeaching().find((c) => c.id === id)!;
    expect(classroom.name).toBe('Deacons class');
    expect(classroom.items).toHaveLength(2);

    const params = new URLSearchParams(classPath(classroom).replace(/^class\?/, ''));
    expect(params.get('c')).toBe(id);
    expect(params.get('n')).toBe('Deacons class');
    expect(params.get('t')).toBe('Mina');
    expect(parseListItems(params.get('h') ?? undefined)).toEqual([
      { slug: 'annual-vespers-blessed-is-he', language: 'coptic' },
      { slug: 'kiahk-midnight-hymn-36', language: 'arabic' },
    ]);

    unassignHymn(id, 'kiahk-midnight-hymn-36');
    expect(useTeaching().find((c) => c.id === id)!.items).toHaveLength(1);
  });

  it('put the hymns on Hymns to learn when joined, the new ones when joined again, and keep a known hymn known', () => {
    setLearnStatus('b', 'known');
    const classroom = { id: 'x', name: 'Class', teacher: 'Mina', items: [{ hymnId: 'a', language: 'coptic' as const }, { hymnId: 'b', language: 'coptic' as const }] };
    expect(joinClassroom(classroom)).toBe(1);
    expect(getLearnList().a.status).toBe('learning');
    expect(getLearnList().b.status).toBe('known');
    expect(joinClassroom({ ...classroom, items: [...classroom.items, { hymnId: 'c', language: 'coptic' }] })).toBe(1);
    expect(getLearnList().c.status).toBe('learning');
  });
});
