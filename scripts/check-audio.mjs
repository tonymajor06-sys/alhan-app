// Checks that every recording the hymns use can be played (the owner, 2026-12-03: run it after adding recordings).
//
//   npx tsx scripts/check-audio.mjs           (every recording)
//   npx tsx scripts/check-audio.mjs --local   (skip the online check, e.g. with no internet)
//
// For each recording a hymn (or a recording to choose) points to, it checks that:
//   1. the file is in assets/audio,
//   2. macOS can read it as MP3 or AAC (what phones and browsers play) and it has a length,
//   3. it has a waveform and a loudness (node scripts/audio-waveforms.mjs),
//   4. it loads from the Cloudflare R2 bucket the app streams from, as audio (node scripts/upload-audio-r2.mjs).
// Prints what is wrong with each file that fails, and exits with 1 if any does.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const local = process.argv.includes('--local');

const { deaconCategories, seasons } = await import('../src/data/hymns-build.ts');
const { flattenHymns } = await import('../src/data/hymns.ts');
const { remoteAudioUrl } = await import('../src/data/audio.ts');
const { audioWaveforms } = await import('../src/data/audio-waveforms.ts');
const { audioLoudness } = await import('../src/data/audio-loudness.ts');

// Every recording, with a hymn that uses it (to say where it is)
const used = new Map();
for (const group of [...seasons, ...deaconCategories])
  for (const service of group.services)
    for (const hymn of flattenHymns(service.hymns))
      for (const version of [...hymn.versions, ...(hymn.bishop ?? [])])
        for (const file of [version.audio, ...(version.otherAudio ?? [])])
          if (file && !used.has(file)) used.set(file, hymn.id);

const problems = new Map();
const fail = (file, why) => problems.set(file, [...(problems.get(file) ?? []), why]);

for (const file of used.keys()) {
  const path = `${root}assets/audio/${file}`;
  if (!existsSync(path)) {
    fail(file, 'not in assets/audio');
    continue;
  }
  try {
    const info = execFileSync('afinfo', [path], { encoding: 'utf8' });
    const duration = Number(info.match(/estimated duration: ([\d.]+)/)?.[1] ?? 0);
    if (!/Data format:.*(\.mp3|aac)/i.test(info)) fail(file, `not MP3 or AAC (${info.match(/Data format:\s*(.*)/)?.[1]?.trim()})`);
    if (!(duration > 0.5)) fail(file, 'no length');
  } catch {
    fail(file, 'macOS cannot read it as audio');
  }
  if (!audioWaveforms[file] || audioLoudness[file] === undefined) fail(file, 'no waveform (node scripts/audio-waveforms.mjs)');
}

// Online, a few at a time
if (!local) {
  const files = [...used.keys()];
  for (let i = 0; i < files.length; i += 16) {
    await Promise.all(
      files.slice(i, i + 16).map(async (file) => {
        try {
          const response = await fetch(remoteAudioUrl(file), { method: 'HEAD' });
          const type = response.headers.get('content-type') ?? '';
          if (!response.ok) fail(file, `not online (${response.status}; node scripts/upload-audio-r2.mjs)`);
          else if (!/^audio\//.test(type)) fail(file, `served as ${type}, not audio`);
        } catch (error) {
          fail(file, `could not check online (${error.message})`);
        }
      })
    );
  }
}

for (const [file, why] of problems) console.log(`✗ ${file} (${used.get(file)}): ${why.join('; ')}`);
console.log(`\n${used.size - problems.size} of ${used.size} recordings can be played${local ? ' (not checked online)' : ''}.`);
process.exit(problems.size ? 1 : 0);
