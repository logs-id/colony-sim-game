// renderTopBar / build menu / side panel / log / toasts: everything the
// player reads outside the canvas. The canvas shows the village; this file
// shows the numbers, the cards and the news.

import { BUILDING_DEFS, housingCapacity, canPlaceBuilding } from './buildings.js';
import { canAffordCost, formatCost, storageCap } from './resources.js';
import { jobDef, assignColonistJob, JOB_DEFS } from './colonists.js';
import { SEASONS, GOAL_POPULATION, RECRUIT_COST } from './config.js';

const $ = (id) => document.getElementById(id);

/** updateTopBar(state): resource counts, population, day + season readout. */
export function updateTopBar(state) {
  const res = state.resources.amounts;
  setRes('resWood', res.wood, storageCap(state.resources));
  setRes('resFood', res.food, storageCap(state.resources), res.food <= 5);
  setRes('resStone', res.stone, storageCap(state.resources));
  setRes('resPlanks', res.planks, storageCap(state.resources));
  setRes('resCoins', res.coins, 9999);
  const cap = housingCapacity(state);
  $('resPop').querySelector('span:last-child').textContent =
    `${state.colonists.length}/${cap}`;
  $('dayText').textContent = `Hari ${state.day} · ${SEASONS[state.seasonIdx]}`;
  $('dayIcon').textContent = state.dayTime < 0.25 ? '🌅' : state.dayTime < 0.72 ? '☀️' : state.dayTime < 0.9 ? '🌇' : '🌙';
  // Speed buttons reflect pause / speed.
  $('pauseBtn').classList.toggle('on', state.paused);
  $('speed1').classList.toggle('on', !state.paused && state.speed === 1);
  $('speed2').classList.toggle('on', !state.paused && state.speed === 2);
  $('speed3').classList.toggle('on', !state.paused && state.speed === 3);
}

function setRes(id, value, cap, low = false) {
  const el = $(id);
  el.querySelector('span:last-child').textContent = `${value}/${cap >= 9999 ? '∞' : cap}`;
  el.classList.toggle('low', low);
}

/** updateGoalBox(state): the win goal and the recruit button. */
export function updateGoalBox(state) {
  const pop = state.colonists.length;
  const canRecruit = state.resources.amounts.coins >= RECRUIT_COST &&
    pop < housingCapacity(state) && !state.victory;
  $('goalbox').innerHTML =
    `<b>🎯 Tujuan:</b> besarkan Teluk Senja jadi <b>${GOAL_POPULATION} warga</b> — sekarang <b>${pop}</b>.` +
    `<br><button id="recruitBtn" ${canRecruit ? '' : 'disabled'}>🧑‍🤝‍🧑 Rekrut warga (${RECRUIT_COST} koin)</button>` +
    (pop >= housingCapacity(state) && !state.victory
      ? '<br><span style="color:#b3401f">⚠️ Rumah penuh — bangun Rumah dulu.</span>' : '') +
    (state.resources.amounts.food <= 5
      ? '<br><span style="color:#b3401f">⚠️ Makanan menipis! Panen ladang / memancing.</span>' : '');
  const btn = $('recruitBtn');
  if (btn) btn.onclick = () => state.onRecruit?.();
}

/**
 * buildBuildMenu(state): fill the build menu with one card per building,
 * greyed out when unaffordable; clicking a card arms placement mode.
 */
export function buildBuildMenu(state) {
  const cards = $('cards');
  cards.innerHTML = '';
  for (const def of BUILDING_DEFS) {
    const afford = canAffordCost(state.resources, def.cost);
    const card = document.createElement('div');
    card.className = 'card' + (afford ? '' : ' cant') + (state.placement?.def.id === def.id ? ' sel' : '');
    card.innerHTML =
      `<div class="nm">${def.icon} ${def.name}</div>` +
      `<div class="cost">${formatCost(def.cost)}</div>` +
      `<div class="desc">${def.desc}</div>`;
    card.onclick = () => {
      if (!afford) {
        showToast(state, `Barang belum cukup untuk ${def.name}`, 'warn');
        return;
      }
      state.placement = state.placement?.def.id === def.id ? null : { def };
      state.selected = null;
      buildBuildMenu(state);
      updateSelectionPanel(state);
    };
    cards.appendChild(card);
  }
}

