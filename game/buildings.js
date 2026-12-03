// Building catalog, placement rules and production. Every building is a
// rectangle of tiles with a cost, a footprint and one job: houses hold people,
// farms grow food, the workshop turns wood into planks, the market turns
// surplus food into coins. Production chains are the point: a fisher hut
// needs planks, so the workshop must come first.

import { TILE, isLandTile, tileAt, WATER } from './map.js';
import { canAffordCost, spendCost, addResource, storageCap } from './resources.js';

export const BUILDING_DEFS = [
  {
    id: 'house', name: 'Rumah', icon: '🏠', w: 2, h: 2,
    cost: { wood: 6, stone: 4 },
    desc: 'Tempat tinggal 6 warga. Tanpa rumah, tak ada warga baru.',
    color: '#c96f3f', roof: '#8a3d22', capacity: 6,
  },
  {
    id: 'farm', name: 'Ladang', icon: '🌾', w: 2, h: 2,
    cost: { wood: 4 },
    desc: 'Tanaman tumbuh 1½ hari, lalu dipanen petani jadi 8 makanan.',
    color: '#7a9b3f', roof: '#5d7a2e', farm: true,
  },
  {
    id: 'workshop', name: 'Bengkel', icon: '🔨', w: 2, h: 2,
    cost: { wood: 8, stone: 4 },
    desc: 'Olah 2 kayu jadi 1 papan. Papan dibutuhkan Pondok Nelayan & Pasar.',
    color: '#8a6a45', roof: '#5d4226', workshop: true,
  },
  {
    id: 'storage', name: 'Gudang', icon: '📦', w: 1, h: 1,
    cost: { wood: 6, stone: 2 },
    desc: '+120 kapasitas simpan untuk semua barang.',
    color: '#9a7b4f', roof: '#6b4f2a', storageBonus: 120,
  },
  {
    id: 'well', name: 'Sumur', icon: '💧', w: 1, h: 1,
    cost: { stone: 4 },
    desc: 'Air bersih: warga pulih energi 2× lebih cepat saat istirahat.',
    color: '#7d8a99', roof: '#4d5a66', well: true,
  },
  {
    id: 'fisher', name: 'Pondok Nelayan', icon: '🎣', w: 1, h: 2,
    cost: { wood: 6, planks: 2 },
    desc: 'Nelayan memancing di laut. Harus menempel di pantai.',
    color: '#4a7d8a', roof: '#2e5561', fisher: true, needsShore: true,
  },
  {
    id: 'market', name: 'Pasar', icon: '🏪', w: 2, h: 2,
    cost: { wood: 10, planks: 6, stone: 4 },
    desc: 'Tiap hari jual 5 makanan jadi 6 koin, kalau stok cukup.',
    color: '#b05a7a', roof: '#7c3550', market: true,
  },
];

export function buildingDef(id) {
  return BUILDING_DEFS.find((d) => d.id === id);
}

/** buildingFootprint(def): tile rectangle a building covers from its top-left. */
export function buildingFootprint(def, tx, ty) {
  const tiles = [];
  for (let y = 0; y < def.h; y++) {
    for (let x = 0; x < def.w; x++) tiles.push([tx + x, ty + y]);
  }
  return tiles;
}

/**
 * canPlaceBuilding(state, def, tx, ty): { ok, reason }. Checks bounds, land,
 * free tiles, shore adjacency for the fisher hut, and that no tree/rock or
 * other building is in the way.
 */
export function canPlaceBuilding(state, def, tx, ty) {
  const { map } = state;
  for (const [x, y] of buildingFootprint(def, tx, ty)) {
    if (x < 0 || y < 0 || x >= map.w || y >= map.h) return { ok: false, reason: 'Di luar peta' };
    if (!isLandTile(map, x, y)) return { ok: false, reason: 'Harus di darat' };
    if (state.buildings.some((b) => coversTile(b, x, y))) return { ok: false, reason: 'Sudah ada bangunan' };
    if (map.trees.some((t) => t.hp > 0 && t.tx === x && t.ty === y)) return { ok: false, reason: 'Ada pohon — tebang dulu' };
    if (map.rocks.some((r) => r.hp > 0 && r.tx === x && r.ty === y)) return { ok: false, reason: 'Ada batu karang' };
  }
  if (def.needsShore) {
    const touchesWater = buildingFootprint(def, tx, ty).some(([x, y]) =>
      [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => tileAt(map, x + dx, y + dy) === WATER));
    if (!touchesWater) return { ok: false, reason: 'Pondok Nelayan harus di tepi laut' };
  }
  return { ok: true, reason: '' };
}

/** coversTile(building, x, y): true when the tile lies inside the building. */
export function coversTile(b, x, y) {
  return x >= b.tx && x < b.tx + b.def.w && y >= b.ty && y < b.ty + b.def.h;
}

/** buildingAt(state, tx, ty): the building covering a tile, or null. */
export function buildingAt(state, tx, ty) {
  return state.buildings.find((b) => coversTile(b, tx, ty)) ?? null;
}

