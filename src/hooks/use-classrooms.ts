import { useSyncExternalStore } from 'react';

import { readSetting, writeSetting } from './settings-storage';
import { setLearnStatus, getLearnList } from './use-learning';
import type { PlaylistItem } from './use-playlist';

// Classrooms (Learn > Classroom, 2026-12-22, the owner's request). A teacher makes one, assigns hymns to learn and
// shares its link with everybody; a student who opens the link joins it, and its hymns go on their Hymns to learn.
// Everything is in the link and on each phone, no accounts. A teacher can also get a class code (kept on the website,
// worker/index.ts, with the hymns as they are now): students type it in to join, and a link with the code shows the
// hymns assigned since. Opening it again adds the new ones. Students send their progress back as a message.
export interface Classroom {
  // Made when the classroom is made, so a link shared again updates the same classroom on the students' phones
  id: string;
  name: string;
  teacher: string;
  items: PlaylistItem[];
  // Its class code (six letters and digits, kept on the website: students type it in to join)
  code?: string;
  // The teacher's own: only the phone that made the code can change what it holds
  secret?: string;
  // What the code last held (classSignature), so a change not yet sent is sent when the page is opened again
  syncedAs?: string;
  // A student's own: who they are to the classroom's code, so their listening is sent to the teacher (made on joining)
  sid?: string;
}

const TEACHING_KEY = 'alhan-classrooms-teaching';
const JOINED_KEY = 'alhan-classrooms-joined';

const load = (key: string): Classroom[] => {
  try {
    const saved = JSON.parse(readSetting(key) ?? '[]');
    return Array.isArray(saved) ? saved.filter((c) => c && typeof c.id === 'string' && Array.isArray(c.items)) : [];
  } catch {
    return [];
  }
};

let teaching = load(TEACHING_KEY);
let joined = load(JOINED_KEY);
const listeners = new Set<() => void>();
const save = () => {
  try {
    writeSetting(TEACHING_KEY, JSON.stringify(teaching));
    writeSetting(JOINED_KEY, JSON.stringify(joined));
  } catch {
    // it still applies for this session
  }
  listeners.forEach((l) => l());
};

const newSid = () => Array.from({ length: 24 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ---- Teaching ----
export function createClassroom(name: string, teacher: string): string {
  const id = newId();
  teaching = [...teaching, { id, name: name.trim(), teacher: teacher.trim(), items: [] }];
  save();
  return id;
}

export const getTeachingClassroom = (id: string) => teaching.find((c) => c.id === id);

export function updateClassroom(id: string, patch: Partial<Omit<Classroom, 'id'>>) {
  teaching = teaching.map((c) => (c.id === id ? { ...c, ...patch } : c));
  save();
}

export function assignHymn(id: string, item: PlaylistItem) {
  teaching = teaching.map((c) => (c.id === id && !c.items.some((i) => i.hymnId === item.hymnId) ? { ...c, items: [...c.items, item] } : c));
  save();
}

export function unassignHymn(id: string, hymnId: string) {
  teaching = teaching.map((c) => (c.id === id ? { ...c, items: c.items.filter((i) => i.hymnId !== hymnId) } : c));
  save();
}

export function deleteClassroom(id: string) {
  teaching = teaching.filter((c) => c.id !== id);
  save();
}

// ---- Joined ----
// Joins a classroom from its link, or brings it up to date: every assigned hymn not already on Hymns to learn is
// put on it as Learning (a hymn the student already knows stays known). Returns how many hymns were new.
export function joinClassroom(classroom: Classroom): number {
  const before = joined.find((c) => c.id === classroom.id);
  const learnList = getLearnList();
  let added = 0;
  for (const item of classroom.items) {
    if (!learnList[item.hymnId]) {
      setLearnStatus(item.hymnId, 'learning');
      added += 1;
    }
  }
  const { secret: _secret, syncedAs: _syncedAs, ...rest } = classroom;
  const kept = { ...rest, sid: before?.sid ?? rest.sid ?? newSid() };
  joined = before ? joined.map((c) => (c.id === classroom.id ? kept : c)) : [...joined, kept];
  save();
  return added;
}

export const getJoined = () => joined;

export function leaveClassroom(id: string) {
  joined = joined.filter((c) => c.id !== id);
  save();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useTeaching(): Classroom[] {
  return useSyncExternalStore(subscribe, () => teaching, () => teaching);
}

export function useJoined(): Classroom[] {
  return useSyncExternalStore(subscribe, () => joined, () => joined);
}
