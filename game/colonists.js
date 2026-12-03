// Named colonists: they walk to their job, work visibly, carry goods home
// and get hungry and tired. Each colonist is a small state machine — idle,
// walking, working, carrying, resting — and the side panel shows the current
// task of whoever is selected.

import { TILE, tileCenter, findNearestTree, findNearestRock } from './map.js';
import { addResource, storageCap } from './resources.js';
import {
  buildingCenterPx, nearestConstructionSite, nearestRipeFarm, nearestGrowingFarm,
} from './buildings.js';

export const COLONIST_NAMES = [
  'Sari', 'Budi', 'Dewi', 'Agus', 'Rani', 'Joko', 'Maya', 'Putri',
  'Andi', 'Lestari', 'Bayu', 'Intan', 'Rizky', 'Ayu', 'Dedi', 'Nina',
  'Fajar', 'Wulan', 'Eko', 'Tari', 'Yoga', 'Ratna', 'Hendra', 'Sinta',
];

export const JOB_DEFS = [
  { id: 'lumberjack', name: 'Penebang', icon: '🪓', desc: 'Menebang pohon jadi kayu' },
  { id: 'miner', name: 'Penambang', icon: '⛏️', desc: 'Menambang batu karang' },
  { id: 'farmer', name: 'Petani', icon: '🌾', desc: 'Menanam & memanen ladang' },
  { id: 'fisher', name: 'Nelayan', icon: '🎣', desc: 'Memancing dari Pondok Nelayan' },
  { id: 'builder', name: 'Tukang', icon: '🔨', desc: 'Membangun bangunan baru' },
  { id: 'idle', name: 'Menganggur', icon: '💤', desc: 'Mencari pekerjaan sendiri' },
];

export function jobDef(id) {
  return JOB_DEFS.find((j) => j.id === id) ?? JOB_DEFS[JOB_DEFS.length - 1];
}

const SHIRT_COLORS = ['#d94f3d', '#3d7dd9', '#e8a13d', '#4fae5f', '#9b5fd9', '#d95f9b', '#3da8a0', '#c97b2e'];

let nextColor = 0;

/** createColonist(state, name, x, y, job): a new villager at pixel x,y. */
export function createColonist(state, name, x, y, job = 'idle') {
  const c = {
    id: state.nextColonistId++,
    name,
    x, y,
    destX: x, destY: y,
    job,
    manual: false,          // player set the job by hand
    state: 'idle',          // idle | walking | working | carrying | resting
    task: 'Menikmati senja',
    workTimer: 0,
    carry: null,            // { type, amt } while hauling to storage
    hunger: 20 + Math.random() * 20,
    energy: 70 + Math.random() * 30,
    speed: 62 + Math.random() * 14,
    color: SHIRT_COLORS[nextColor++ % SHIRT_COLORS.length],
    target: null,           // tree / rock / building being worked on
    wanderTimer: 0,
    bob: Math.random() * Math.PI * 2, // walk-bob phase for the renderer
  };
  state.colonists.push(c);
  return c;
}

/** spawnColonistAtShore(state, job): a newcomer arrives from the beach. */
export function spawnColonistAtShore(state, job = 'idle') {
  const used = new Set(state.colonists.map((c) => c.name));
  const name = COLONIST_NAMES.find((n) => !used.has(n)) ?? ('Warga ' + state.nextColonistId);
  // Find a beach tile: a random column, the lowest land tile in it.
  let sx = 12;
  let sy = state.map.h - 5;
  for (let tries = 0; tries < 20; tries++) {
    const x = 2 + Math.floor(Math.random() * (state.map.w - 4));
    for (let y = state.map.h - 1; y >= 0; y--) {
      const t = state.map.tiles[y * state.map.w + x];
      if (t === 'grass' || t === 'sand' || t === 'forest') { sx = x; sy = y; break; }
    }
    if (state.map.tiles[sy * state.map.w + sx] !== 'water') break;
  }
  return createColonist(state, name, sx * TILE + 20, sy * TILE + 20, job);
}

/** nearestStorage(state, x, y): closest finished storage, or the village centre. */
export function nearestStorage(state, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of state.buildings) {
    if (b.def.id !== 'storage' || b.progress < 100) continue;
    const c = buildingCenterPx(b);
    const d = (c.x - x) ** 2 + (c.y - y) ** 2;
    if (d < bestD) { bestD = d; best = b; }
  }
  if (best) return buildingCenterPx(best);
  return { x: (state.map.w / 2) * TILE, y: (state.map.h / 2 - 2) * TILE };
}