/** housingCapacity(state): total beds from finished houses. */
export function housingCapacity(state) {
  return state.buildings
    .filter((b) => b.def.id === 'house' && b.progress >= 100)
    .reduce((sum, b) => sum + (b.def.capacity ?? 0), 0);
}

/** storageBonusTotal(state): extra cap from finished storages. */
export function storageBonusTotal(state) {
  return state.buildings
    .filter((b) => b.def.id === 'storage' && b.progress >= 100)
    .reduce((sum, b) => sum + (b.def.storageBonus ?? 0), 0);
}

/** hasWell(state): true when a finished well stands (faster rest). */
export function hasWell(state) {
  return state.buildings.some((b) => b.def.id === 'well' && b.progress >= 100);
}

/**
 * placeBuilding(state, def, tx, ty): spend the cost and raise a construction
 * site (progress 0). Returns { ok, reason } — the caller checks the cost
 * first with canAffordCost and the ground with canPlaceBuilding.
 */
export function placeBuilding(state, def, tx, ty) {
  if (!canAffordCost(state.resources, def.cost)) return { ok: false, reason: 'Barang tidak cukup' };
  const ground = canPlaceBuilding(state, def, tx, ty);
  if (!ground.ok) return ground;
  spendCost(state.resources, def.cost);
  const building = {
    id: state.nextBuildingId++,
    def, tx, ty,
    progress: 0,          // 0..100, construction
    growth: 0,            // farm crop 0..100
    timer: 0,             // production clock
    flash: 0,             // completion sparkle timer
  };
  state.buildings.push(building);
  return { ok: true, building };
}

/** removeBuilding(state, building): demolish (used by the storm event). */
export function removeBuilding(state, building) {
  const i = state.buildings.indexOf(building);
  if (i >= 0) state.buildings.splice(i, 1);
}

/**
 * updateBuildings(state, dt): farm growth, workshop conversion, market sales.
 * dt is scaled game-seconds (already multiplied by speed).
 */
export function updateBuildings(state, dt) {
  const res = state.resources;
  for (const b of state.buildings) {
    if (b.progress < 100) continue; // sites under construction do nothing
    if (b.flash > 0) b.flash -= dt;
    if (b.def.farm) {
      // Crops grow over ~1.5 game-days; a farmer tending doubles the pace.
      const tended = state.colonists.some((c) => c.job === 'farmer' && c.target === b && c.state === 'working');
      b.growth = Math.min(100, b.growth + dt * (tended ? 2.2 : 1.1));
    }
    if (b.def.workshop) {
      b.timer += dt;
      if (b.timer >= 6 && res.amounts.wood >= 2 && res.amounts.planks < storageCap(res)) {
        b.timer = 0;
        addResource(res, 'wood', -2);
        addResource(res, 'planks', 1);
        state.events.push({ type: 'planks', text: 'Bengkel mengolah papan' });
      }
    }
  }
}

/** updateMarketSales(state): once a day, a finished market sells surplus food. */
export function updateMarketSales(state) {
  const markets = state.buildings.filter((b) => b.def.id === 'market' && b.progress >= 100);
  for (const m of markets) {
    if (state.resources.amounts.food >= 25) {
      addResource(state.resources, 'food', -5);
      addResource(state.resources, 'coins', 6);
      state.events.push({ type: 'coins', text: 'Pasar menjual 5 makanan → +6 koin' });
    }
  }
}

/** clearNatureUnderBuildings(state): remove trees/rocks under placed buildings. */
export function clearNatureUnderBuildings(state) {
  const occupied = (x, y) => state.buildings.some((b) => coversTile(b, x, y));
  state.map.trees = state.map.trees.filter((t) => !occupied(t.tx, t.ty));
  state.map.rocks = state.map.rocks.filter((r) => !occupied(r.tx, r.ty));
}

/** buildingCenterPx(building): pixel centre of a building for walk targets. */
export function buildingCenterPx(b) {
  return {
    x: (b.tx + b.def.w / 2) * TILE,
    y: (b.ty + b.def.h / 2) * TILE,
  };
}

/** nearestConstructionSite(state, x, y): closest unfinished building. */
export function nearestConstructionSite(state, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of state.buildings) {
    if (b.progress >= 100) continue;
    const c = buildingCenterPx(b);
    const d = (c.x - x) ** 2 + (c.y - y) ** 2;
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

/** nearestRipeFarm(state, x, y): closest farm whose crop is ready to harvest. */
export function nearestRipeFarm(state, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of state.buildings) {
    if (b.def.id !== 'farm' || b.progress < 100 || b.growth < 100) continue;
    const c = buildingCenterPx(b);
    const d = (c.x - x) ** 2 + (c.y - y) ** 2;
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

/** nearestGrowingFarm(state, x, y): closest farm still growing, for tending. */
export function nearestGrowingFarm(state, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of state.buildings) {
    if (b.def.id !== 'farm' || b.progress < 100 || b.growth >= 100) continue;
    const c = buildingCenterPx(b);
    const d = (c.x - x) ** 2 + (c.y - y) ** 2;
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}
