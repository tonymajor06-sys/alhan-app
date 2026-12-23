import { classHymns, parseListItems, WEB_BASE_URL } from '../constants/site';
import { Classroom, getJoined, getTeachingClassroom, updateClassroom } from './use-classrooms';
import { getLearnList, subscribeLearning } from './use-learning';
import { getListeningLog, subscribeListening } from './use-listening';
import { getSettings } from './use-settings';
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

// A code for a classroom the teacher made (the one it has, else a new one); null without internet. Asked twice at
// once (made, then Get a class code tapped), both get the same code.
const gettingCodes = new Map<string, Promise<string | null>>();
export function getClassCode(id: string): Promise<string | null> {
  const c = getTeachingClassroom(id);
  if (!c) return Promise.resolve(null);
  if (c.code) return Promise.resolve(c.code);
  const asking = gettingCodes.get(id);
  if (asking) return asking;
  const secret = c.secret ?? newSecret();
  if (!c.secret) updateClassroom(id, { secret });
  const promise = publishClassroom({ ...c, secret, code: undefined }).then((code) => {
    gettingCodes.delete(id);
    const now = getTeachingClassroom(id);
    if (code && now) updateClassroom(id, { code, secret, syncedAs: classSignature(c) });
    return code;
  });
  gettingCodes.set(id, promise);
  return promise;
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

// ---- Students ----
// A student's app sends their listening to each classroom they joined with a code: for its hymns, times played,
// seconds heard, when last, and whether marked learnt. Only the teacher (with the code's secret) can read it.
export interface StudentListening {
  id: string;
  name: string;
  hymns: Record<string, { p: number; s: number; l: number; k?: boolean }>;
  updated: number;
}

const post = async (path: string, body: unknown) => {
  try {
    const response = await fetch(`${API}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return response.ok ? ((await response.json()) as unknown) : null;
  } catch {
    return null;
  }
};

export function myListening(room: Classroom): StudentListening['hymns'] {
  const log = getListeningLog();
  const learn = getLearnList();
  const out: StudentListening['hymns'] = {};
  for (const { hymnId } of room.items) {
    const heard = log[hymnId];
    out[hymnId] = { p: heard?.plays ?? 0, s: heard?.seconds ?? 0, l: heard?.last ?? 0, ...(learn[hymnId]?.status === 'known' ? { k: true } : {}) };
  }
  return out;
}

export async function sendMyListening(room: Classroom): Promise<boolean> {
  if (!room.code || !room.sid) return false;
  return !!(await post(`${room.code}/student`, { sid: room.sid, name: getSettings().studentName.trim(), hymns: myListening(room) }));
}

export async function leaveOnServer(room: Classroom) {
  if (room.code && room.sid) await post(`${room.code}/student/leave`, { sid: room.sid });
}

// The students of a classroom the person teaches; null without internet
export async function fetchStudents(room: Classroom): Promise<StudentListening[] | null> {
  if (!room.code || !room.secret) return null;
  const answer = (await post(`${room.code}/students`, { secret: room.secret })) as { students?: StudentListening[] } | null;
  return Array.isArray(answer?.students) ? answer.students : null;
}

export async function removeStudent(room: Classroom, id: string): Promise<boolean> {
  if (!room.code || !room.secret) return false;
  return !!(await post(`${room.code}/students/remove`, { secret: room.secret, id }));
}

// Sends each joined classroom the student's listening by itself (nothing for the student to do): when the app opens,
// then after more listening or a hymn marked learnt, at most once every few minutes (the last bit a few minutes later)
const EVERY = 3 * 60 * 1000;
let lastSent = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let sentAs = '';
const sendAll = () => {
  timer = null;
  const rooms = getJoined().filter((r) => r.code && r.sid);
  if (!rooms.length) return;
  const now = JSON.stringify([getSettings().studentName, rooms.map((r) => [r.code, myListening(r)])]);
  if (now === sentAs) return;
  lastSent = Date.now();
  Promise.all(rooms.map(sendMyListening)).then((ok) => {
    if (ok.every(Boolean)) sentAs = now;
  });
};
export function scheduleListeningSend() {
  if (timer) return;
  timer = setTimeout(sendAll, Math.max(2000, lastSent + EVERY - Date.now()));
}
export function startListeningSends(): () => void {
  scheduleListeningSend();
  const stops = [subscribeListening(scheduleListeningSend), subscribeLearning(scheduleListeningSend)];
  return () => stops.forEach((stop) => stop());
}
