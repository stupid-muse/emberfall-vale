// Emberfall Vale — the world and its simulation. Owns the vale itself
// (trees, rocks, berry bushes, the pond), the day/night clock, the player's
// vitals, the inventory, structures, wolves and every rule that moves them.
// Rendering never lives here; input never lives here.
import {
  BERRY_FOOD, BUSH_BERRIES_MAX, BUSH_BERRIES_MIN, BUSH_REGROW, BUILD_MIN_SPACING,
  CAMPFIRE_COST, CAMPFIRE_FUEL_MAX, CAMPFIRE_WOLF_KEEPOUT, DAY_LENGTH, HUNGER_DRAIN,
  INITIAL_DAY_TIME, INTERACT_RANGE, MEAL_FOOD, MEAL_HEAL, PLAYER_MAX_HP, PLAYER_MAX_HUNGER,
  PLAYER_RADIUS, PLAYER_SPEED, ROCK_HITS, ROCK_STONE_PER_HIT, SHELTER_COST,
  SHELTER_HEAL_RADIUS, SHELTER_HEAL_RATE, STARVE_DAMAGE, SWING_ARC, SWING_COOLDOWN,
  SWING_DAMAGE, SWING_RANGE, TORCH_COST, TREE_HITS, TREE_WOOD_FELL_BONUS,
  TREE_WOOD_PER_HIT, WOLF_AGGRO_RANGE, WOLF_BITE, WOLF_BITE_COOLDOWN, WOLF_HP,
  WOLF_SPEED, WOLF_SPAWN_NIGHT, WOLF_SPAWN_PER_NIGHT, WORLD_H, WORLD_W,
} from './config.js';

export const EVENT_NONE = 0;
export const EVENT_PICKUP = 1 << 0;
export const EVENT_CHOP = 1 << 1;
export const EVENT_BUILD = 1 << 2;
export const EVENT_HURT = 1 << 3;
export const EVENT_WOLF_DOWN = 1 << 4;
export const EVENT_DAWN = 1 << 5;
export const EVENT_DUSK = 1 << 6;
export const EVENT_OVER = 1 << 7;
export const EVENT_EAT = 1 << 8;
export const EVENT_COOK = 1 << 9;

const TREE_COUNT = 46;
const ROCK_COUNT = 22;
const BUSH_COUNT = 18;
const GRASS_TUFTS = 420;
const FLOWERS = 90;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Daylight 0..1 from the time of day: 1 at noon, ~0.18 at dawn and dusk,
 * a faint moonlit floor after dark. Smooth: the sun's elevation is a sine
 * over the day (0 at dawn, 1 at noon, 0 at dusk, -1 at midnight). */
export function daylight(dayTime) {
  const t = ((dayTime % 1) + 1) % 1;
  const elev = Math.sin(t * Math.PI * 2);
  if (elev >= 0) return 0.18 + 0.82 * elev;
  return 0.1 + 0.06 * -elev;
}

export function isNight(dayTime) {
  return daylight(dayTime) < 0.25;
}

export function timeLabel(dayTime) {
  const t = ((dayTime % 1) + 1) % 1;
  if (t < 0.08) return 'DAWN';
  if (t < 0.42) return 'DAY';
  if (t < 0.55) return 'DUSK';
  if (t < 0.92) return 'NIGHT';
  return 'DAWN';
}

