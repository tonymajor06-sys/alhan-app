interface KV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

export interface Env {
  ASSETS?: { fetch: (request: Request) => Promise<Response> };
  CLASSES?: KV;
}

const JSON_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

// Class codes (Learn > Classroom): six letters and digits that are hard to mix up (no 0/O, 1/I/L)
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE = /^[A-HJKMNP-Z2-9]{6}$/;
const newCode = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join('');
};

interface StoredClass {
  id: string;
  secret: string;
  name: string;
  teacher: string;
  h: string;
  updated: number;
}

// POST /api/class {code?, id, secret, name, teacher, h}: keeps a classroom under a code (a new one, or the teacher's
// own code updated: only the phone that made it knows its secret). GET /api/class/<code>: the classroom, for students.
async function classApi(request: Request, kv: KV, url: URL): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: JSON_HEADERS });
  const path = url.pathname.replace(/\/+$/, '');

  if (request.method === 'GET') {
    const code = decodeURIComponent(path.slice('/api/class/'.length)).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!CODE.test(code)) return json({ error: 'bad code' }, 400);
    const saved = await kv.get(`class:${code}`);
    if (!saved) return json({ error: 'not found' }, 404);
    const c = JSON.parse(saved) as StoredClass;
    return json({ code, id: c.id, name: c.name, teacher: c.teacher, h: c.h, updated: c.updated });
  }

  if (request.method !== 'POST' || path !== '/api/class') return json({ error: 'not found' }, 404);
  const text = await request.text();
  if (text.length > 20000) return json({ error: 'too long' }, 413);
  let body: Partial<StoredClass> & { code?: string };
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'bad request' }, 400);
  }
  const str = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : null);
  const id = str(body.id, 64);
  const secret = str(body.secret, 128);
  const name = str(body.name, 120);
  const teacher = str(body.teacher, 120);
  const h = str(body.h, 15000);
  if (!id || !secret || secret.length < 16 || name === null || teacher === null || h === null) return json({ error: 'bad request' }, 400);

  let code = typeof body.code === 'string' ? body.code.toUpperCase() : '';
  if (code) {
    if (!CODE.test(code)) return json({ error: 'bad code' }, 400);
    const saved = await kv.get(`class:${code}`);
    if (saved && (JSON.parse(saved) as StoredClass).secret !== secret) return json({ error: 'not yours' }, 403);
  } else {
    for (let tries = 0; tries < 8 && !code; tries++) {
      const candidate = newCode();
      if (!(await kv.get(`class:${candidate}`))) code = candidate;
    }
    if (!code) return json({ error: 'try again' }, 503);
  }
  const stored: StoredClass = { id, secret, name, teacher, h, updated: Date.now() };
  await kv.put(`class:${code}`, JSON.stringify(stored));
  return json({ code });
}

// Pages made for one name and shown for every other (a playlist's or a classroom's page, opened or refreshed at its
// own address): /playlist/<anything> is served playlist/[id].html, which reads its address once it opens
const DYNAMIC_PAGES: [RegExp, string][] = [
  [/^\/playlist\/[^/]+\/?$/, '/playlist/%5Bid%5D'],
  [/^\/classroom\/[^/]+\/?$/, '/classroom/%5Bid%5D'],
];

// Where the recordings are (the R2 bucket's domain, as in .env.example)
const AUDIO_ORIGIN = 'https://audio.copticpsalmody.com';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return new Response(
        JSON.stringify({ status: 'ok', service: 'coptic-psalmody-api' }),
        { status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' } }
      );
    }

    // A recording sent as a file to save (the reader's Download button on the website): /download/<file>?name=<title.ext>
    if (url.pathname.startsWith('/download/')) {
      const file = decodeURIComponent(url.pathname.slice('/download/'.length));
      if (!file || file.includes('/') || !/\.(m4a|mp3)$/i.test(file)) return new Response('Not Found', { status: 404 });
      const audio = await fetch(`${AUDIO_ORIGIN}/${encodeURIComponent(file)}`);
      if (!audio.ok || !audio.body) return new Response('Not Found', { status: 404 });
      const name = (url.searchParams.get('name') || file).replace(/[\\/:*?"<>|\r\n]/g, ' ').trim() || file;
      return new Response(audio.body, {
        headers: {
          'Content-Type': audio.headers.get('Content-Type') ?? 'audio/mpeg',
          ...(audio.headers.get('Content-Length') ? { 'Content-Length': audio.headers.get('Content-Length')! } : {}),
          'Content-Disposition': `attachment; filename="${file}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        },
      });
    }

    if (url.pathname === '/api/class' || url.pathname.startsWith('/api/class/')) {
      if (!env.CLASSES) return json({ error: 'unavailable' }, 503);
      try {
        return await classApi(request, env.CLASSES, url);
      } catch {
        return json({ error: 'unavailable' }, 503);
      }
    }

    // Fallback to static web assets
    if (env.ASSETS) {
      const response = await env.ASSETS.fetch(request);
      const dynamic = response.status === 404 && DYNAMIC_PAGES.find(([pattern]) => pattern.test(url.pathname));
      if (dynamic && url.pathname !== '/classroom/index') {
        const page = await env.ASSETS.fetch(new Request(new URL(dynamic[1], url.origin).toString(), request));
        if (page.ok) return new Response(page.body, { status: 200, headers: page.headers });
      }
      return response;
    }

    return new Response('Not Found', { status: 404 });
  },
};
