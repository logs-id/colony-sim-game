// drawGame: paints the whole settlement on the canvas — coast and grass,
// trees and rocks, buildings with roofs and scaffolds, villagers with their
// names over their heads, and the placement ghost. One function per layer
// so the outline reads like a map of the picture.

import { TILE, MAP_W, MAP_H, GRASS, SAND, WATER, FOREST_FLOOR, tileAt } from './map.js';
import { coversTile, canPlaceBuilding } from './buildings.js';
import { jobDef } from './colonists.js';

/** computeView(canvas, state): fit the 26×16 map into the canvas, centred. */
export function computeView(canvas, state) {
  const cw = canvas.clientWidth || canvas.width;
  const ch = canvas.clientHeight || canvas.height;
  const scale = Math.min(cw / (MAP_W * TILE), ch / (MAP_H * TILE));
  return {
    scale,
    ox: (cw - MAP_W * TILE * scale) / 2,
    oy: (ch - MAP_H * TILE * scale) / 2,
    w: cw, h: ch,
  };
}

/** drawGame(ctx, state, view, time): the full frame. */
export function drawGame(ctx, state, view, time) {
  const { scale, ox, oy } = view;
  ctx.save();
  ctx.clearRect(0, 0, view.w, view.h);
  // Sky-tinted backdrop around the map edges.
  const sky = ctx.createLinearGradient(0, 0, 0, view.h);
  sky.addColorStop(0, '#f7c98b');
  sky.addColorStop(1, '#7ec8d8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  drawTileMap(ctx, state, time);
  drawTreesAndRocks(ctx, state, time);
  drawBuildings(ctx, state, time);
  drawColonists(ctx, state, time);
  drawPlacementGhost(ctx, state);
  drawParticles(ctx, state);
  ctx.restore();
  drawDaylightTint(ctx, state, view);
}

/** drawTileMap: grass, forest floor, sand and animated sea. */
function drawTileMap(ctx, state, time) {
  const { map } = state;
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const t = tileAt(map, x, y);
      const px = x * TILE;
      const py = y * TILE;
      if (t === WATER) {
        const wave = Math.sin((x * 0.9 + time * 1.4) + y * 0.6) * 0.5 + 0.5;
        ctx.fillStyle = wave > 0.6 ? '#4fb3d1' : '#3d9ec4';
        ctx.fillRect(px, py, TILE, TILE);
        // Foam line where the sea meets the sand.
        if (y > 0 && tileAt(map, x, y - 1) !== WATER) {
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.fillRect(px, py, TILE, 3 + Math.sin(time * 2 + x) * 1.5);
        }
        // Sparkle on the water.
        if ((x * 7 + y * 13) % 11 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect(px + 8 + Math.sin(time + x) * 4, py + 12, 6, 2);
        }
      } else if (t === SAND) {
        ctx.fillStyle = '#ecd49a';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = 'rgba(190,150,90,0.5)';
        ctx.fillRect(px + 6 + ((x * 5 + y * 3) % 20), py + 10 + ((x * 3 + y * 7) % 18), 3, 2);
      } else if (t === FOREST_FLOOR) {
        ctx.fillStyle = '#6d8f4a';
        ctx.fillRect(px, py, TILE, TILE);
      } else {
        // Grass with a checker of two greens so plots read as a field.
        ctx.fillStyle = (x + y) % 2 === 0 ? '#79b264' : '#74ad5f';
        ctx.fillRect(px, py, TILE, TILE);
        // Tufts of grass.
        ctx.strokeStyle = 'rgba(60,110,50,0.55)';
        ctx.lineWidth = 1;
        const gx = px + 8 + ((x * 11 + y * 7) % 22);
        const gy = py + 10 + ((x * 5 + y * 13) % 18);
        ctx.beginPath();
        ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 5);
        ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 5);
        ctx.stroke();
      }
    }
  }
  // Village square: a sandy plaza in the middle of the grass.
  ctx.fillStyle = 'rgba(236,212,154,0.85)';
  ctx.beginPath();
  ctx.ellipse(MAP_W * TILE / 2, (MAP_H / 2 - 2) * TILE, 74, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(180,140,80,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** drawTreesAndRocks: round canopies, trunks, grey boulders with cracks. */
function drawTreesAndRocks(ctx, state, time) {
  for (const t of state.map.trees) {
    const cx = t.tx * TILE + TILE / 2;
    const cy = t.ty * TILE + TILE / 2;
    const sway = Math.sin(time * 1.2 + t.tx) * 1.5;
    ctx.fillStyle = '#6b4a2e';
    ctx.fillRect(cx - 3, cy + 2, 6, 12);
    ctx.fillStyle = t.hp >= 3 ? '#3f8f4a' : t.hp === 2 ? '#5aa864' : '#7cc47f';
    ctx.beginPath();
    ctx.arc(cx + sway, cy - 4, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(cx + sway - 5, cy - 9, 6, 0, Math.PI * 2);
    ctx.fill();
    if (t.hp < 3) {
      // Chop marks on a half-felled tree.
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy + 4); ctx.lineTo(cx + 2, cy + 10);
      ctx.stroke();
    }
  }
  for (const r of state.map.rocks) {
    const cx = r.tx * TILE + TILE / 2;
    const cy = r.ty * TILE + TILE / 2;
    ctx.fillStyle = '#8d99a3';
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy + 10);
    ctx.lineTo(cx - 8, cy - 8);
    ctx.lineTo(cx + 6, cy - 12);
    ctx.lineTo(cx + 14, cy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#aeb9c2';
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 8);
    ctx.lineTo(cx + 6, cy - 12);
    ctx.lineTo(cx + 2, cy + 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,70,80,0.6)';
    ctx.beginPath();
    ctx.moveTo(cx - 2, cy - 6); ctx.lineTo(cx + 4, cy + 6);
    ctx.stroke();
  }
  // Fishing spots: ripples in the shallows.
  for (const f of state.map.fishSpots) {
    const cx = f.tx * TILE + TILE / 2;
    const cy = f.ty * TILE + TILE / 2;
    const r = 6 + ((time * 8 + f.tx * 3) % 10);
    ctx.strokeStyle = `rgba(255,255,255,${Math.max(0, 0.5 - r / 30)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** drawBuildings: walls, roofs, farm rows, scaffold on unfinished sites. */
function drawBuildings(ctx, state, time) {
  for (const b of state.buildings) {
    const px = b.tx * TILE;
    const py = b.ty * TILE;
    const w = b.def.w * TILE;
    const h = b.def.h * TILE;
    const cx = px + w / 2;
    const cy = py + h / 2;
    ctx.save();
    // Soft ground shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(cx, py + h - 4, w / 2, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    if (b.progress < 100) {
      // Construction site: pale foundation + scaffold poles + progress bar.
      ctx.fillStyle = '#d9c9a3';
      ctx.fillRect(px + 4, py + 4, w - 8, h - 8);
      ctx.strokeStyle = '#8a6a45';
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 6, py + 6, w - 12, h - 12);
      ctx.beginPath();
      ctx.moveTo(px + 8, py + 8); ctx.lineTo(px + w - 8, py + h - 8);
      ctx.moveTo(px + w - 8, py + 8); ctx.lineTo(px + 8, py + h - 8);
      ctx.stroke();
      drawProgressBar(ctx, cx - 26, py - 10, 52, 7, b.progress / 100, '#e8b96f');
      ctx.fillStyle = '#22303a';
      ctx.font = 'bold 10px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DIBANGUN ' + Math.floor(b.progress) + '%', cx, py - 14);
      ctx.restore();
      continue;
    }

    if (b.def.farm) {
      // Tilled plot: brown rows, green shoots that grow with b.growth.
      ctx.fillStyle = '#8a5a33';
      ctx.fillRect(px + 3, py + 3, w - 6, h - 6);
      ctx.fillStyle = '#a9743f';
      for (let r = 0; r < 4; r++) ctx.fillRect(px + 6, py + 8 + r * 17, w - 12, 5);
      const sprout = 3 + (b.growth / 100) * 10;
      ctx.fillStyle = b.growth >= 100 ? '#e8c53d' : '#5aa864';
      for (let r = 0; r < 4; r++) {
        for (let i = 0; i < 5; i++) {
          const sx = px + 12 + i * 14;
          const sy = py + 10 + r * 17;
          ctx.beginPath();
          ctx.arc(sx, sy - sprout / 2, sprout / 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (b.growth >= 100) {
        ctx.fillStyle = '#22303a';
        ctx.font = 'bold 10px Verdana, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SIAP PANEN!', cx, py - 4);
      }
      ctx.restore();
      continue;
    }

    // Walls.
    ctx.fillStyle = b.def.color;
    ctx.fillRect(px + 3, py + 10, w - 6, h - 13);
    // Roof: a triangle for houses, flat cap for the rest.
    ctx.fillStyle = b.def.roof;
    ctx.beginPath();
    if (b.def.id === 'house' || b.def.id === 'fisher') {
      ctx.moveTo(px - 2, py + 14);
      ctx.lineTo(cx, py - 6);
      ctx.lineTo(px + w + 2, py + 14);
    } else {
      ctx.moveTo(px, py + 12);
      ctx.lineTo(px + w, py + 12);
      ctx.lineTo(px + w - 6, py - 2);
      ctx.lineTo(px + 6, py - 2);
    }
    ctx.closePath();
    ctx.fill();
    // Door + window.
    ctx.fillStyle = '#4a3220';
    ctx.fillRect(cx - 6, py + h - 18, 12, 15);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(px + 8, py + 18, 9, 9);
    ctx.fillRect(px + w - 17, py + 18, 9, 9);

    if (b.def.id === 'well') {
      ctx.fillStyle = '#5d7d8c';
      ctx.beginPath();
      ctx.arc(cx, cy + 6, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9fd8e8';
      ctx.beginPath();
      ctx.arc(cx, cy + 6, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.def.id === 'storage') {
      ctx.fillStyle = '#c9a35f';
      ctx.fillRect(cx - 12, py + h - 26, 24, 12);
      ctx.strokeStyle = '#6b4f2a';
      ctx.strokeRect(cx - 12, py + h - 26, 24, 12);
    }
    if (b.def.workshop) {
      // Chimney smoke.
      const puff = (time * 0.7 + b.id) % 1;
      ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - puff)})`;
      ctx.beginPath();
      ctx.arc(px + w - 12, py - 8 - puff * 18, 4 + puff * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.def.market) {
      // Striped awning.
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#fff7e8' : '#e8734a';
        ctx.fillRect(px + 4 + i * ((w - 8) / 4), py + 12, (w - 8) / 4, 8);
      }
    }
    // Building name label.
    ctx.fillStyle = '#22303a';
    ctx.font = 'bold 10px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.def.icon + ' ' + b.def.name, cx, py + h + 11);
    // Completion sparkle.
    if (b.flash > 0) {
      ctx.fillStyle = `rgba(255,215,90,${Math.min(1, b.flash)})`;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + time;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 26, cy + Math.sin(a) * 20, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

/** drawColonists: body, head, bobbing walk, name + task, carried goods. */
function drawColonists(ctx, state, time) {
  for (const c of state.colonists) {
    const bobY = (c.state === 'walking' || c.state === 'carrying' || c.state === 'working')
      ? Math.abs(Math.sin(c.bob)) * -2.5 : 0;
    const x = c.x;
    const y = c.y + bobY;
    ctx.save();
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(x, c.y + 11, 9, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(x, y + 3, 8, 0, Math.PI * 2);
    ctx.fill();
    // Head.
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(x, y - 7, 6, 0, Math.PI * 2);
    ctx.fill();
    // Straw hat for farmers and fishers.
    if (c.job === 'farmer' || c.job === 'fisher') {
      ctx.fillStyle = '#e8c53d';
      ctx.beginPath();
      ctx.ellipse(x, y - 10, 9, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Work tool: axe swing / hammer / fishing rod.
    if (c.state === 'working') {
      const swing = Math.sin(time * 6 + c.id) * 0.6;
      ctx.strokeStyle = '#5d4226';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 2);
      ctx.lineTo(x + 12 + swing * 4, y - 8 - swing * 3);
      ctx.stroke();
    }
    // Carried goods above the head.
    if (c.carry) {
      ctx.font = '13px Verdana, sans-serif';
      ctx.textAlign = 'center';
      const icon = c.carry.type === 'wood' ? '🪵' : c.carry.type === 'stone' ? '🪨' : '🐟';
      ctx.fillText(icon, x, y - 22);
    }
    // Name label with a soft pill behind it.
    ctx.font = 'bold 11px Verdana, sans-serif';
    const tw = ctx.measureText(c.name).width;
    ctx.fillStyle = 'rgba(20,51,63,0.78)';
    roundRect(ctx, x - tw / 2 - 5, y - 36, tw + 10, 15, 7);
    ctx.fill();
    ctx.fillStyle = '#fff7e8';
    ctx.textAlign = 'center';
    ctx.fillText(c.name, x, y - 25);
    // Job tag under the name when selected or working.
    if (state.selected === c || c.state === 'working') {
      ctx.font = '9px Verdana, sans-serif';
      ctx.fillStyle = 'rgba(255,247,232,0.9)';
      ctx.fillText(jobDef(c.job).name, x, y - 40);
    }
    // Hunger / tired warning dot.
    if (c.hunger > 75 || c.energy < 25) {
      ctx.fillStyle = c.hunger > 75 ? '#e8734a' : '#e8b96f';
      ctx.beginPath();
      ctx.arc(x + 10, y - 14, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 8px Verdana, sans-serif';
      ctx.fillText('!', x + 10, y - 11);
    }
    ctx.restore();
  }
}

/** drawPlacementGhost: the building footprint following the mouse, green/red. */
function drawPlacementGhost(ctx, state) {
  const p = state.placement;
  if (!p || state.hover.tx < 0) return;
  const check = canPlaceBuilding(state, p.def, state.hover.tx, state.hover.ty);
  const px = state.hover.tx * TILE;
  const py = state.hover.ty * TILE;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = check.ok ? '#4fae5f' : '#d94f3d';
  ctx.fillRect(px, py, p.def.w * TILE, p.def.h * TILE);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = check.ok ? '#2e7d46' : '#b3401f';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 1, py + 1, p.def.w * TILE - 2, p.def.h * TILE - 2);
  ctx.fillStyle = '#22303a';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(check.ok ? p.def.name : check.reason, px + (p.def.w * TILE) / 2, py - 6);
  ctx.restore();
}

/** drawParticles: chop chips, harvest motes, build sparks. */
function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
}

/** drawDaylightTint: warm dusk wash in the evening, cool blue at night. */
function drawDaylightTint(ctx, state, view) {
  const t = state.dayTime; // 0..1 across the day
  let color = null;
  if (t > 0.72 && t <= 0.9) color = `rgba(232,115,74,${(t - 0.72) * 0.9})`;
  else if (t > 0.9) color = 'rgba(20,40,90,0.16)';
  if (!color) return;
  ctx.save();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.restore();
}

/** drawProgressBar: small rounded bar used for construction. */
function drawProgressBar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, x - 1, y - 1, w + 2, h + 2, 4);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x, y, Math.max(2, w * frac), h, 3);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
