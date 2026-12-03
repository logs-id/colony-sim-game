// generateCoastalMap: builds the tile map for Teluk Senja — a grassy headland
// sloping down to a sandy beach and the sea along the bottom edge, with
// scattered trees, rocks and fishing spots. Tiles are plain data; render.js
// paints them, colonists.js walks on them, buildings.js checks them.

export const TILE = 40;
export const MAP_W = 26;
export const MAP_H = 16;

// Tile kinds
export const GRASS = 'grass';
export const SAND = 'sand';
export const WATER = 'water';
export const FOREST_FLOOR = 'forest';

/** Tiny deterministic PRNG (mulberry32) so a seed always grows the same coast. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * generateCoastalMap(seed): returns { w, h, tiles, trees, rocks, fishSpots }.
 * tiles is a flat w*h array of GRASS/SAND/WATER. trees/rocks are {tx, ty, hp}.
 * fishSpots are water tiles where the fisher hut's crew can cast a line.
 */
export function generateCoastalMap(seed) {
  const rand = mulberry32(seed);
  const w = MAP_W;
  const h = MAP_H;
  const tiles = new Array(w * h).fill(GRASS);
  const at = (x, y) => tiles[y * w + x];

  // Wavy shoreline: the sea occupies the bottom rows, deeper at the edges.
  for (let x = 0; x < w; x++) {
    const wave = Math.round(2.2 * Math.sin(x * 0.55 + seed % 7) + 1.5 * Math.sin(x * 0.21));
    const shore = h - 4 + wave; // first water row
    for (let y = shore; y < h; y++) tiles[y * w + x] = WATER;
    for (let y = Math.max(0, shore - 1); y < shore; y++) tiles[y * w + x] = SAND;
    // A couple of sand bars poking into the shallows.
    if (rand() < 0.16 && shore + 1 < h) tiles[(shore + 1) * w + x] = SAND;
  }
  // A small pond inland, north-west.
  const px = 3 + Math.floor(rand() * 3);
  const py = 2 + Math.floor(rand() * 2);
  tiles[py * w + px] = WATER;
  tiles[py * w + px + 1] = WATER;
  tiles[(py + 1) * w + px] = WATER;

  // Forest floor patches under the densest tree clusters.
  const trees = [];
  const rocks = [];
  const treeSpots = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (at(x, y) !== GRASS) continue;
      const r = rand();
      if (r < 0.13) treeSpots.push([x, y]);
      else if (r < 0.16) rocks.push({ tx: x, ty: y, hp: 4, kind: 'rock' });
    }
  }
  // Trees grow in clumps: pick cluster centres, then fill around them.
  const centres = [];
  for (let i = 0; i < 7; i++) {
    centres.push([2 + Math.floor(rand() * (w - 5)), 1 + Math.floor(rand() * (h - 7))]);
  }
  for (const [cx, cy] of centres) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 1 || y < 1 || x >= w - 1 || y >= h - 5) continue;
        if (at(x, y) === GRASS && rand() < 0.75) treeSpots.push([x, y]);
      }
    }
  }
  const seen = new Set();
  for (const [x, y] of treeSpots) {
    const key = x + ',' + y;
    if (seen.has(key)) continue;
    seen.add(key);
    if (rocks.some((r) => r.tx === x && r.ty === y)) continue;
    trees.push({ tx: x, ty: y, hp: 3, kind: 'tree' });
    if (rand() < 0.3) tiles[y * w + x] = FOREST_FLOOR;
  }

  // Fishing spots: water tiles one row off the sand, spread along the shore.
  const fishSpots = [];
  for (let x = 1; x < w - 1; x++) {
    for (let y = 0; y < h; y++) {
      if (at(x, y) === WATER && y > 0 && at(x, y - 1) !== WATER && rand() < 0.5) {
        fishSpots.push({ tx: x, ty: y });
      }
    }
  }
  return { w, h, tiles, trees, rocks, fishSpots };
}

/** tileAt(map, x, y): kind string, or null outside the map. */
export function tileAt(map, x, y) {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return null;
  return map.tiles[y * map.w + x];
}

/** isLandTile(map, x, y): true for grass/sand/forest — walkable, buildable ground. */
export function isLandTile(map, x, y) {
  const t = tileAt(map, x, y);
  return t === GRASS || t === SAND || t === FOREST_FLOOR;
}

/** tileCenter(map, x, y): pixel centre of a tile in map space. */
export function tileCenter(x, y) {
  return { x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 };
}

/** findNearestTree(map, trees, x, y): closest standing tree to a pixel point. */
export function findNearestTree(trees, px, py) {
  let best = null;
  let bestD = Infinity;
  for (const t of trees) {
    if (t.hp <= 0) continue;
    const c = tileCenter(t.tx, t.ty);
    const d = (c.x - px) ** 2 + (c.y - py) ** 2;
    if (d < bestD) { bestD = d; best = t; }
  }
  return best;
}

/** findNearestRock(map, rocks, x, y): closest standing rock to a pixel point. */
export function findNearestRock(rocks, px, py) {
  let best = null;
  let bestD = Infinity;
  for (const r of rocks) {
    if (r.hp <= 0) continue;
    const c = tileCenter(r.tx, r.ty);
    const d = (c.x - px) ** 2 + (c.y - py) ** 2;
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}
