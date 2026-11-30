// Emberfall Vale — the renderer. One canvas, one job: paint the world the
// simulation owns, the light of its day and fires, and the HUD in the same
// hand-drawn art. Nothing here changes the simulation.
import { CAMPFIRE_LIGHT, PLAYER_MAX_HP, PLAYER_MAX_HUNGER, TORCH_LIGHT, WORLD_H, WORLD_W } from './config.js';
import { daylight, timeLabel } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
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

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let terrain = null;
  let nightCanvas = null;
  let dpr = 1;

  function resize(w, h) {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    nightCanvas = document.createElement('canvas');
    nightCanvas.width = w;
    nightCanvas.height = h;
  }

  /** Paint the static ground once: grass, dirt patches, the pond's shore. */
  function buildTerrain(state) {
    terrain = document.createElement('canvas');
    terrain.width = WORLD_W;
    terrain.height = WORLD_H;
    const g = terrain.getContext('2d');
    g.fillStyle = '#5d8a4a';
    g.fillRect(0, 0, WORLD_W, WORLD_H);
    // Mottled meadow: overlapping soft patches of green and dry grass.
    for (let i = 0; i < 900; i += 1) {
      const x = Math.random() * WORLD_W;
      const y = Math.random() * WORLD_H;
      const r = 24 + Math.random() * 70;
      g.fillStyle = Math.random() < 0.5 ? 'rgba(74,110,58,0.35)' : 'rgba(139,168,84,0.30)';
      g.beginPath();
      g.ellipse(x, y, r, r * 0.7, Math.random() * 3, 0, Math.PI * 2);
      g.fill();
    }
    // Dirt clearings where the keeper starts and around the pond.
    for (const c of [{ x: WORLD_W / 2, y: WORLD_H / 2, r: 150 }, { x: state.pond.x, y: state.pond.y, r: state.pond.r + 26 }]) {
      g.fillStyle = 'rgba(150,118,74,0.5)';
      g.beginPath();
      g.ellipse(c.x, c.y, c.r, c.r * 0.85, 0, 0, Math.PI * 2);
      g.fill();
    }
    // The pond: deep blue heart, pale shore ring, sparkle.
    const p = state.pond;
    g.fillStyle = '#7fb3a8';
    g.beginPath();
    g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#3f7d8c';
    g.beginPath();
    g.arc(p.x, p.y, p.r - 18, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2f6478';
    g.beginPath();
    g.arc(p.x, p.y, p.r - 44, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      g.beginPath();
      g.arc(p.x - 40 + i * 18, p.y - 30 + i * 22, 14 + i * 6, 0.3, 2.2);
      g.stroke();
    }
    // Grass tufts and wildflowers, baked into the ground.
    for (const t of state.tufts) {
      g.strokeStyle = 'rgba(46,84,36,0.7)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(t.x - 4, t.y);
      g.lineTo(t.x - 6, t.y - 9 * t.s);
      g.moveTo(t.x, t.y);
      g.lineTo(t.x, t.y - 11 * t.s);
      g.moveTo(t.x + 4, t.y);
      g.lineTo(t.x + 6, t.y - 9 * t.s);
      g.stroke();
    }
    for (const f of state.flowers) {
      g.fillStyle = f.color;
      g.beginPath();
      g.arc(f.x, f.y, 3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#f7e06b';
      g.beginPath();
      g.arc(f.x, f.y, 1.4, 0, Math.PI * 2);
      g.fill();
    }
  }

  function drawTree(g, t, time) {
    const sway = Math.sin(time * 0.9 + t.sway) * 2;
    const s = t.size;
    g.fillStyle = '#6b4a2c';
    g.fillRect(t.x - 4 * s, t.y - 6 * s, 8 * s, 16 * s);
    if (t.kind === 'pine') {
      g.fillStyle = '#2f6b3a';
      for (let i = 0; i < 3; i += 1) {
        const w = (44 - i * 11) * s;
        const y = t.y - (14 + i * 20) * s;
        g.beginPath();
        g.moveTo(t.x + sway - w / 2, y);
        g.lineTo(t.x + sway, y - 30 * s);
        g.lineTo(t.x + sway + w / 2, y);
        g.closePath();
        g.fill();
      }
    } else {
      g.fillStyle = '#3e7d44';
      g.beginPath();
      g.arc(t.x + sway - 14 * s, t.y - 26 * s, 20 * s, 0, Math.PI * 2);
      g.arc(t.x + sway + 14 * s, t.y - 26 * s, 20 * s, 0, Math.PI * 2);
      g.arc(t.x + sway, t.y - 42 * s, 22 * s, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#5d9b52';
      g.beginPath();
      g.arc(t.x + sway - 6 * s, t.y - 34 * s, 12 * s, 0, Math.PI * 2);
      g.fill();
    }
    if (t.hits < 3) {
      g.strokeStyle = 'rgba(255,220,120,0.9)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(t.x - 8 * s, t.y - 2);
      g.lineTo(t.x + 8 * s, t.y - 10);
      g.stroke();
    }
  }

  function drawRock(g, r) {
    g.fillStyle = '#8b939e';
    g.beginPath();
    g.ellipse(r.x, r.y, 26 * r.size, 19 * r.size, 0.3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#aab2bb';
    g.beginPath();
    g.ellipse(r.x - 5 * r.size, r.y - 6 * r.size, 14 * r.size, 9 * r.size, 0.3, 0, Math.PI * 2);
    g.fill();
    if (r.hits < 4) {
      g.strokeStyle = 'rgba(255,220,120,0.9)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(r.x - 10, r.y - 4);
      g.lineTo(r.x + 8, r.y - 12);
      g.stroke();
    }
  }

  function drawBush(g, b, time) {
    g.fillStyle = '#2e6b34';
    g.beginPath();
    g.arc(b.x - 12, b.y - 4, 13, 0, Math.PI * 2);
    g.arc(b.x + 12, b.y - 4, 13, 0, Math.PI * 2);
    g.arc(b.x, b.y - 12, 15, 0, Math.PI * 2);
    g.fill();
    if (b.berries > 0) {
      const tw = 0.6 + 0.4 * Math.sin(time * 3 + b.x);
      for (let i = 0; i < b.berries; i += 1) {
        const a = (i / b.berries) * Math.PI * 2;
        g.fillStyle = `rgba(217,79,106,${tw})`;
        g.beginPath();
        g.arc(b.x + Math.cos(a) * 13, b.y - 8 + Math.sin(a) * 7, 3.4, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  function drawFire(g, f, time) {
    // Stone ring.
    g.fillStyle = '#7d838c';
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.arc(f.x + Math.cos(a) * 20, f.y + Math.sin(a) * 14, 5, 0, Math.PI * 2);
      g.fill();
    }
    if (f.fuel <= 0) {
      g.fillStyle = '#3a3a3a';
      g.beginPath();
      g.ellipse(f.x, f.y, 12, 7, 0, 0, Math.PI * 2);
      g.fill();
      return;
    }
    const flick = Math.sin(time * 11 + f.x) * 3 + Math.sin(time * 17) * 2;
    g.fillStyle = '#ff7a2f';
    g.beginPath();
    g.moveTo(f.x - 12, f.y);
    g.quadraticCurveTo(f.x - 8, f.y - 26 - flick, f.x, f.y - 34 - flick);
    g.quadraticCurveTo(f.x + 8, f.y - 26 - flick, f.x + 12, f.y);
    g.closePath();
    g.fill();
    g.fillStyle = '#ffc93d';
    g.beginPath();
    g.moveTo(f.x - 7, f.y);
    g.quadraticCurveTo(f.x - 4, f.y - 16 - flick, f.x, f.y - 22 - flick);
    g.quadraticCurveTo(f.x + 4, f.y - 16 - flick, f.x + 7, f.y);
    g.closePath();
    g.fill();
  }

  function drawShelter(g, s) {
    g.fillStyle = '#8a5a2b';
    g.beginPath();
    g.moveTo(s.x - 34, s.y + 12);
    g.lineTo(s.x, s.y - 30);
    g.lineTo(s.x + 34, s.y + 12);
    g.closePath();
    g.fill();
    g.fillStyle = '#a9743c';
    g.beginPath();
    g.moveTo(s.x - 26, s.y + 12);
    g.lineTo(s.x, s.y - 22);
    g.lineTo(s.x + 26, s.y + 12);
    g.closePath();
    g.fill();
    g.fillStyle = '#5d3d1e';
    g.fillRect(s.x - 4, s.y - 6, 8, 18);
    g.strokeStyle = '#e8c88a';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(s.x - 20, s.y + 2);
    g.lineTo(s.x + 20, s.y + 2);
    g.stroke();
  }

  function drawWolf(g, w, time) {
    const bob = Math.sin(w.phase) * 2;
    const dir = Math.cos(w.phase * 0.5) >= 0 ? 1 : -1;
    g.fillStyle = '#878e99';
    g.beginPath();
    g.ellipse(w.x, w.y + bob * 0.4, 24, 13, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#6f7680';
    g.beginPath();
    g.ellipse(w.x - 16 * dir, w.y - 8 + bob * 0.4, 9, 8, 0, 0, Math.PI * 2);
    g.fill();
    // Ears.
    g.beginPath();
    g.moveTo(w.x - 22 * dir, w.y - 12 + bob * 0.4);
    g.lineTo(w.x - 18 * dir, w.y - 24 + bob * 0.4);
    g.lineTo(w.x - 12 * dir, w.y - 13 + bob * 0.4);
    g.closePath();
    g.fill();
    // Tail.
    g.strokeStyle = '#5a616b';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(w.x + 20 * dir, w.y - 4);
    g.quadraticCurveTo(w.x + 32 * dir, w.y - 10 + bob, w.x + 30 * dir, w.y - 18 + bob);
    g.stroke();
    // Legs.
    g.strokeStyle = '#4c525b';
    g.lineWidth = 4;
    for (const lx of [-12, -4, 6, 14]) {
      g.beginPath();
      g.moveTo(w.x + lx, w.y + 8);
      g.lineTo(w.x + lx + Math.sin(w.phase + lx) * 5, w.y + 18);
      g.stroke();
    }
    // Eyes: they glow after dark.
    g.fillStyle = '#ff5347';
    g.beginPath();
    g.arc(w.x - 18 * dir, w.y - 10 + bob * 0.4, 2.2, 0, Math.PI * 2);
    g.fill();
  }

  function drawPlayer(g, p, time) {
    const walk = p.moving ? Math.sin(time * 12) * 3 : 0;
    const hurt = p.hurtFlash > 0;
    // Shadow.
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath();
    g.ellipse(p.x, p.y + 14, 15, 6, 0, 0, Math.PI * 2);
    g.fill();
    // Cloak: the ember-keeper's russet hood.
    g.fillStyle = hurt ? '#c94f4f' : '#b3552e';
    g.beginPath();
    g.moveTo(p.x - 14, p.y + 12);
    g.quadraticCurveTo(p.x - 16, p.y - 8, p.x, p.y - 16);
    g.quadraticCurveTo(p.x + 16, p.y - 8, p.x + 14, p.y + 12);
    g.quadraticCurveTo(p.x, p.y + 17, p.x - 14, p.y + 12);
    g.fill();
    // Hood + face.
    g.fillStyle = hurt ? '#a03d3d' : '#8f4526';
    g.beginPath();
    g.arc(p.x, p.y - 12, 10, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f2c89b';
    g.beginPath();
    g.arc(p.x + Math.cos(p.face) * 3, p.y - 11 + Math.sin(p.face) * 3, 6, 0, Math.PI * 2);
    g.fill();
    // Boots.
    g.fillStyle = '#4a3220';
    g.fillRect(p.x - 10, p.y + 10 + walk, 7, 5);
    g.fillRect(p.x + 3, p.y + 10 - walk, 7, 5);
    // Hatchet, raised while swinging.
    const swingA = p.swing > 0 ? -1.1 + (0.22 - p.swing) * 8 : -0.5;
    const hx = p.x + Math.cos(p.face + swingA) * 18;
    const hy = p.y + Math.sin(p.face + swingA) * 18;
    g.strokeStyle = '#6b4a2c';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(p.x + Math.cos(p.face) * 8, p.y + Math.sin(p.face) * 8);
    g.lineTo(hx, hy);
    g.stroke();
    g.fillStyle = '#c8ccd2';
    g.beginPath();
    g.arc(hx, hy, 6, 0, Math.PI * 2);
    g.fill();
    // Torch flame when lit.
    if (p.torch) {
      const tx = p.x - Math.cos(p.face) * 14;
      const ty = p.y - Math.sin(p.face) * 14 - 6;
      g.fillStyle = '#ff9a3d';
      g.beginPath();
      g.arc(tx, ty - 6 - Math.sin(time * 12) * 1.5, 5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffd23d';
      g.beginPath();
      g.arc(tx, ty - 6, 2.6, 0, Math.PI * 2);
      g.fill();
    }
  }

  function drawBar(g, x, y, w, h, frac, fill, label, valueText) {
    g.fillStyle = 'rgba(10,14,10,0.72)';
    roundRect(g, x, y, w, h, 6);
    g.fill();
    g.fillStyle = fill;
    roundRect(g, x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4, 4);
    g.fill();
    g.fillStyle = '#fff';
    g.font = 'bold 12px system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(label, x + 8, y + h / 2 + 0.5);
    g.textAlign = 'right';
    g.fillText(valueText, x + w - 8, y + h / 2 + 0.5);
  }

  function drawHud(g, state, viewW, viewH) {
    const p = state.player;
    const inv = state.inv;
    // Top-left vitals panel.
    g.fillStyle = 'rgba(12,18,14,0.66)';
    roundRect(g, 14, 12, 300, 92, 10);
    g.fill();
    g.fillStyle = '#fff';
    g.font = 'bold 15px system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillText('WREN · THE EMBER-KEEPER', 26, 34);
    drawBar(g, 26, 42, 276, 20, p.hp / PLAYER_MAX_HP, p.hp > 30 ? '#d94848' : '#ff2222', 'HEALTH', `${Math.ceil(p.hp)}`);
    drawBar(g, 26, 68, 276, 20, p.hunger / PLAYER_MAX_HUNGER, p.hunger > 30 ? '#e8912d' : '#ff7a1a', 'HUNGER', `${Math.ceil(p.hunger)}`);

    // Top-centre day clock.
    const cx = viewW / 2;
    g.fillStyle = 'rgba(12,18,14,0.66)';
    roundRect(g, cx - 130, 12, 260, 64, 10);
    g.fill();
    const light = daylight(state.dayTime);
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, 58, 20, Math.PI, 0);
    g.stroke();
    g.fillStyle = light > 0.25 ? '#ffd23d' : '#dfe6f2';
    g.beginPath();
    g.arc(clamp(cx - 96 + state.dayTime * 192, cx - 96, cx + 96), 58 - Math.sin(state.dayTime * Math.PI) * 15, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.font = 'bold 16px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(`DAY ${state.day} — ${timeLabel(state.dayTime)}`, cx, 32);
    g.font = '12px system-ui, sans-serif';
    g.fillStyle = 'rgba(255,255,255,0.85)';
    const wolves = state.wolves.length;
    g.fillText(wolves > 0 ? `${wolves} ${wolves === 1 ? 'wolf' : 'wolves'} abroad` : 'the vale is quiet', cx, 70);

    // Top-right score panel.
    g.fillStyle = 'rgba(12,18,14,0.66)';
    roundRect(g, viewW - 214, 12, 200, 92, 10);
    g.fill();
    g.fillStyle = '#fff';
    g.font = 'bold 13px system-ui, sans-serif';
    g.textAlign = 'left';
    g.fillText('SURVIVED', viewW - 202, 34);
    g.font = 'bold 22px system-ui, sans-serif';
    g.fillText(`${state.day - 1} ${state.day - 1 === 1 ? 'day' : 'days'}`, viewW - 202, 60);
    g.font = '12px system-ui, sans-serif';
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillText(`gathered ${state.stats.gathered} · built ${state.stats.built}`, viewW - 202, 80);
    g.fillText(`wolves driven off ${state.stats.wolvesSlain}`, viewW - 202, 96);

    // Bottom inventory bar.
    const slots = [
      { key: 'wood', label: 'WOOD', n: inv.wood, color: '#c98f4e' },
      { key: 'stone', label: 'STONE', n: inv.stone, color: '#9aa3ad' },
      { key: 'berry', label: 'BERRIES', n: inv.berry, color: '#d94f6a' },
      { key: 'meal', label: 'MEALS', n: inv.meal, color: '#ffb347' },
      { key: 'torch', label: 'TORCH', n: inv.torch, color: '#ff9a3d' },
    ];
    const bw = 92;
    const bx0 = (viewW - slots.length * (bw + 8)) / 2;
    const by = viewH - 66;
    slots.forEach((s, i) => {
      const x = bx0 + i * (bw + 8);
      g.fillStyle = 'rgba(12,18,14,0.72)';
      roundRect(g, x, by, bw, 52, 8);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.25)';
      g.lineWidth = 1;
      roundRect(g, x, by, bw, 52, 8);
      g.stroke();
      g.fillStyle = s.color;
      g.beginPath();
      g.arc(x + 16, by + 18, 7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.font = 'bold 15px system-ui, sans-serif';
      g.textAlign = 'left';
      g.fillText(String(s.n), x + 30, by + 23);
      g.font = 'bold 10px system-ui, sans-serif';
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.fillText(s.label, x + 10, by + 42);
    });

    // Context hint: what E does right now.
    const hint = contextHint(state);
    if (hint) {
      g.font = 'bold 13px system-ui, sans-serif';
      const w = g.measureText(hint).width + 24;
      g.fillStyle = 'rgba(12,18,14,0.72)';
      roundRect(g, (viewW - w) / 2, by - 34, w, 26, 8);
      g.fill();
      g.fillStyle = '#ffe9a8';
      g.textAlign = 'center';
      g.fillText(hint, viewW / 2, by - 16);
    }

    // Message log, bottom-left.
    g.font = '13px system-ui, sans-serif';
    g.textAlign = 'left';
    state.log.forEach((line, i) => {
      g.fillStyle = `rgba(12,18,14,${0.66 - i * 0.13})`;
      const w = g.measureText(line).width + 18;
      roundRect(g, 14, viewH - 84 - i * 26, w, 22, 6);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.fillText(line, 23, viewH - 68 - i * 26);
    });

    // Controls, bottom-right.
    g.font = '12px system-ui, sans-serif';
    g.textAlign = 'right';
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.fillText('WASD move · click / Space chop · E gather · F eat', viewW - 16, viewH - 88);
    g.fillText('C cook by fire · 1 campfire · 2 shelter · 3 torch · P pause', viewW - 16, viewH - 70);
  }

  function contextHint(state) {
    const p = state.player;
    const near = (list, range) => list.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < range);
    if (near(state.bushes.filter((b) => b.berries > 0), 78)) return 'E — pick emberberries';
    if (near(state.trees.filter((t) => t.hits > 0), 92)) return 'Click / Space — chop wood';
    if (near(state.rocks.filter((r) => r.hits > 0), 92)) return 'Click / Space — mine stone';
    if (near(state.fires.filter((f) => f.fuel < 60), 98) && state.inv.wood > 0) return 'E — feed the campfire a log';
    if (near(state.fires.filter((f) => f.fuel > 0), 108) && state.inv.berry > 0) return 'C — roast a meal';
    return '';
  }

  function draw(state, screen, viewW, viewH, best) {
    const g = ctx;
    if (!terrain) buildTerrain(state);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, viewW, viewH);
    const camX = clamp(state.player.x - viewW / 2, 0, WORLD_W - viewW);
    const camY = clamp(state.player.y - viewH / 2, 0, WORLD_H - viewH);
    const light = daylight(state.dayTime);
    // Sky tint behind the ground (visible at the world's edge).
    g.fillStyle = light > 0.5 ? '#7fae6e' : light > 0.25 ? '#5d7a52' : '#1d2b45';
    g.fillRect(0, 0, viewW, viewH);
    g.drawImage(terrain, camX, camY, viewW, viewH, 0, 0, viewW, viewH);

    // Entities, painter's order by y.
    const items = [];
    for (const t of state.trees) if (t.hits > 0) items.push({ y: t.y, f: () => drawTree(g, t, state.time) });
    for (const r of state.rocks) if (r.hits > 0) items.push({ y: r.y, f: () => drawRock(g, r) });
    for (const b of state.bushes) items.push({ y: b.y, f: () => drawBush(g, b, state.time) });
    for (const s of state.shelters) items.push({ y: s.y, f: () => drawShelter(g, s) });
    for (const f of state.fires) items.push({ y: f.y, f: () => drawFire(g, f, state.time) });
    for (const w of state.wolves) items.push({ y: w.y, f: () => drawWolf(g, w, state.time) });
    items.push({ y: state.player.y, f: () => drawPlayer(g, state.player, state.time) });
    items.sort((a, b) => a.y - b.y);
    g.save();
    g.translate(-camX, -camY);
    for (const it of items) it.f();
    // Particles and floating text.
    for (const pt of state.particles) {
      g.globalAlpha = clamp(pt.life / pt.max, 0, 1);
      g.fillStyle = pt.color;
      g.beginPath();
      g.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    g.font = 'bold 13px system-ui, sans-serif';
    g.textAlign = 'center';
    for (const fl of state.floaters) {
      g.globalAlpha = clamp(fl.life, 0, 1);
      g.fillStyle = fl.color;
      g.fillText(fl.text, fl.x, fl.y);
    }
    g.globalAlpha = 1;
    g.restore();

    // Fireflies after dark.
    if (light < 0.3) {
      g.fillStyle = 'rgba(220,255,150,0.8)';
      for (let i = 0; i < 24; i += 1) {
        const fx = (Math.sin(state.time * 0.4 + i * 2.7) * 0.5 + 0.5) * viewW;
        const fy = (Math.cos(state.time * 0.3 + i * 1.9) * 0.5 + 0.5) * viewH;
        g.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(state.time * 2 + i));
        g.beginPath();
        g.arc(fx, fy, 1.8, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    }

    // Night falls: a dark wash, then light cut out around every flame.
    const dark = clamp(1 - light * 1.6, 0, 0.82);
    if (dark > 0.02) {
      const night = nightCanvas;
      night.width = viewW;
      night.height = viewH;
      const ng = night.getContext('2d');
      ng.fillStyle = `rgba(8,12,34,${dark})`;
      ng.fillRect(0, 0, viewW, viewH);
      ng.globalCompositeOperation = 'destination-out';
      const holes = [];
      for (const f of state.fires) {
        if (f.fuel > 0) holes.push({ x: f.x - camX, y: f.y - camY, r: CAMPFIRE_LIGHT });
      }
      if (state.player.torch) holes.push({ x: state.player.x - camX, y: state.player.y - camY, r: TORCH_LIGHT });
      for (const h of holes) {
        const grad = ng.createRadialGradient(h.x, h.y, 10, h.x, h.y, h.r);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(0.7, 'rgba(0,0,0,0.75)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ng.fillStyle = grad;
        ng.beginPath();
        ng.arc(h.x, h.y, h.r, 0, Math.PI * 2);
        ng.fill();
      }
      g.drawImage(night, 0, 0);
      // Warm glow pooled around each flame.
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (const h of holes) {
        const grad = g.createRadialGradient(h.x, h.y, 8, h.x, h.y, h.r);
        grad.addColorStop(0, 'rgba(255,150,50,0.20)');
        grad.addColorStop(1, 'rgba(255,150,50,0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(h.x, h.y, h.r, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }

    // Hurt vignette.
    if (state.player.hurtFlash > 0) {
      g.fillStyle = `rgba(200,30,30,${state.player.hurtFlash * 0.35})`;
      g.fillRect(0, 0, viewW, viewH);
    }

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(g, state, viewW, viewH);

    if (screen === SCREEN_TITLE) {
      g.fillStyle = 'rgba(8,14,10,0.55)';
      g.fillRect(0, 0, viewW, viewH);
      g.textAlign = 'center';
      g.fillStyle = '#ffd23d';
      g.font = 'bold 64px Georgia, serif';
      g.fillText('EMBERFALL VALE', viewW / 2, viewH / 2 - 90);
      g.fillStyle = '#fff';
      g.font = 'italic 22px Georgia, serif';
      g.fillText('A survival tale in one small vale — gather by day,', viewW / 2, viewH / 2 - 44);
      g.fillText('keep the fire lit, and mind the wolves after dark.', viewW / 2, viewH / 2 - 14);
      g.font = '16px system-ui, sans-serif';
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.fillText('Chop wood · mine stone · pick emberberries · build a campfire and a shelter', viewW / 2, viewH / 2 + 34);
      g.fillText('WASD to move · click or Space to chop · E to gather · F to eat · C to cook', viewW / 2, viewH / 2 + 60);
      g.fillStyle = '#ffe9a8';
      g.font = 'bold 20px system-ui, sans-serif';
      g.fillText('— press SPACE or click to begin —', viewW / 2, viewH / 2 + 108);
      if (best > 0) {
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.font = '15px system-ui, sans-serif';
        g.fillText(`Best so far: survived ${best} ${best === 1 ? 'day' : 'days'}`, viewW / 2, viewH / 2 + 140);
      }
    }

    if (screen === SCREEN_PAUSED) {
      g.fillStyle = 'rgba(8,14,10,0.55)';
      g.fillRect(0, 0, viewW, viewH);
      g.textAlign = 'center';
      g.fillStyle = '#fff';
      g.font = 'bold 44px Georgia, serif';
      g.fillText('PAUSED', viewW / 2, viewH / 2 - 10);
      g.font = '16px system-ui, sans-serif';
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.fillText('The vale waits. Press P or Space to carry on.', viewW / 2, viewH / 2 + 26);
    }

    if (screen === SCREEN_OVER) {
      g.fillStyle = 'rgba(10,8,8,0.72)';
      g.fillRect(0, 0, viewW, viewH);
      g.textAlign = 'center';
      g.fillStyle = '#ff8a7a';
      g.font = 'bold 52px Georgia, serif';
      g.fillText('THE VALE CLAIMS YOU', viewW / 2, viewH / 2 - 80);
      g.fillStyle = '#fff';
      g.font = '20px Georgia, serif';
      g.fillText(`You survived ${state.day - 1} ${state.day - 1 === 1 ? 'day' : 'days'} in Emberfall Vale.`, viewW / 2, viewH / 2 - 30);
      g.font = '16px system-ui, sans-serif';
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.fillText(`Gathered ${state.stats.gathered} · built ${state.stats.built} · wolves driven off ${state.stats.wolvesSlain}`, viewW / 2, viewH / 2 + 6);
      if (best > 0) g.fillText(`Best: ${best} ${best === 1 ? 'day' : 'days'}`, viewW / 2, viewH / 2 + 32);
      g.fillStyle = '#ffe9a8';
      g.font = 'bold 19px system-ui, sans-serif';
      g.fillText('— press SPACE or click to try again —', viewW / 2, viewH / 2 + 76);
    }
  }

  return { draw, resize };
}
