import { classHymns, parseListItems, WEB_BASE_URL } from '../constants/site';
import { Classroom, getTeachingClassroom, updateClassroom } from './use-classrooms';
import type { LanguageType } from '../data/hymns';

// Class codes, kept by the website (worker/index.ts, /api/class): a teacher's classroom under six letters and digits
// that students type in to join. The phone app and the website both ask copticpsalmody.com.
const API = `${WEB_BASE_URL}/api/class`;

// A code as typed: spaces, dashes and small letters are fine
export const cleanCode = (typed: string) => typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const isCode = (code: string) => /^[A-HJKMNP-Z2-9]{6}$/.test(code);
// Shown in two halves so it is easy to read out: K7M 4QP
export const showCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

export const newSecret = () =>
  Array.from({ length: 24 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');

// Keeps the classroom under its code (a new code when it has none). Returns the code, or null when it could not
// (no internet, or the code is someone else's)
export async function publishClassroom(c: Classroom & { secret: string }): Promise<string | null> {
  try {
    const response = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: c.code, id: c.id, secret: c.secret, name: c.name, teacher: c.teacher, h: classHymns(c.items) }),
    });
    if (!response.ok) return null;
    const { code } = (await response.json()) as { code?: string };
    return typeof code === 'string' && isCode(code) ? code : null;
  } catch {
    return null;
  }
}

// The classroom under a code, with its hymns as page names ("slug") to find in the app; 'missing' when there is no
// such code, null when it could not be asked (no internet)
export interface FetchedClass {
  code: string;
  id: string;
  name: string;
  teacher: string;
  // The hymns as in a link's "h", and as page names and languages
  h: string;
  items: { slug: string; language: LanguageType }[];
}
export async function fetchClassroom(code: string): Promise<FetchedClass | 'missing' | null> {
  try {
    const response = await fetch(`${API}/${encodeURIComponent(code)}`, { cache: 'no-store' });
    if (response.status === 404 || response.status === 400) return 'missing';
    if (!response.ok) return null;
    const c = (await response.json()) as { code: string; id: string; name: string; teacher: string; h: string };
    return { code: c.code, id: c.id, name: c.name, teacher: c.teacher, h: c.h, items: parseListItems(c.h) };
  } catch {
    return null;
  }
}

// What a classroom's code holds, to tell when it has changed since it was sent
export const classSignature = (c: Classroom) => JSON.stringify([c.name, c.teacher, classHymns(c.items)]);
export const needsSync = (c: Classroom) => !!c.code && !!c.secret && c.syncedAs !== classSignature(c);

// A code for a classroom the teacher made (the one it has, else a new one); null without internet
export async function getClassCode(id: string): Promise<string | null> {
  const c = getTeachingClassroom(id);
  if (!c) return null;
  if (c.code) return c.code;
  const secret = c.secret ?? newSecret();
  if (!c.secret) updateClassroom(id, { secret });
  const code = await publishClassroom({ ...c, secret, code: undefined });
  if (code) updateClassroom(id, { code, secret, syncedAs: classSignature(c) });
  return code;
}

// Sends the classroom as it is now to its code (after hymns are assigned or removed); false without internet
export async function syncClassroom(id: string): Promise<boolean> {
  const c = getTeachingClassroom(id);
  if (!c?.code || !c.secret) return false;
  const signature = classSignature(c);
  const code = await publishClassroom({ ...c, secret: c.secret });
  if (code) updateClassroom(id, { syncedAs: signature });
  return !!code;
}
