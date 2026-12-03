// Teluk Senja — boot and the one loop. A coastal fishing-village colony
// sim: named villagers chop, mine, farm, fish and build; food, wood, stone,
// planks and coins pull against each other; days pass, seasons turn, and
// the village wins when it reaches 12 people — or empties when it starves.
//
// ?seed=N fixes the coast. ?shot=1|2|3|4 stages that screenshot scene
// instead of the start card, paints it and sets window.__shotReady.

import { TILE, generateCoastalMap, tileAt } from './map.js';
import { createResourceStore, addResource, dailyUpkeep, storageCap } from './resources.js';
import {
  BUILDING_DEFS, buildingDef, placeBuilding, canPlaceBuilding, buildingAt,
  housingCapacity, storageBonusTotal, hasWell, updateBuildings, updateMarketSales,
  removeBuilding, clearNatureUnderBuildings,
} from './buildings.js';
import {
  createColonist, spawnColonistAtShore, updateColonists, colonistAt,
  assignColonistJob,
} from './colonists.js';
import { computeView, drawGame } from './render.js';
import {
  updateTopBar, updateGoalBox, updateSelectionPanel, appendLog,
  buildBuildMenu, openBuildMenu, closeBuildMenu, toggleBuildMenu,
  showToast, showBanner, hideBanner, setStatus,
} from './ui.js';
import { ensureAudioContext, playSound, playEventSound, setMuted, isMuted } from './audio.js';
import { stageShot } from './shots.js';
import {
  SEASONS, DAYS_PER_SEASON, GOAL_POPULATION, RECRUIT_COST,
  DAY_LENGTH_SECONDS, EVENT_EVERY_DAYS,
} from './config.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

/** createInitialState(seed): a fresh village — one house, farm, storage. */
export function createInitialState(seedValue) {
  const map = generateCoastalMap(seedValue);
  const state = {
    seed: seedValue,
    map,
    resources: createResourceStore({ wood: 14, food: 24, stone: 8, planks: 0, coins: 10 }),
    buildings: [],
    colonists: [],
    particles: [],
    log: [],
    events: [],
    toasts: [],
    day: 1,
    seasonIdx: 0,
    dayTime: 0.25,        // 0..1 across the day; 0.25 = morning
    speed: 1,
    paused: false,
    started: false,
    victory: false,
    gameOver: false,
    wellBuilt: false,
    nextBuildingId: 1,
    nextColonistId: 1,
    nextEventDay: 1 + EVENT_EVERY_DAYS,
    stats: { built: 0, harvests: 0, recruited: 0 },
    selected: null,        // { kind: 'building'|'colonist', ref }
    placement: null,       // { def } while choosing where to build
    hover: { tx: -1, ty: -1 },
    view: { scale: 1, ox: 0, oy: 0 },
    onRecruit: null,
  };
  // Starting village, placed on free grass near the centre.
  const put = (id, tx, ty) => {
    const def = buildingDef(id);
    state.buildings.push({ id: state.nextBuildingId++, def, tx, ty, progress: 100, growth: 0, timer: 0, flash: 0 });
  };
  put('house', 10, 4);
  put('farm', 13, 4);
  put('storage', 12, 7);
  clearNatureUnderBuildings(state);
  // Five founders arrive on the beach.
  const founders = [
    ['Sari', 'lumberjack'], ['Budi', 'farmer'], ['Dewi', 'builder'],
    ['Agus', 'miner'], ['Rani', 'idle'],
  ];
  founders.forEach(([name, job], i) => {
    const c = createColonist(state, name, (10 + i * 2) * TILE + 20, 9 * TILE + 20, job);
    c.manual = true;
  });
  state.log.push(
    { day: 1, text: 'Lima pendiri mendarat di Teluk Senja dan mendirikan desa.', kind: 'good' },
    { day: 1, text: 'Tugas: tebang pohon, panen ladang, bangun Bengkel untuk papan.', kind: '' },
  );
  return state;
}

const state = createInitialState(seed);
if (shot) {
  state.started = true;
  stageShot(state, shot);
}

/** resizeCanvas(): keep the canvas matched to its box. */
function resizeCanvas() {
  const r = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(320, Math.floor(r.width));
  const h = Math.max(240, Math.floor(r.height));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  state.view = computeView(canvas, state);
}

/** canvasToTile(clientX, clientY): pointer position in map tiles. */
function canvasToTile(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  const px = (clientX - r.left - state.view.ox) / state.view.scale;
  const py = (clientY - r.top - state.view.oy) / state.view.scale;
  return { tx: Math.floor(px / TILE), ty: Math.floor(py / TILE), px, py };
}