export function createWorld(random) {
  const pond = { x: WORLD_W * 0.72, y: WORLD_H * 0.68, r: 190 };
  const trees = [];
  const rocks = [];
  const bushes = [];
  const tufts = [];
  const flowers = [];
  const clearings = [{ x: WORLD_W / 2, y: WORLD_H / 2, r: 170 }];

  function farFromPond(x, y, pad) {
    return dist(x, y, pond.x, pond.y) > pond.r + pad;
  }
  function farFromClearing(x, y, pad) {
    return clearings.every((c) => dist(x, y, c.x, c.y) > c.r + pad);
  }
  function scatter(count, minGap, place) {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard += 1;
      const x = random.range(60, WORLD_W - 60);
      const y = random.range(60, WORLD_H - 60);
      if (!farFromPond(x, y, 40) || !farFromClearing(x, y, 30)) continue;
      if (place(x, y)) placed += 1;
    }
  }
  scatter(TREE_COUNT, 0, (x, y) => {
    if (trees.some((t) => dist(x, y, t.x, t.y) < 70)) return false;
    trees.push({ x, y, kind: random.pick(['pine', 'oak']), hits: TREE_HITS, sway: random.range(0, Math.PI * 2), size: random.range(0.85, 1.25) });
    return true;
  });
  scatter(ROCK_COUNT, 0, (x, y) => {
    if (rocks.some((r) => dist(x, y, r.x, r.y) < 80) || trees.some((t) => dist(x, y, t.x, t.y) < 60)) return false;
    rocks.push({ x, y, hits: ROCK_HITS, size: random.range(0.8, 1.3) });
    return true;
  });
  scatter(BUSH_COUNT, 0, (x, y) => {
    if (bushes.some((b) => dist(x, y, b.x, b.y) < 90) || trees.some((t) => dist(x, y, t.x, t.y) < 60)) return false;
    bushes.push({ x, y, berries: random.int(BUSH_BERRIES_MIN, BUSH_BERRIES_MAX), regrow: 0 });
    return true;
  });
  for (let i = 0; i < GRASS_TUFTS; i += 1) {
    tufts.push({ x: random.range(20, WORLD_W - 20), y: random.range(20, WORLD_H - 20), s: random.range(0.7, 1.4), ph: random.range(0, 6) });
  }
  for (let i = 0; i < FLOWERS; i += 1) {
    const x = random.range(30, WORLD_W - 30);
    const y = random.range(30, WORLD_H - 30);
    if (!farFromPond(x, y, 10)) continue;
    flowers.push({ x, y, color: random.pick(['#e8a0bf', '#f2d06b', '#c9a7f5', '#f5f5f5']) });
  }

  const state = {
    time: INITIAL_DAY_TIME * DAY_LENGTH,
    day: 1,
    dayTime: INITIAL_DAY_TIME, // mid-morning of day one
    player: { x: WORLD_W / 2, y: WORLD_H / 2, hp: PLAYER_MAX_HP, hunger: PLAYER_MAX_HUNGER, face: 0, swing: 0, swingCd: 0, torch: false, moving: false, hurtFlash: 0 },
    inv: { wood: 0, stone: 0, berry: 0, meal: 0, torch: 0 },
    trees, rocks, bushes, tufts, flowers, pond,
    fires: [], shelters: [],
    wolves: [],
    particles: [], floaters: [],
    stats: { gathered: 0, built: 0, wolvesSlain: 0, chopped: 0 },
    log: [],
    over: false,
    muted: false,
    wolvesSpawnedTonight: 0,
    wasNight: false,
  };

  function say(text) {
    state.log.unshift(text);
    if (state.log.length > 4) state.log.length = 4;
  }
  function floater(x, y, text, color) {
    state.floaters.push({ x, y, text, color, life: 1.2 });
  }
  function burst(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = random.range(0, Math.PI * 2);
      const sp = random.range(30, 130);
      state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: random.range(0.3, 0.8), max: 0.8, color, size: random.range(2, 4.5) });
    }
  }
  function nearest(list, range, alive) {
    let best = null;
    let bestD = range;
    for (const item of list) {
      if (alive && !alive(item)) continue;
      const d = dist(state.player.x, state.player.y, item.x, item.y);
      if (d < bestD) { best = item; bestD = d; }
    }
    return best;
  }
  function inPond(x, y) {
    return dist(x, y, pond.x, pond.y) < pond.r - 8;
  }
  function blocked(x, y) {
    if (x < 24 || y < 24 || x > WORLD_W - 24 || y > WORLD_H - 24) return true;
    if (inPond(x, y)) return true;
    for (const t of trees) if (dist(x, y, t.x, t.y) < 20 * t.size) return true;
    for (const r of rocks) if (dist(x, y, r.x, r.y) < 24 * r.size) return true;
    return false;
  }

  /** The hatchet swing: chops the tree/rock in front, or wounds a wolf. */
  function swing() {
    const p = state.player;
    if (p.swingCd > 0 || state.over) return EVENT_NONE;
    p.swingCd = SWING_COOLDOWN;
    p.swing = 0.22;
    let events = EVENT_NONE;
    const aim = p.face;
    for (const w of state.wolves) {
      const d = dist(p.x, p.y, w.x, w.y);
      if (d > SWING_RANGE + 14) continue;
      const ang = Math.atan2(w.y - p.y, w.x - p.x);
      let diff = Math.abs(ang - aim);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > SWING_ARC) continue;
      w.hp -= SWING_DAMAGE;
      burst(w.x, w.y, '#e5484d', 8);
      floater(w.x, w.y - 20, `-${SWING_DAMAGE}`, '#ff8a8a');
      if (w.hp <= 0) {
        state.wolves = state.wolves.filter((x) => x !== w);
        state.stats.wolvesSlain += 1;
        say('Wolf driven off — the vale is quiet again.');
        events |= EVENT_WOLF_DOWN;
      } else {
        w.flee = 0.6; // a solid hit makes it flinch back
      }
      events |= EVENT_CHOP;
      return events;
    }
    const tree = nearest(state.trees, SWING_RANGE, (t) => t.hits > 0);
    if (tree) {
      const ang = Math.atan2(tree.y - p.y, tree.x - p.x);
      let diff = Math.abs(ang - aim);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff <= SWING_ARC + 0.5) {
        tree.hits -= 1;
        state.inv.wood += TREE_WOOD_PER_HIT;
        state.stats.gathered += TREE_WOOD_PER_HIT;
        state.stats.chopped += 1;
        burst(tree.x, tree.y - 10, '#c98f4e', 7);
        floater(tree.x, tree.y - 34, `+${TREE_WOOD_PER_HIT} wood`, '#ffd9a0');
        if (tree.hits <= 0) {
          state.inv.wood += TREE_WOOD_FELL_BONUS;
          state.stats.gathered += TREE_WOOD_FELL_BONUS;
          burst(tree.x, tree.y - 20, '#8a5a2b', 16);
          floater(tree.x, tree.y - 52, `Felled! +${TREE_WOOD_FELL_BONUS} wood`, '#ffd9a0');
          say(`Felled a ${tree.kind} — the woodpile grows.`);
        }
        return EVENT_CHOP;
      }
    }
    const rock = nearest(state.rocks, SWING_RANGE, (r) => r.hits > 0);
    if (rock) {
      const ang = Math.atan2(rock.y - p.y, rock.x - p.x);
      let diff = Math.abs(ang - aim);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff <= SWING_ARC + 0.5) {
        rock.hits -= 1;
        state.inv.stone += ROCK_STONE_PER_HIT;
        state.stats.gathered += ROCK_STONE_PER_HIT;
        burst(rock.x, rock.y - 8, '#9aa3ad', 7);
        floater(rock.x, rock.y - 30, `+${ROCK_STONE_PER_HIT} stone`, '#dfe6ec');
        if (rock.hits <= 0) say('The rock splits — good stone for a fire ring.');
        return EVENT_CHOP;
      }
    }
    return EVENT_NONE;
  }

  /** E: gather berries from the nearest fruiting bush, or stoke a fire. */
  function interact() {
    const p = state.player;
    const fire = nearest(state.fires, INTERACT_RANGE + 20, (f) => f.fuel < CAMPFIRE_FUEL_MAX);
    if (fire && state.inv.wood > 0) {
      state.inv.wood -= 1;
      fire.fuel = Math.min(CAMPFIRE_FUEL_MAX, fire.fuel + 20);
      say('Fed the campfire a log — the flames leap up.');
      return EVENT_BUILD;
    }
    const bush = nearest(state.bushes, INTERACT_RANGE, (b) => b.berries > 0);
    if (bush) {
      const got = bush.berries;
      bush.berries = 0;
      bush.regrow = BUSH_REGROW;
      state.inv.berry += got;
      state.stats.gathered += got;
      burst(bush.x, bush.y - 8, '#d94f6a', 8);
      floater(bush.x, bush.y - 26, `+${got} emberberries`, '#ff9db1');
      say(`Picked ${got} emberberries — sweet, and they keep.`);
      return EVENT_PICKUP;
    }
    return EVENT_NONE;
  }

  function canAfford(cost) {
    return Object.entries(cost).every(([k, v]) => state.inv[k] >= v);
  }
  function pay(cost) {
    for (const [k, v] of Object.entries(cost)) state.inv[k] -= v;
  }
  function buildSpotClear(x, y) {
    if (inPond(x, y)) return false;
    if (dist(x, y, state.player.x, state.player.y) < 40) return false;
    for (const t of state.trees) if (dist(x, y, t.x, t.y) < 46) return false;
    for (const r of state.rocks) if (dist(x, y, r.x, r.y) < 46) return false;
    for (const f of state.fires) if (dist(x, y, f.x, f.y) < BUILD_MIN_SPACING) return false;
    for (const s of state.shelters) if (dist(x, y, s.x, s.y) < BUILD_MIN_SPACING) return false;
    return true;
  }
  /** 1: campfire, 2: shelter, 3: torch — built at the player's feet, facing. */
  function build(kind) {
    const p = state.player;
    const bx = p.x + Math.cos(p.face) * 52;
    const by = p.y + Math.sin(p.face) * 52;
    if (kind === 'fire') {
      if (!canAfford(CAMPFIRE_COST)) { say('A campfire needs 3 wood and 2 stone.'); return EVENT_NONE; }
      if (!buildSpotClear(bx, by)) { say('No room for a fire here — step into the open.'); return EVENT_NONE; }
      pay(CAMPFIRE_COST);
      state.fires.push({ x: bx, y: by, fuel: CAMPFIRE_FUEL_MAX });
      state.stats.built += 1;
      burst(bx, by, '#ff9a3d', 18);
      say('Campfire built — its light holds the night back.');
      return EVENT_BUILD;
    }
    if (kind === 'shelter') {
      if (!canAfford(SHELTER_COST)) { say('A shelter needs 6 wood and 2 stone.'); return EVENT_NONE; }
      if (!buildSpotClear(bx, by)) { say('No room for a shelter here — step into the open.'); return EVENT_NONE; }
      pay(SHELTER_COST);
      state.shelters.push({ x: bx, y: by });
      state.stats.built += 1;
      burst(bx, by, '#c98f4e', 14);
      say('Shelter raised — rest beside it and your wounds close.');
      return EVENT_BUILD;
    }
    if (kind === 'torch') {
      if (state.inv.torch > 0) { p.torch = !p.torch; say(p.torch ? 'Torch lit — the dark shrinks back.' : 'Torch doused.'); return EVENT_BUILD; }
      if (!canAfford(TORCH_COST)) { say('A torch needs 1 wood.'); return EVENT_NONE; }
      pay(TORCH_COST);
      state.inv.torch = 1;
      p.torch = true;
      say('Torch bound and lit — carry the light with you.');
      return EVENT_BUILD;
    }
    return EVENT_NONE;
  }

  function eat() {
    const p = state.player;
    if (state.inv.meal > 0) {
      state.inv.meal -= 1;
      p.hunger = Math.min(PLAYER_MAX_HUNGER, p.hunger + MEAL_FOOD);
      p.hp = Math.min(PLAYER_MAX_HP, p.hp + MEAL_HEAL);
      say('Ate a roast meal — warm, filling, worth the fire.');
      return EVENT_EAT;
    }
    if (state.inv.berry > 0) {
      state.inv.berry -= 1;
      p.hunger = Math.min(PLAYER_MAX_HUNGER, p.hunger + BERRY_FOOD);
      say('Ate an emberberry — tart, but it takes the edge off.');
      return EVENT_EAT;
    }
    say('Nothing to eat — gather berries, or cook by a fire.');
    return EVENT_NONE;
  }

  function cook() {
    const p = state.player;
    const fire = nearest(state.fires, INTERACT_RANGE + 30, (f) => f.fuel > 0);
    if (!fire) { say('Cooking needs a lit campfire nearby.'); return EVENT_NONE; }
    if (state.inv.berry < 1) { say('Nothing to cook — pick emberberries first.'); return EVENT_NONE; }
    state.inv.berry -= 1;
    state.inv.meal += 1;
    burst(fire.x, fire.y - 10, '#ffb347', 10);
    say('Roasted an emberberry over the fire — a proper meal.');
    return EVENT_COOK;
  }

  function spawnWolves(count) {
    const p = state.player;
    for (let i = 0; i < count; i += 1) {
      const a = random.range(0, Math.PI * 2);
      const d = random.range(520, 640);
      const x = Math.max(40, Math.min(WORLD_W - 40, p.x + Math.cos(a) * d));
      const y = Math.max(40, Math.min(WORLD_H - 40, p.y + Math.sin(a) * d));
      state.wolves.push({ x, y, hp: WOLF_HP, biteCd: 0, flee: 0, phase: random.range(0, 6) });
    }
    if (count > 0) say(count === 1 ? 'A howl threads the dark — a grey wolf is near.' : 'Howls answer each other — wolves are closing in.');
  }

  function step(dt, move, actions) {
    if (state.over) return EVENT_NONE;
    let events = EVENT_NONE;
    const p = state.player;
    state.time += dt;
    state.dayTime = (state.time / DAY_LENGTH) % 1;
    state.day = Math.floor(state.time / DAY_LENGTH) + 1;
    const night = isNight(state.dayTime);
    if (night && !state.wasNight) {
      const count = WOLF_SPAWN_NIGHT + (state.day - 1) * WOLF_SPAWN_PER_NIGHT;
      spawnWolves(count);
      state.wolvesSpawnedTonight = count;
      events |= EVENT_DUSK;
    }
    if (!night && state.wasNight) {
      if (state.wolves.length > 0) say('Dawn breaks — the wolves melt back into the treeline.');
      state.wolves = [];
      state.wolvesSpawnedTonight = 0;
      events |= EVENT_DAWN;
    }
    state.wasNight = night;

    // Movement, blocked by pond, trees, rocks and the world's edge.
    p.moving = move.x !== 0 || move.y !== 0;
    if (p.moving) {
      const len = Math.hypot(move.x, move.y);
      const nx = p.x + (move.x / len) * PLAYER_SPEED * dt;
      const ny = p.y + (move.y / len) * PLAYER_SPEED * dt;
      if (!blocked(nx, p.y)) p.x = nx;
      if (!blocked(p.x, ny)) p.y = ny;
      p.face = Math.atan2(move.y, move.x);
    }
    if (actions.swing) events |= swing();
    if (actions.interact) events |= interact();
    if (actions.buildFire) events |= build('fire');
    if (actions.buildShelter) events |= build('shelter');
    if (actions.buildTorch) events |= build('torch');
    if (actions.eat) events |= eat();
    if (actions.cook) events |= cook();
    if (actions.toggleTorch && state.inv.torch > 0) {
      p.torch = !p.torch;
      say(p.torch ? 'Torch lit.' : 'Torch doused.');
    }

    p.swingCd = Math.max(0, p.swingCd - dt);
    p.swing = Math.max(0, p.swing - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);

    // Hunger drains; an empty belly eats health.
    p.hunger = Math.max(0, p.hunger - HUNGER_DRAIN * dt);
    if (p.hunger <= 0) {
      p.hp -= STARVE_DAMAGE * dt;
      if (Math.random() < dt * 0.5) say('Your belly is empty — hunger is eating you now.');
    }
    // Resting by a shelter knits wounds closed.
    const nearShelter = state.shelters.some((s) => dist(p.x, p.y, s.x, s.y) < SHELTER_HEAL_RADIUS);
    if (nearShelter && !p.moving && p.hp < PLAYER_MAX_HP) {
      p.hp = Math.min(PLAYER_MAX_HP, p.hp + SHELTER_HEAL_RATE * dt);
    }
    // Fires burn down; a spent fire stays as a ring of stones, ready to be
    // stoked again with a log (E).
    for (const f of state.fires) f.fuel = Math.max(0, f.fuel - dt);
    // Bushes fruit again.
    for (const b of state.bushes) {
      if (b.berries === 0) {
        b.regrow -= dt;
        if (b.regrow <= 0) b.berries = random.int(BUSH_BERRIES_MIN, BUSH_BERRIES_MAX);
      }
    }

    // Wolves: circle the light, chase the keeper, bite when close.
    const fireLight = state.fires.filter((f) => f.fuel > 0);
    for (const w of state.wolves) {
      w.biteCd = Math.max(0, w.biteCd - dt);
      if (w.flee > 0) {
        w.flee -= dt;
        const a = Math.atan2(w.y - p.y, w.x - p.x);
        w.x += Math.cos(a) * WOLF_SPEED * 0.9 * dt;
        w.y += Math.sin(a) * WOLF_SPEED * 0.9 * dt;
        continue;
      }
      const d = dist(w.x, w.y, p.x, p.y);
      let keepout = 0;
      for (const f of fireLight) {
        if (dist(w.x, w.y, f.x, f.y) < CAMPFIRE_WOLF_KEEPOUT) keepout = Math.max(keepout, CAMPFIRE_WOLF_KEEPOUT - dist(w.x, w.y, f.x, f.y));
      }
      if (p.torch && d < TORCH_WOLF_KEEPOUT + 40) keepout = Math.max(keepout, 30);
      if (d < WOLF_AGGRO_RANGE && keepout <= 0) {
        const a = Math.atan2(p.y - w.y, p.x - w.x);
        const stepLen = WOLF_SPEED * dt;
        const nx = w.x + Math.cos(a) * stepLen;
        const ny = w.y + Math.sin(a) * stepLen;
        if (!inPond(nx, ny)) { w.x = nx; w.y = ny; }
        w.phase += dt * 6;
        if (d < 30 && w.biteCd <= 0) {
          w.biteCd = WOLF_BITE_COOLDOWN;
          p.hp -= WOLF_BITE;
          p.hurtFlash = 0.35;
          burst(p.x, p.y, '#e5484d', 8);
          floater(p.x, p.y - 26, `-${WOLF_BITE}`, '#ff8a8a');
          say('A wolf snaps at you — keep it off with the hatchet!');
          events |= EVENT_HURT;
        }
      } else if (keepout > 0) {
        // Prowl the edge of the firelight, waiting for the flame to die.
        const f = fireLight[0];
        const cx = f ? f.x : p.x;
        const cy = f ? f.y : p.y;
        const a = Math.atan2(w.y - cy, w.x - cx) + dt * 0.5;
        const r = (f ? CAMPFIRE_WOLF_KEEPOUT : TORCH_WOLF_KEEPOUT) + 26;
        w.x = cx + Math.cos(a) * r;
        w.y = cy + Math.sin(a) * r;
        w.phase += dt * 4;
      } else {
        w.phase += dt * 2;
      }
    }

    // Particles and floating text fade.
    for (const pt of state.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 60 * dt;
      pt.life -= dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    for (const fl of state.floaters) {
      fl.y -= 26 * dt;
      fl.life -= dt;
    }
    state.floaters = state.floaters.filter((fl) => fl.life > 0);

    if (p.hp <= 0) {
      p.hp = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  function reset() {
    const fresh = createWorld(random);
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, fresh.state);
  }

  return { state, step, reset, swing, interact, build, eat, cook, say, daylight, isNight };
}

export { WORLD_W, WORLD_H };