/** nearestHouse(state, x, y): closest finished house, for resting. */
export function nearestHouse(state, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of state.buildings) {
    if (b.def.id !== 'house' || b.progress < 100) continue;
    const c = buildingCenterPx(b);
    const d = (c.x - x) ** 2 + (c.y - y) ** 2;
    if (d < bestD) { bestD = d; best = b; }
  }
  return best ? buildingCenterPx(best) : { x: (state.map.w / 2) * TILE, y: (state.map.h / 2 - 2) * TILE };
}

/** walkColonistTowards(c, dt): step toward dest; returns true on arrival. */
export function walkColonistTowards(c, dt) {
  const dx = c.destX - c.x;
  const dy = c.destY - c.y;
  const dist = Math.hypot(dx, dy);
  const step = c.speed * dt;
  if (dist <= Math.max(step, 3)) {
    c.x = c.destX;
    c.y = c.destY;
    return true;
  }
  c.x += (dx / dist) * step;
  c.y += (dy / dist) * step;
  c.bob += dt * 10;
  return false;
}

/** setColonistDestination(c, x, y, task): send a colonist walking somewhere. */
export function setColonistDestination(c, x, y, task) {
  c.destX = x;
  c.destY = y;
  c.state = 'walking';
  c.task = task;
}

/** startCarryingToStorage(c, state, type, amt): haul goods home. */
export function startCarryingToStorage(c, state, type, amt) {
  c.carry = { type, amt };
  const s = nearestStorage(state, c.x, c.y);
  setColonistDestination(c, s.x, s.y, `Mengangkut ${amt} ${type === 'wood' ? 'kayu' : type === 'stone' ? 'batu' : 'makanan'} ke gudang`);
  c.state = 'carrying';
}

/**
 * updateColonists(state, dt): one tick for every villager — hunger, tiredness,
 * then the job state machine. dt is scaled game-seconds.
 */
export function updateColonists(state, dt) {
  const res = state.resources;
  for (const c of [...state.colonists]) {
    // --- needs: hunger grows, energy drains while active ---
    c.hunger = Math.min(100, c.hunger + dt * 0.55);
    if (c.state === 'working' || c.state === 'walking' || c.state === 'carrying') {
      c.energy = Math.max(0, c.energy - dt * 1.1);
    }
    // Starving villager leaves the village when there is truly no food.
    if (c.hunger >= 100) {
      if (res.amounts.food > 0) {
        addResource(res, 'food', -1);
        c.hunger = 0;
        c.task = 'Makan ikan bakar';
      } else {
        state.colonists.splice(state.colonists.indexOf(c), 1);
        state.log.push({ day: state.day, text: `${c.name} pergi dari desa karena kelaparan!`, kind: 'warn' });
        state.events.push({ type: 'leave', text: `${c.name} pergi karena kelaparan` });
        continue;
      }
    }
    // Exhausted villager goes home to rest (dropping any haul at the store first).
    if (c.energy <= 15 && c.state !== 'resting') {
      if (c.carry) {
        addResource(res, c.carry.type, c.carry.amt);
        c.carry = null;
      }
      const home = nearestHouse(state, c.x, c.y);
      setColonistDestination(c, home.x, home.y, 'Pulang istirahat');
      c.state = 'walking';
      c.resting = true;
      c.target = null;
      continue;
    }
    if (c.resting && c.state === 'walking') {
      if (walkColonistTowards(c, dt)) {
        c.state = 'resting';
        c.task = 'Istirahat di rumah';
      }
      continue;
    }
    if (c.state === 'resting') {
      const rate = 14 * dt * (state.wellBuilt ? 2 : 1);
      c.energy = Math.min(100, c.energy + rate);
      c.hunger = Math.min(100, c.hunger + dt * 0.2);
      if (c.energy >= 95) {
        c.resting = false;
        c.state = 'idle';
        c.task = 'Siap bekerja lagi';
      }
      continue;
    }

    // --- carrying: walk to storage, drop the goods off ---
    if (c.state === 'carrying') {
      if (walkColonistTowards(c, dt)) {
        const got = addResource(res, c.carry.type, c.carry.amt);
        if (got < c.carry.amt) {
          state.log.push({ day: state.day, text: `Gudang penuh! ${c.name} tak bisa menyimpan ${c.carry.type}.`, kind: 'warn' });
        }
        c.carry = null;
        c.state = 'idle';
        c.task = 'Selesai mengangkut';
      }
      continue;
    }

    // --- walking to a work target ---
    if (c.state === 'walking') {
      if (walkColonistTowards(c, dt)) {
        c.state = 'working';
        c.workTimer = workDuration(c);
      }
      continue;
    }

    // --- working on the target ---
    if (c.state === 'working') {
      c.workTimer -= dt;
      c.bob += dt * 12;
      if (c.workTimer <= 0) finishWork(state, c);
      continue;
    }

    // --- idle: pick the next job ---
    if (c.state === 'idle') {
      c.wanderTimer -= dt;
      pickNextTask(state, c);
      if (c.state === 'idle' && c.wanderTimer <= 0) {
        // A slow stroll around the village square so nobody stands frozen.
        const cx = (state.map.w / 2) * TILE + (Math.random() - 0.5) * 160;
        const cy = (state.map.h / 2 - 2) * TILE + (Math.random() - 0.5) * 120;
        setColonistDestination(c, cx, cy, 'Berjalan-jalan di desa');
        c.wanderTimer = 6 + Math.random() * 6;
      }
    }
  }
}

