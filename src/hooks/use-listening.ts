import { useSyncExternalStore } from 'react';

import { readSetting, writeSetting } from './settings-storage';

// How much each hymn's recordings have been listened to on this phone, for the progress sent to a teacher
// (Hymns to learn > Send my progress to my teacher, 2026-12-22, the owner's request): times played, minutes heard and
// when last. Kept on the phone only; nothing is sent anywhere unless the person shares it themselves.
export interface Listened {
  // Times played: a recording counts once 15 seconds of it are heard (or most of a shorter one)
  plays: number;
  seconds: number;
  // When it was last heard (ms since 1970)
  last: number;
}
export type ListeningLog = Record<string, Listened>;

const STORAGE_KEY = 'alhan-listening';
const COUNTS_AS_PLAY = 15;
// Time the player moved by more than this between two updates was a seek, not listening
const MAX_STEP = 5;

let log: ListeningLog = (() => {
  try {
    const saved = JSON.parse(readSetting(STORAGE_KEY) ?? '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? (saved as ListeningLog) : {};
  } catch {
    return {};
  }
})();
const listeners = new Set<() => void>();

// The recording being heard now: what is heard is added to the log every 15 seconds, and when it pauses or changes
let current: { key: string; hymnId: string; lastTime: number; heard: number; pending: number; counted: boolean } | null = null;

const flush = () => {
  if (!current || current.pending <= 0) return;
  const { hymnId } = current;
  const old = log[hymnId] ?? { plays: 0, seconds: 0, last: 0 };
  const play = !current.counted && current.heard >= COUNTS_AS_PLAY;
  if (play) current.counted = true;
  log = { ...log, [hymnId]: { plays: old.plays + (play ? 1 : 0), seconds: Math.round(old.seconds + current.pending), last: Date.now() } };
  current.pending = 0;
  try {
    writeSetting(STORAGE_KEY, JSON.stringify(log));
  } catch {
    // it still counts for this session
  }
  listeners.forEach((l) => l());
};

// Called with each update from the player: the track playing (its place in the queue, `key`), whether it is playing,
// and where it is. A track heard again from its start (Repeat) is a new play.
export function noteListening(key: string, hymnId: string, playing: boolean, time: number, duration: number) {
  const restarted = current?.key === key && time < 1 && current.lastTime > COUNTS_AS_PLAY;
  if (!current || current.key !== key || restarted) {
    flush();
    current = { key, hymnId, lastTime: time, heard: 0, pending: 0, counted: false };
    return;
  }
  const step = time - current.lastTime;
  current.lastTime = time;
  if (playing && step > 0 && step < MAX_STEP) {
    current.heard += step;
    current.pending += step;
  }
  // A short recording counts once most of it is heard
  const short = duration > 0 && duration < COUNTS_AS_PLAY * 1.25 && current.heard >= duration * 0.8;
  if (current.pending >= COUNTS_AS_PLAY || (!playing && current.pending > 0) || (short && !current.counted)) {
    if (short) current.heard = Math.max(current.heard, COUNTS_AS_PLAY);
    flush();
  }
}

export const getListeningLog = () => log;

export const subscribeListening = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useListeningLog(): ListeningLog {
  return useSyncExternalStore(subscribeListening, () => log, () => log);
}
