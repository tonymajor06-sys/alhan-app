import { cleanCode, fetchClassroom, getClassCode, isCode, needsSync, showCode, syncClassroom } from '../class-codes';
import { assignHymn, createClassroom, getTeachingClassroom } from '../use-classrooms';

jest.mock('../settings-storage', () => ({ readSetting: () => null, writeSetting: () => {} }));
jest.mock('../../data/search', () => ({ hymnSlug: (id: string) => id }));

// The app's side of class codes, with the website's answers made up
const sent: Record<string, unknown>[] = [];
let online = true;
globalThis.fetch = jest.fn(async (url: string, init?: { body?: string }) => {
  if (!online) throw new Error('offline');
  if (init?.body) {
    sent.push(JSON.parse(init.body));
    return { ok: true, status: 200, json: async () => ({ code: 'K7M4QP' }) };
  }
  if (url.endsWith('/K7M4QP'))
    return { ok: true, status: 200, json: async () => ({ code: 'K7M4QP', id: 'r', name: 'Deacons', teacher: 'Mina', h: 'a.c,b.e' }) };
  return { ok: false, status: 404, json: async () => ({}) };
}) as unknown as typeof fetch;

describe('class codes', () => {
  it('read a code as typed', () => {
    expect(cleanCode(' k7m-4qp ')).toBe('K7M4QP');
    expect(isCode('K7M4QP')).toBe(true);
    expect(isCode('K7M4Q0')).toBe(false); // no 0, it looks like O
    expect(showCode('K7M4QP')).toBe('K7M 4QP');
  });

  it('get a code once, then send each change to it, and try again after a failure', async () => {
    const id = createClassroom('Deacons', 'Mina');
    expect(await getClassCode(id)).toBe('K7M4QP');
    expect(await getClassCode(id)).toBe('K7M4QP');
    expect(sent).toHaveLength(1);
    const room = getTeachingClassroom(id)!;
    expect(room.secret).toHaveLength(24);
    expect(needsSync(room)).toBe(false);

    assignHymn(id, { hymnId: 'annual-vespers-blessed-is-he', language: 'coptic' });
    expect(needsSync(getTeachingClassroom(id)!)).toBe(true);
    online = false;
    expect(await syncClassroom(id)).toBe(false);
    expect(needsSync(getTeachingClassroom(id)!)).toBe(true);
    online = true;
    expect(await syncClassroom(id)).toBe(true);
    expect(needsSync(getTeachingClassroom(id)!)).toBe(false);
    expect(sent[1]).toMatchObject({ code: 'K7M4QP', secret: room.secret, h: 'annual-vespers-blessed-is-he.c' });
  });

  it("read a code's classroom, and tell a wrong code from no internet", async () => {
    expect(await fetchClassroom('K7M4QP')).toMatchObject({ id: 'r', items: [{ slug: 'a', language: 'coptic' }, { slug: 'b', language: 'english' }] });
    expect(await fetchClassroom('ABCDEF')).toBe('missing');
    online = false;
    expect(await fetchClassroom('K7M4QP')).toBeNull();
    online = true;
  });
});