/** handleCanvasClick(e): select a villager/building, or place a building. */
function handleCanvasClick(e) {
  ensureAudioContext();
  const { tx, ty, px, py } = canvasToTile(e.clientX, e.clientY);
  if (state.placement) {
    const def = state.placement.def;
    const result = placeBuilding(state, def, tx, ty);
    if (result.ok) {
      playSound('build');
      spawnParticles(px, py, '#e8b96f', 10);
      state.log.push({ day: state.day, text: `Pembangunan ${def.name} dimulai.`, kind: '' });
      showToast(state, `${def.name} mulai dibangun — tukang akan datang.`, 'good');
      state.placement = null;
      closeBuildMenu(state);
      state.selected = { kind: 'building', ref: result.building };
    } else {
      playSound('warn');
      showToast(state, result.reason, 'warn');
    }
    updateSelectionPanel(state);
    return;
  }
  const c = colonistAt(state, px, py);
  if (c) {
    state.selected = { kind: 'colonist', ref: c };
    playSound('click');
  } else {
    const b = buildingAt(state, tx, ty);
    state.selected = b ? { kind: 'building', ref: b } : null;
    if (b) playSound('click');
  }
  updateSelectionPanel(state);
}

/** spawnParticles(x, y, color, n): a burst of chips/motes for feedback. */
function spawnParticles(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 60,
      vy: -20 - Math.random() * 40,
      life: 0.6, maxLife: 0.6, color,
    });
  }
}

/** updateParticles(state, dt): drift and fade the bursts. */
function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 120 * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

/** advanceDay(state): dawn — eat, sell at the market, seasons, events. */
function advanceDay(state) {
  state.day += 1;
  state.dayTime = 0;
  // Everyone eats one food; the pantry decides who goes hungry.
  const mouths = state.colonists.length;
  const eaten = Math.min(mouths, state.resources.amounts.food);
  addResource(state.resources, 'food', -eaten);
  if (eaten < mouths) {
    state.log.push({ day: state.day, text: `Makanan kurang! ${mouths - eaten} warga kelaparan.`, kind: 'warn' });
    showToast(state, '⚠️ Makanan tidak cukup — warga kelaparan!', 'warn');
    playSound('warn');
    for (const c of state.colonists) c.hunger = Math.min(100, c.hunger + 25);
  }
  updateMarketSales(state);
  // Season turn every 10 days.
  if ((state.day - 1) % DAYS_PER_SEASON === 0) {
    state.seasonIdx = (state.seasonIdx + 1) % SEASONS.length;
    state.log.push({ day: state.day, text: `Musim berganti: ${SEASONS[state.seasonIdx]}.`, kind: '' });
  }
  // A newcomer arrives when there is a bed and food to spare.
  if (state.colonists.length < housingCapacity(state) && state.resources.amounts.food > 12) {
    const c = spawnColonistAtShore(state);
    state.log.push({ day: state.day, text: `${c.name} bergabung dengan desa dari kapal dagang.`, kind: 'good' });
    showToast(state, `🧑 ${c.name} bergabung dengan desa!`, 'good');
    playSound('arrive');
  }
  // Village events, roughly every 3 days.
  if (state.day >= state.nextEventDay) {
    state.nextEventDay = state.day + EVENT_EVERY_DAYS + Math.floor(Math.random() * 2);
    fireVillageEvent(state);
  }
  // Trees regrow: a few saplings sprout on free grass.
  for (let i = 0; i < 2; i++) {
    const x = 1 + Math.floor(Math.random() * (state.map.w - 2));
    const y = 1 + Math.floor(Math.random() * (state.map.h - 6));
    if (tileAt(state.map, x, y) !== 'grass') continue;
    if (state.map.trees.some((t) => t.tx === x && t.ty === y)) continue;
    if (state.buildings.some((b) => b.tx <= x && x < b.tx + b.def.w && b.ty <= y && y < b.ty + b.def.h)) continue;
    state.map.trees.push({ tx: x, ty: y, hp: 3, kind: 'tree' });
  }
  checkVictory(state);
  appendLog(state);
}

