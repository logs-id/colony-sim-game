// stageShot: set up one of the four screenshot scenes — a fixed, lively
// moment of the village, built by placing finished buildings and villagers
// mid-task, then fast-forwarding the sim a few seconds so nobody stands
// frozen at a spawn point. The game itself is never edited for a shot.

import { TILE } from './map.js';
import { buildingDef, clearNatureUnderBuildings } from './buildings.js';
import { createColonist, setColonistDestination } from './colonists.js';
import { updateColonists } from './colonists.js';
import { updateBuildings } from './buildings.js';
import { openBuildMenu, showToast } from './ui.js';

/** placeFinishedBuilding(state, id, tx, ty, opts): a completed building. */
export function placeFinishedBuilding(state, id, tx, ty, opts = {}) {
  const def = buildingDef(id);
  const b = {
    id: state.nextBuildingId++,
    def, tx, ty,
    progress: 100,
    growth: opts.growth ?? 0,
    timer: 0,
    flash: opts.flash ?? 0,
  };
  state.buildings.push(b);
  return b;
}

/** placeWorkingColonist(state, name, job, tx, ty, destTx, destTy, task): a villager mid-stride. */
export function placeWorkingColonist(state, name, job, tx, ty, destTx, destTy, task) {
  const c = createColonist(state, name, tx * TILE + 20, ty * TILE + 20, job);
  c.manual = true;
  setColonistDestination(c, destTx * TILE + 20, destTy * TILE + 20, task);
  return c;
}

/** fastForward(state, seconds): run the sim in small steps so poses settle. */
export function fastForward(state, seconds) {
  const step = 0.05;
  for (let t = 0; t < seconds; t += step) {
    updateColonists(state, step);
    updateBuildings(state, step);
  }
}

/**
 * stageShot(state, name): arrange scene 1–4 and return a note for the log.
 * Scenes:
 *  1 — day 3, a young settlement: house, farm, workshop, storage, five
 *      villagers chopping, tending and hauling.
 *  2 — same village with the build menu open over the map.
 *  3 — day 14, a busy town: three houses, two farms, market, fisher hut,
 *      well and ten villagers, several hauling goods.
 *  4 — day 8, low food: the pantry nearly empty, a warning toast, a farmer
 *      bringing in the last harvest.
 */
export function stageShot(state, name) {
  state.buildings = [];
  state.colonists = [];
  state.particles = [];
  state.log = [];
  let note;
  if (name === '1' || name === '2') note = stageEarlyVillage(state, name === '2');
  else if (name === '3') note = stageBusyTown(state);
  else if (name === '4') note = stageLowFood(state);
  else note = stageEarlyVillage(state, false);
  clearNatureUnderBuildings(state);
  return note;
}

function stageEarlyVillage(state, withMenu) {
  state.day = 3;
  state.seasonIdx = 0;
  state.dayTime = 0.3;
  state.resources.amounts = { wood: 14, food: 22, stone: 8, planks: 3, coins: 12 };
  placeFinishedBuilding(state, 'house', 10, 4);
  placeFinishedBuilding(state, 'farm', 13, 4, { growth: 62 });
  placeFinishedBuilding(state, 'storage', 12, 7);
  placeFinishedBuilding(state, 'workshop', 10, 7);
  // A construction site so the build chain reads at a glance.
  const site = placeFinishedBuilding(state, 'well', 15, 7);
  site.progress = 45;

  // Villagers mid-task: a lumberjack at the trees, a farmer tending, a
  // builder at the well site, a miner at the rocks, one hauling wood.
  placeWorkingColonist(state, 'Sari', 'lumberjack', 6, 3, 5, 2, 'Menebang pohon');
  placeWorkingColonist(state, 'Budi', 'farmer', 13, 6, 14, 5, 'Merawat tanaman');
  placeWorkingColonist(state, 'Dewi', 'builder', 14, 8, 15, 7, 'Membangun Sumur');
  placeWorkingColonist(state, 'Agus', 'miner', 18, 3, 19, 2, 'Menambang batu');
  const hauler = placeWorkingColonist(state, 'Rani', 'lumberjack', 7, 5, 12, 7, 'Mengangkut kayu ke gudang');
  hauler.carry = { type: 'wood', amt: 3 };
  hauler.state = 'carrying';

  state.log.push(
    { day: 3, text: 'Sari menebang pohon pertama di desa.', kind: '' },
    { day: 3, text: 'Bengkel selesai — sekarang bisa mengolah papan.', kind: 'good' },
    { day: 2, text: 'Kapal dagang lewat dan membeli 5 ikan.', kind: '' },
  );
  fastForward(state, 2.5);
  if (withMenu) openBuildMenu(state);
  return 'Desa muda hari ke-3' + (withMenu ? ' — menu bangun terbuka' : '');
}