/** workDuration(c): seconds a work beat takes, by job. */
function workDuration(c) {
  if (c.job === 'lumberjack' || c.job === 'miner') return 3;
  if (c.job === 'fisher') return 4;
  if (c.job === 'farmer') return 2;
  if (c.job === 'builder') return 1;
  return 2;
}

/** finishWork(state, c): one work beat completes — chop, mine, fish, harvest, hammer. */
function finishWork(state, c) {
  const t = c.target;
  if (c.job === 'lumberjack' && t && t.hp > 0) {
    t.hp -= 1;
    state.events.push({ type: 'chop', text: `${c.name} menebang pohon` });
    if (t.hp <= 0) {
      state.map.trees = state.map.trees.filter((x) => x !== t);
      startCarryingToStorage(c, state, 'wood', 3);
    } else {
      c.workTimer = workDuration(c);
    }
    return;
  }
  if (c.job === 'miner' && t && t.hp > 0) {
    t.hp -= 1;
    if (t.hp <= 0) {
      state.map.rocks = state.map.rocks.filter((x) => x !== t);
      startCarryingToStorage(c, state, 'stone', 3);
    } else {
      c.workTimer = workDuration(c);
    }
    return;
  }
  if (c.job === 'fisher') {
    state.events.push({ type: 'fish', text: `${c.name} mendapat ikan` });
    startCarryingToStorage(c, state, 'food', 2);
    return;
  }
  if (c.job === 'farmer' && t && t.def?.id === 'farm') {
    if (t.growth >= 100) {
      t.growth = 0;
      state.stats.harvests++;
      state.events.push({ type: 'harvest', text: `${c.name} memanen ladang` });
      startCarryingToStorage(c, state, 'food', 8);
    } else {
      // Tending: a beat of care speeds the crop.
      t.growth = Math.min(100, t.growth + 8);
      c.workTimer = workDuration(c);
    }
    return;
  }
  if (c.job === 'builder' && t && t.progress < 100) {
    t.progress = Math.min(100, t.progress + 22);
    state.events.push({ type: 'build', text: `${c.name} membangun ${t.def.name}` });
    if (t.progress >= 100) {
      t.flash = 1.2;
      state.stats.built++;
      state.log.push({ day: state.day, text: `${t.def.name} selesai dibangun!`, kind: 'good' });
      state.events.push({ type: 'complete', text: `${t.def.name} selesai!` });
      c.state = 'idle';
      c.task = 'Bangunan selesai!';
      c.target = null;
    } else {
      c.workTimer = workDuration(c);
    }
    return;
  }
  c.state = 'idle';
  c.task = 'Mencari pekerjaan';
  c.target = null;
}

/**
 * pickNextTask(state, c): choose what an idle villager does next, by job.
 * Idle villagers auto-fill the most urgent gap (a site to build, a ripe
 * farm, a tree to fell) so the village never stalls.
 */