/** fireVillageEvent(state): one random turn of fortune for the village. */
function fireVillageEvent(state) {
  const roll = Math.random();
  if (roll < 0.3) {
    // Trading ship buys food.
    const sold = Math.min(10, state.resources.amounts.food);
    if (sold > 0) {
      addResource(state.resources, 'food', -sold);
      addResource(state.resources, 'coins', Math.round(sold * 1.5));
      state.log.push({ day: state.day, text: `⛵ Kapal dagang membeli ${sold} makanan (+${Math.round(sold * 1.5)} koin).`, kind: 'good' });
      showToast(state, `⛵ Kapal dagang membeli ${sold} makanan!`, 'good');
      playSound('coin');
    }
    return;
  }
  if (roll < 0.55) {
    // Storm damages a random farm.
    const farms = state.buildings.filter((b) => b.def.id === 'farm' && b.progress >= 100);
    if (farms.length > 0) {
      const farm = farms[Math.floor(Math.random() * farms.length)];
      farm.growth = Math.max(0, farm.growth - 50);
      state.log.push({ day: state.day, text: '⛈️ Badai merusak sebagian tanaman ladang!', kind: 'warn' });
      showToast(state, '⛈️ Badai merusak tanaman!', 'warn');
      playSound('warn');
    }
    return;
  }
  if (roll < 0.8) {
    // Bountiful catch.
    addResource(state.resources, 'food', 8);
    state.log.push({ day: state.day, text: '🐟 Tangkapan melimpah! +8 makanan dari laut.', kind: 'good' });
    showToast(state, '🐟 Tangkapan melimpah! +8 makanan.', 'good');
    playSound('fish');
    return;
  }
  // A wandering trader leaves stone behind.
  addResource(state.resources, 'stone', 6);
  state.log.push({ day: state.day, text: '🧳 Pedagang keliling meninggalkan 6 batu.', kind: 'good' });
  showToast(state, '🧳 Pedagang keliling: +6 batu.', 'good');
}

/** checkVictory(state): 12 villagers, or none left. */
function checkVictory(state) {
  if (!state.victory && state.colonists.length >= GOAL_POPULATION) {
    state.victory = true;
    playSound('complete');
    showBanner(state,
      '🏆 Desa Makmur!',
      `Teluk Senja kini dihuni ${state.colonists.length} warga — rumah-rumah berdiri, ladang berpanen, dan kapal dagang berlabuh. Kamu membangun desa nelayan yang makmur!`,
      'Terus bermain',
      () => { state.paused = false; });
    state.log.push({ day: state.day, text: '🏆 Teluk Senja menjadi Desa Makmur!', kind: 'good' });
  }
  if (!state.gameOver && state.colonists.length === 0) {
    state.gameOver = true;
    state.paused = true;
    showBanner(state,
      'Desa Sepi…',
      'Semua warga pergi. Tanpa makanan dan tanpa tangan yang bekerja, Teluk Senja kembali jadi pantai kosong. Coba lagi dengan ladang lebih banyak!',
      'Mulai desa baru',
      () => window.location.reload());
  }
}

/** recruitColonist(state): spend coins to attract a newcomer. */
function recruitColonist(state) {
  if (state.resources.amounts.coins < RECRUIT_COST) return;
  if (state.colonists.length >= housingCapacity(state)) {
    showToast(state, 'Rumah penuh — bangun Rumah dulu.', 'warn');
    return;
  }
  addResource(state.resources, 'coins', -RECRUIT_COST);
  const c = spawnColonistAtShore(state);
  state.stats.recruited++;
  state.log.push({ day: state.day, text: `${c.name} direkrut dari kapal dagang (${RECRUIT_COST} koin).`, kind: 'good' });
  showToast(state, `🧑 ${c.name} bergabung!`, 'good');
  playSound('arrive');
  appendLog(state);
}

