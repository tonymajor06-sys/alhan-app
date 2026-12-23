import worker from '../index';

// The website's class codes (/api/class) with a KV kept in memory, and pages served at any name
const store = new Map<string, string>();
const env = {
  CLASSES: { get: async (k: string) => store.get(k) ?? null, put: async (k: string, v: string) => void store.set(k, v) },
  ASSETS: {
    fetch: async (request: Request) => {
      const path = decodeURIComponent(new URL(request.url).pathname);
      return path === '/classroom/[id]' || path === '/playlist/[id]' ? new Response(`page ${path}`) : new Response('missing', { status: 404 });
    },
  },
};
const call = (path: string, init?: RequestInit) => worker.fetch(new Request(`https://copticpsalmody.com${path}`, init), env);
const post = (body: unknown) => call('/api/class', { method: 'POST', body: JSON.stringify(body) });
const room = { id: 'room1', secret: 'a-secret-of-24-letters!!', name: 'Deacons', teacher: 'Mina', h: 'annual-vespers-blessed-is-he.c' };

describe('class codes on the website', () => {
  it('give a code, read it back, and let only its teacher change it', async () => {
    const made = await post(room);
    expect(made.status).toBe(200);
    const { code } = await made.json();
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);

    const read = await (await call(`/api/class/${code.toLowerCase().slice(0, 3)}-${code.slice(3)}`)).json();
    expect(read).toMatchObject({ code, id: 'room1', name: 'Deacons', teacher: 'Mina', h: room.h });
    expect(read.secret).toBeUndefined();

    expect((await post({ ...room, code, h: `${room.h},kiahk-midnight-hymn-36.a` })).status).toBe(200);
    expect((await (await call(`/api/class/${code}`)).json()).h).toBe(`${room.h},kiahk-midnight-hymn-36.a`);

    expect((await post({ ...room, code, secret: 'someone-else-entirely-xx', h: '' })).status).toBe(403);
    expect((await (await call(`/api/class/${code}`)).json()).h).toBe(`${room.h},kiahk-midnight-hymn-36.a`);
  });

  it('turn away codes that are not there and requests that are not right', async () => {
    expect((await call('/api/class/ABCDEF')).status).toBe(404);
    expect((await call('/api/class/0000')).status).toBe(400);
    expect((await post({ ...room, secret: 'short' })).status).toBe(400);
    expect((await call('/api/class', { method: 'POST', body: 'not json' })).status).toBe(400);
  });

  it("serve a playlist's or classroom's page at its own address", async () => {
    expect(await (await call('/classroom/lq3x9a2b')).text()).toBe('page /classroom/[id]');
    expect(await (await call('/playlist/abc')).text()).toBe('page /playlist/[id]');
    expect((await call('/nothing/here')).status).toBe(404);
  });
});

// Students, with a D1 kept in memory (only the statements the Worker uses)
describe("a classroom's students", () => {
  const rows = new Map<string, { code: string; sid: string; name: string; data: string; updated: number }>();
  const db = {
    prepare: (query: string) => {
      let values: unknown[] = [];
      const statement = {
        bind: (...v: unknown[]) => ((values = v), statement),
        run: async () => {
          if (query.startsWith('INSERT')) {
            const [code, sid, name, data, updated] = values as [string, string, string, string, number];
            rows.set(`${code}/${sid}`, { code, sid, name, data, updated });
          } else if (query.startsWith('DELETE')) rows.delete(`${values[0]}/${values[1]}`);
        },
        all: async () => ({ results: [...rows.values()].filter((r) => r.code === values[0]) }),
      };
      return statement;
    },
  };
  const withDb = { ...env, STUDENTS: db } as unknown as Parameters<typeof worker.fetch>[1];
  const send = (path: string, body: unknown) =>
    worker.fetch(new Request(`https://copticpsalmody.com/api/class/${path}`, { method: 'POST', body: JSON.stringify(body) }), withDb);

  it('keep each student’s listening for the teacher only, and let them leave', async () => {
    const { code } = await (await post({ ...room, id: 'room2' })).json();
    const sid = 'student-one-xxxxxxxxxxxx';
    expect((await send(`${code}/student`, { sid, name: 'Bishoy', hymns: { a: { p: 3, s: 125.6, l: 5, k: true, x: 'no' } } })).status).toBe(200);
    expect((await send(`${code}/student`, { sid: 'short', name: 'X', hymns: {} })).status).toBe(400);
    expect((await send(`ABCDEF/student`, { sid, name: 'X', hymns: {} })).status).toBe(404);

    expect((await send(`${code}/students`, { secret: 'not-the-teacher-at-all-x' })).status).toBe(403);
    const { students } = await (await send(`${code}/students`, { secret: room.secret })).json();
    expect(students).toEqual([{ id: sid, name: 'Bishoy', hymns: { a: { p: 3, s: 126, l: 5, k: true } }, updated: expect.any(Number) }]);

    await send(`${code}/student/leave`, { sid });
    expect((await (await send(`${code}/students`, { secret: room.secret })).json()).students).toEqual([]);
  });
});
