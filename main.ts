// Teluk Senja — the hand-in program (Node 22, standard library only).
// It gathers the game and its screenshots from beside this file, copies
// them to /output (or $MAKEFUN_OUTPUT_DIR when set), and writes
// /output/dossier.json with the vendored make.fun library, so the judge
// can read the game from the dossier alone.
//
// Run it locally first:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, openSync, closeSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps from the scorer: the dossier text is capped at 160 KiB, at most four
// screenshots of 256 KiB each, game/ at most 993 entries / 48 MiB, and no
// path under game/ longer than 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log('dossier.json written to', outDir);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at the first problem it meets; list them all so a
  // local run shows everything that needs fixing at once.
  console.error(`main.ts: dossier refused (${collectProblems(outDir).length} problem(s)):`);
  for (const problem of collectProblems(outDir)) console.error('  ' + problem);
  console.error(`(buildDossier stopped at: ${err.message})`);
  process.exitCode = 1;
}

/**
 * collectProblems(dir): every dossier rule the handed-in tree breaks, one
 * line each — game/ shape and size, index.html, and the screenshots' names,
 * sizes and magic bytes. Mirrors what buildDossier checks, minus the text.
 */
function collectProblems(dir: string): string[] {
  const problems: string[] = [];
  const fmt = (n: number) => n.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  // game/: plain files and directories only, within the entry/size caps.
  let entries = 0;
  let totalBytes = 0;
  let indexBytes: number | undefined;
  const walk = (path: string, rel: string) => {
    let listing;
    try {
      listing = readdirSync(path, { withFileTypes: true });
    } catch {
      problems.push(`dossier: game/${rel} cannot be read`);
      return;
    }
    for (const e of listing) {
      const childRel = rel === '' ? e.name : `${rel}/${e.name}`;
      if (Buffer.byteLength(childRel) > caps.game_path_max_bytes) {
        problems.push(`dossier cap: game/${childRel} is a path of ${fmt(Buffer.byteLength(childRel))} bytes (max ${fmt(caps.game_path_max_bytes)})`);
      }
      entries++;
      const childPath = join(path, e.name);
      const st = lstatSync(childPath);
      if (st.isDirectory()) walk(childPath, childRel);
      else if (st.isFile()) {
        totalBytes += st.size;
        if (childRel === 'index.html') indexBytes = st.size;
      } else {
        problems.push(`dossier: game/${childRel} is a symbolic link or special file`);
      }
    }
  };
  if (!existsSync(gameDir)) {
    problems.push('dossier: game/ is missing (it holds the static game, index.html at its root)');
  } else {
    walk(gameDir, '');
    if (entries > caps.game_max_files) problems.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(caps.game_max_files)})`);
    if (totalBytes > caps.game_max_bytes) problems.push(`dossier cap: game/'s files come to ${fmt(totalBytes)} bytes (max ${fmt(caps.game_max_bytes)})`);
    if (indexBytes === undefined) problems.push('dossier: game/index.html is missing');
    else if (indexBytes > INDEX_HTML_MAX_BYTES) problems.push(`dossier cap: game/index.html is ${fmt(indexBytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: 1..4 whole PNG or JPEG files, each at most 256 KiB.
  if (!existsSync(shotsDir)) {
    problems.push('dossier: screenshots/ is missing (it holds your screenshots, the first by name the cover)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image');
    if (shots.length > Math.min(caps.screenshots.max, DOSSIER_MAX_IMAGES)) {
      problems.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${Math.min(caps.screenshots.max, DOSSIER_MAX_IMAGES)})`);
    }
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const path = join(shotsDir, name);
      const bytes = lstatSync(path).size;
      if (bytes > Math.min(caps.screenshots.max_bytes, DOSSIER_MAX_BYTES)) {
        problems.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(Math.min(caps.screenshots.max_bytes, DOSSIER_MAX_BYTES))})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
      if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return problems;
}