/** wireInput(): mouse, keyboard and the top-bar buttons. */
function wireInput() {
  canvas.addEventListener('click', handleCanvasClick);
  canvas.addEventListener('mousemove', (e) => {
    const { tx, ty } = canvasToTile(e.clientX, e.clientY);
    state.hover = { tx, ty };
  });
  canvas.addEventListener('mouseleave', () => { state.hover = { tx: -1, ty: -1 }; });
  document.getElementById('buildBtn').onclick = () => { ensureAudioContext(); toggleBuildMenu(state); playSound('click'); };
  document.getElementById('closeBuild').onclick = () => closeBuildMenu(state);
  document.getElementById('pauseBtn').onclick = () => { state.paused = !state.paused; playSound('click'); };
  document.getElementById('speed1').onclick = () => { state.speed = 1; state.paused = false; playSound('click'); };
  document.getElementById('speed2').onclick = () => { state.speed = 2; state.paused = false; playSound('click'); };
  document.getElementById('speed3').onclick = () => { state.speed = 3; state.paused = false; playSound('click'); };
  document.getElementById('soundBtn').onclick = (e) => {
    const m = setMuted(!isMuted());
    e.currentTarget.textContent = m ? '🔇' : '🔊';
    if (!m) playSound('click');
  };
  state.onRecruit = () => recruitColonist(state);
  window.addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); state.paused = !state.paused; }
    else if (e.key === '1') { state.speed = 1; state.paused = false; }
    else if (e.key === '2') { state.speed = 2; state.paused = false; }
    else if (e.key === '3') { state.speed = 3; state.paused = false; }
    else if (e.key === 'b' || e.key === 'B') toggleBuildMenu(state);
    else if (e.key === 'm' || e.key === 'M') {
      const m = setMuted(!isMuted());
      document.getElementById('soundBtn').textContent = m ? '🔇' : '🔊';
    }
    else if (e.key === 'r' || e.key === 'R') recruitColonist(state);
    else if (e.key === 'Escape') {
      if (state.placement) { state.placement = null; buildBuildMenu(state); }
      else { state.selected = null; updateSelectionPanel(state); }
    }
  });
}

/** update(state, dt): one scaled tick — needs, work, production, day clock. */
function update(state, dt) {
  state.wellBuilt = hasWell(state);
  state.resources.bonusCap = storageBonusTotal(state);
  updateColonists(state, dt);
  updateBuildings(state, dt);
  updateParticles(state, dt);
  // Drain the event queue into sounds + particles.
  for (const ev of state.events.splice(0)) {
    playEventSound(ev.type);
    if (ev.type === 'harvest') {
      const farmer = state.colonists.find((c) => c.job === 'farmer');
      if (farmer) spawnParticles(farmer.x, farmer.y - 10, '#e8c53d', 8);
    }
    if (ev.type === 'complete') {
      const done = state.buildings[state.buildings.length - 1];
      if (done) spawnParticles((done.tx + 1) * TILE, (done.ty + 1) * TILE, '#ffd75a', 12);
    }
  }
  // Day clock: a full day is DAY_LENGTH_SECONDS at 1x.
  const prevDayTime = state.dayTime;
  state.dayTime += dt / DAY_LENGTH_SECONDS;
  if (state.dayTime >= 1) advanceDay(state);
  if (Math.floor(state.dayTime * 24) !== Math.floor(prevDayTime * 24)) {
    setStatus(`Hari ${state.day}, ${SEASONS[state.seasonIdx]}. ${state.colonists.length} warga.`);
  }
}

/** refreshUI(state): top bar, goal, selection panel (cheap enough per frame). */
let uiTick = 0;
function refreshUI(state) {
  updateTopBar(state);
  if (uiTick % 30 === 0) {
    updateGoalBox(state);
    updateSelectionPanel(state);
  }
  uiTick++;
}

/** runLoop(): requestAnimationFrame loop with fixed-step catch-up. */
function runLoop() {
  let last = performance.now();
  let shotPaints = 0;
  function frame(now) {
    const rawDt = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (!state.paused && state.started && !state.gameOver) {
      update(state, rawDt * state.speed);
    }
    resizeCanvas();
    drawGame(ctx, state, state.view, now / 1000);
    refreshUI(state);
    if (shot) {
      shotPaints++;
      if (shotPaints >= 3) {
        window.__shotReady = true;
        return; // stop looping: the shot is taken from this frame
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/** showStartCard(): the welcome overlay before the first click. */
function showStartCard() {
  showBanner(state,
    '🌅 Selamat datang di Teluk Senja',
    'Sebuah desa nelayan kecil di tepi laut. Lima pendiri sudah mendarat — ' +
    'tugaskan mereka menebang kayu, memanen ladang, dan membangun desa sampai ' +
    `<b>${GOAL_POPULATION} warga</b>. Jaga makanan tetap ada: warga yang lapar akan pergi!`,
    '⛵ Mulai membangun desa',
    () => {
      state.started = true;
      state.paused = false;
      ensureAudioContext();
      playSound('arrive');
    });
}

// ---- boot ----
wireInput();
buildBuildMenu(state);
updateGoalBox(state);
appendLog(state);
resizeCanvas();
window.addEventListener('resize', resizeCanvas);
if (shot) {
  runLoop();
} else {
  showStartCard();
  runLoop();
}