function stageBusyTown(state) {
  state.day = 14;
  state.seasonIdx = 1;
  state.dayTime = 0.35;
  state.resources.amounts = { wood: 42, food: 48, stone: 26, planks: 12, coins: 34 };
  placeFinishedBuilding(state, 'house', 9, 3);
  placeFinishedBuilding(state, 'house', 12, 3);
  placeFinishedBuilding(state, 'house', 15, 3);
  placeFinishedBuilding(state, 'farm', 9, 6, { growth: 100 });
  placeFinishedBuilding(state, 'farm', 12, 6, { growth: 45 });
  placeFinishedBuilding(state, 'workshop', 15, 6);
  placeFinishedBuilding(state, 'storage', 11, 9);
  placeFinishedBuilding(state, 'storage', 14, 9);
  placeFinishedBuilding(state, 'market', 17, 5);
  placeFinishedBuilding(state, 'fisher', 16, 10);
  placeFinishedBuilding(state, 'well', 10, 10);

  placeWorkingColonist(state, 'Sari', 'lumberjack', 6, 3, 5, 2, 'Menebang pohon');
  placeWorkingColonist(state, 'Budi', 'farmer', 10, 8, 10, 7, 'Memanen ladang');
  placeWorkingColonist(state, 'Dewi', 'fisher', 15, 9, 16, 10, 'Pergi memancing');
  placeWorkingColonist(state, 'Agus', 'miner', 21, 4, 22, 3, 'Menambang batu');
  placeWorkingColonist(state, 'Rani', 'farmer', 13, 8, 13, 7, 'Merawat tanaman');
  placeWorkingColonist(state, 'Joko', 'builder', 16, 8, 15, 7, 'Memeriksa bengkel');
  placeWorkingColonist(state, 'Maya', 'lumberjack', 4, 6, 5, 5, 'Menebang pohon');
  const h1 = placeWorkingColonist(state, 'Putri', 'farmer', 11, 8, 11, 9, 'Mengangkut makanan ke gudang');
  h1.carry = { type: 'food', amt: 8 };
  h1.state = 'carrying';
  const h2 = placeWorkingColonist(state, 'Andi', 'fisher', 17, 11, 14, 9, 'Mengangkut ikan ke gudang');
  h2.carry = { type: 'food', amt: 2 };
  h2.state = 'carrying';
  const h3 = placeWorkingColonist(state, 'Lestari', 'lumberjack', 8, 5, 11, 9, 'Mengangkut kayu ke gudang');
  h3.carry = { type: 'wood', amt: 3 };
  h3.state = 'carrying';

  state.log.push(
    { day: 14, text: 'Pasar menjual 5 makanan → +6 koin.', kind: 'good' },
    { day: 14, text: 'Putri memanen ladang: +8 makanan.', kind: '' },
    { day: 13, text: 'Warga baru, Lestari, bergabung dari kapal dagang.', kind: 'good' },
    { day: 13, text: 'Badai kecil merusak pagar — tidak ada korban.', kind: 'warn' },
  );
  fastForward(state, 2.5);
  return 'Kota sibuk hari ke-14';
}

function stageLowFood(state) {
  state.day = 8;
  state.seasonIdx = 0;
  state.dayTime = 0.78; // late afternoon, dusk tint on
  state.resources.amounts = { wood: 18, food: 2, stone: 10, planks: 4, coins: 8 };
  placeFinishedBuilding(state, 'house', 10, 4);
  placeFinishedBuilding(state, 'farm', 13, 4, { growth: 100 });
  placeFinishedBuilding(state, 'farm', 10, 7, { growth: 30 });
  placeFinishedBuilding(state, 'storage', 12, 7);
  placeFinishedBuilding(state, 'workshop', 15, 6);
  placeFinishedBuilding(state, 'fisher', 16, 10);

  placeWorkingColonist(state, 'Sari', 'farmer', 13, 6, 14, 5, 'Memanen ladang');
  placeWorkingColonist(state, 'Budi', 'fisher', 15, 9, 16, 10, 'Pergi memancing');
  placeWorkingColonist(state, 'Dewi', 'lumberjack', 6, 3, 5, 2, 'Menebang pohon');
  const h = placeWorkingColonist(state, 'Agus', 'fisher', 17, 11, 12, 7, 'Mengangkut ikan ke gudang');
  h.carry = { type: 'food', amt: 2 };
  h.state = 'carrying';
  const hungry = state.colonists[0];
  if (hungry) hungry.hunger = 82;

  state.log.push(
    { day: 8, text: '⚠️ Makanan hampir habis! Panen ladang segera.', kind: 'warn' },
    { day: 8, text: 'Musim hujan mendekat — ladang tumbuh lebih lambat.', kind: 'warn' },
    { day: 7, text: 'Nelayan membawa 2 ikan, tapi belum cukup.', kind: '' },
  );
  fastForward(state, 2.5);
  showToast(state, '⚠️ Makanan menipis! Panen ladang & memancing segera.', 'warn');
  return 'Peringatan makanan menipis, hari ke-8';
}