function pickNextTask(state, c) {
  const job = c.manual ? c.job : autoJob(state, c);
  c.job = job;
  if (job === 'builder' || (!c.manual && nearestConstructionSite(state, c.x, c.y))) {
    const site = nearestConstructionSite(state, c.x, c.y);
    if (site) {
      const p = buildingCenterPx(site);
      c.target = site;
      setColonistDestination(c, p.x, p.y, `Membangun ${site.def.name}`);
      return;
    }
  }
  if (job === 'lumberjack') {
    const tree = findNearestTree(state.map.trees, c.x, c.y);
    if (tree) {
      const p = tileCenter(tree.tx, tree.ty);
      c.target = tree;
      setColonistDestination(c, p.x, p.y, 'Menuju pohon');
      return;
    }
  }
  if (job === 'miner') {
    const rock = findNearestRock(state.map.rocks, c.x, c.y);
    if (rock) {
      const p = tileCenter(rock.tx, rock.ty);
      c.target = rock;
      setColonistDestination(c, p.x, p.y, 'Menuju batu karang');
      return;
    }
  }
  if (job === 'farmer') {
    const ripe = nearestRipeFarm(state, c.x, c.y);
    if (ripe) {
      const p = buildingCenterPx(ripe);
      c.target = ripe;
      setColonistDestination(c, p.x, p.y, 'Menuju ladang (panen)');
      return;
    }
    const growing = nearestGrowingFarm(state, c.x, c.y);
    if (growing) {
      const p = buildingCenterPx(growing);
      c.target = growing;
      setColonistDestination(c, p.x, p.y, 'Merawat tanaman');
      return;
    }
  }
  if (job === 'fisher') {
    const hut = state.buildings.find((b) => b.def.id === 'fisher' && b.progress >= 100);
    if (hut) {
      const p = buildingCenterPx(hut);
      c.target = hut;
      setColonistDestination(c, p.x, p.y, 'Pergi memancing');
      return;
    }
    // No fisher hut yet: fall back to chopping wood.
    const tree = findNearestTree(state.map.trees, c.x, c.y);
    if (tree) {
      const p = tileCenter(tree.tx, tree.ty);
      c.target = tree;
      c.job = 'lumberjack';
      setColonistDestination(c, p.x, p.y, 'Menebang (belum ada pondok)');
      return;
    }
  }
  // Nothing to do: stay idle and stroll.
  c.state = 'idle';
  c.task = job === 'idle' ? 'Menunggu pekerjaan' : 'Tidak ada ' + jobDef(job).name.toLowerCase() + ' yang bisa dikerjakan';
}

/** autoJob(state, c): the gap an unassigned villager fills on their own. */
function autoJob(state, c) {
  if (nearestConstructionSite(state, c.x, c.y)) return 'builder';
  if (nearestRipeFarm(state, c.x, c.y)) return 'farmer';
  const workers = {};
  for (const o of state.colonists) workers[o.job] = (workers[o.job] ?? 0) + 1;
  const hasHut = state.buildings.some((b) => b.def.id === 'fisher' && b.progress >= 100);
  const hasFarm = state.buildings.some((b) => b.def.id === 'farm' && b.progress >= 100);
  const order = ['lumberjack', 'miner', 'farmer', 'fisher'];
  const want = {
    lumberjack: 2, miner: 1,
    farmer: hasFarm ? 2 : 0,
    fisher: hasHut ? 1 : 0,
  };
  for (const j of order) {
    if ((workers[j] ?? 0) < want[j]) return j;
  }
  return 'lumberjack';
}

/** assignColonistJob(c, job): player override from the side panel. */
export function assignColonistJob(c, job) {
  c.job = job;
  c.manual = true;
  c.state = 'idle';
  c.target = null;
  c.task = 'Ditugaskan: ' + jobDef(job).name;
}

/** colonistAt(state, px, py): the villager within 16px of a click, or null. */
export function colonistAt(state, px, py) {
  let best = null;
  let bestD = Infinity;
  for (const c of state.colonists) {
    const d = (c.x - px) ** 2 + (c.y - py) ** 2;
    if (d < bestD) { bestD = d; best = c; }
  }
  return bestD < 18 * 18 ? best : null;
}

/** storageCapReached(store): true when any good is at the cap. */
export function isStorageFull(store) {
  return Object.values(store.amounts).some((v) => v >= storageCap(store));
}