/** openBuildMenu(state) / closeBuildMenu(state): toggle the overlay. */
export function openBuildMenu(state) {
  buildBuildMenu(state);
  $('buildmenu').classList.add('open');
}
export function closeBuildMenu(state) {
  $('buildmenu').classList.remove('open');
  state.placement = null;
  buildBuildMenu(state);
}
export function toggleBuildMenu(state) {
  if ($('buildmenu').classList.contains('open')) closeBuildMenu(state);
  else openBuildMenu(state);
}

/**
 * updateSelectionPanel(state): detail of the selected building or colonist,
 * with job buttons for villagers.
 */
export function updateSelectionPanel(state) {
  const box = $('selbox');
  const sel = state.selected;
  if (!sel) {
    box.textContent = state.placement
      ? `Membangun ${state.placement.def.name} — klik petak di peta. Esc untuk batal.`
      : 'Klik bangunan atau warga di peta untuk melihat detailnya.';
    return;
  }
  if (sel.kind === 'building') {
    const b = sel.ref;
    const status = b.progress < 100
      ? `🚧 Dibangun ${Math.floor(b.progress)}%`
      : b.def.farm
        ? (b.growth >= 100 ? '🌾 Siap panen!' : `🌱 Tumbuh ${Math.floor(b.growth)}%`)
        : b.def.workshop ? '🔨 Mengolah kayu → papan' : '✅ Beroperasi';
    box.innerHTML =
      `<div class="big">${b.def.icon} ${b.def.name}</div>` +
      `<div>${status}</div><div>${b.def.desc}</div>` +
      `<div style="color:#8a7a5c">Biaya: ${formatCost(b.def.cost)}</div>`;
    return;
  }
  // Colonist selected.
  const c = sel.ref;
  const bar = (label, value, color) =>
    `<div>${label}: ${Math.round(value)}%</div><div class="bar"><div style="width:${value}%;background:${color}"></div></div>`;
  const buttons = JOB_DEFS.map((j) =>
    `<button data-job="${j.id}" class="${c.job === j.id ? 'on' : ''}">${j.icon} ${j.name}</button>`).join('');
  box.innerHTML =
    `<div class="big">${c.name} · ${jobDef(c.job).icon} ${jobDef(c.job).name}</div>` +
    `<div>📋 ${c.task}</div>` +
    bar('🍽️ Lapar', c.hunger, c.hunger > 75 ? '#d94f3d' : '#e8a13d') +
    bar('⚡ Energi', c.energy, c.energy < 25 ? '#d94f3d' : '#4fae5f') +
    (c.carry ? `<div>🎒 Membawa ${c.carry.amt} ${c.carry.type === 'wood' ? 'kayu' : c.carry.type === 'stone' ? 'batu' : 'makanan'}</div>` : '') +
    `<div style="margin-top:6px">Tugaskan pekerjaan:</div><div>${buttons}</div>`;
  box.querySelectorAll('button[data-job]').forEach((btn) => {
    btn.onclick = () => {
      assignColonistJob(c, btn.dataset.job);
      updateSelectionPanel(state);
    };
  });
}

/** appendLog(state): redraw the village news log from state.log. */
export function appendLog(state) {
  const log = $('log');
  log.innerHTML = state.log.slice(-40).reverse().map((e) =>
    `<div class="${e.kind ?? ''}"><span class="t">Hari ${e.day}</span>${escapeHtml(e.text)}</div>`).join('');
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** showToast(state, text, kind): a floating notice over the map. */
export function showToast(state, text, kind = '') {
  const box = $('toasts');
  const el = document.createElement('div');
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.textContent = text;
  box.appendChild(el);
  state.toasts.push(el);
  setTimeout(() => {
    el.remove();
    state.toasts = state.toasts.filter((t) => t !== el);
  }, 4200);
  while (box.children.length > 3) box.firstChild.remove();
}

/** showBanner(state, title, body, buttonText): full-screen start/win/lose card. */
export function showBanner(state, title, body, buttonText, onClick) {
  const banner = $('banner');
  const box = $('bannerBox');
  box.innerHTML = `<h1>${title}</h1><p>${body}</p><button>${buttonText}</button>`;
  banner.classList.add('show');
  box.querySelector('button').onclick = () => {
    banner.classList.remove('show');
    onClick?.();
  };
}

/** hideBanner(): dismiss the overlay card. */
export function hideBanner() {
  $('banner').classList.remove('show');
}

/** setStatus(text): the screen-reader status line. */
export function setStatus(text) {
  $('status').textContent = text;
}
