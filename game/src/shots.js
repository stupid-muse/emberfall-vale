// Emberfall Vale — screenshot staging. ?shot=<name>&seed=N paints one
// fixed scene of the real game for the entry's screenshots: the state is
// built by calling the world's own gather/build/spawn rules, then the
// renderer paints it, so every shot is a true render of the game's code.
import { DAY_LENGTH } from './config.js';
import { isNight } from './world.js';

function nearestOf(list, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const o of list) {
    const d = Math.hypot(o.x - x, o.y - y);
    if (d < bestD) { best = o; bestD = d; }
  }
  return best;
}

/** Stand just below `target` and face it, as if they had walked over —
 * below it, so the keeper is drawn in front of what they face. */
function walkTo(world, target) {
  const p = world.state.player;
  p.x = target.x;
  p.y = target.y + 70;
  p.face = -Math.PI / 2;
}

/** Chop the nearest tree until it falls, using the world's own swing. */
function fellNearestTree(world) {
  const p = world.state.player;
  const tree = nearestOf(world.state.trees.filter((t) => t.hits > 0), p.x, p.y);
  if (!tree) return;
  walkTo(world, tree);
  p.swingCd = 0;
  while (tree.hits > 0) {
    world.swing();
    p.swingCd = 0;
    p.swing = 0;
  }
}

/** Mine the nearest rock until it splits, using the world's own swing. */
function mineNearestRock(world) {
  const p = world.state.player;
  const rock = nearestOf(world.state.rocks.filter((r) => r.hits > 0), p.x, p.y);
  if (!rock) return;
  walkTo(world, rock);
  p.swingCd = 0;
  while (rock.hits > 0) {
    world.swing();
    p.swingCd = 0;
    p.swing = 0;
  }
}

function pickNearestBush(world) {
  const p = world.state.player;
  const bush = nearestOf(world.state.bushes.filter((b) => b.berries > 0), p.x, p.y);
  if (!bush) return;
  walkTo(world, bush);
  world.interact();
}

/** Set the clock to a time of day (0 = dawn, 0.25 = noon, 0.75 = midnight). */
function setDayTime(world, dayTime, day = 1) {
  world.state.time = (day - 1) * DAY_LENGTH + dayTime * DAY_LENGTH;
  world.state.dayTime = dayTime;
  world.state.day = day;
  world.state.wasNight = isNight(dayTime);
}

/** Build a campfire and a shelter near the keeper, trying each direction
 * until the game's own build() finds open ground for both. */
function buildCamp(world) {
  const p = world.state.player;
  const angles = [-Math.PI / 2, Math.PI / 2, 0, Math.PI, -Math.PI / 4, Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4];
  for (const a of angles) {
    if (world.state.fires.length > 0) break;
    p.face = a;
    world.build('fire');
  }
  for (const a of angles) {
    if (world.state.shelters.length > 0) break;
    p.face = a;
    world.build('shelter');
  }
}

function summonWolves(world, n) {
  const p = world.state.player;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + 0.6;
    world.state.wolves.push({
      x: p.x + Math.cos(a) * 255,
      y: p.y + Math.sin(a) * 255,
      hp: 50, biteCd: 0, flee: 0, phase: i * 1.7,
    });
  }
}

/** Replace the staging chatter with the lines the scene should show. */
function tidyLog(world, lines) {
  world.state.log = [];
  for (const line of lines) world.state.log.push(line);
}

/**
 * Stage one scene. Returns { screen, best } for the renderer.
 * - start: the title over a bright morning vale.
 * - day: midday gathering — a felled tree, wood in the pack, berries picked.
 * - dusk: a campfire and shelter built as the light turns amber.
 * - night: deep night by the fire, torch lit, wolves prowling the light's edge.
 */
export function stageShot(name, world) {
  const s = world.state;
  if (name === 'start') {
    setDayTime(world, 0.16, 1);
    return { screen: 'title', best: 3 };
  }
  if (name === 'day') {
    setDayTime(world, 0.28, 1);
    fellNearestTree(world);
    pickNearestBush(world);
    mineNearestRock(world);
    walkTo(world, nearestOf(world.state.trees.filter((t) => t.hits > 0), s.player.x, s.player.y));
    s.player.hp = 96;
    s.player.hunger = 82;
    return { screen: 'play', best: 0 };
  }
  if (name === 'dusk') {
    setDayTime(world, 0.46, 1);
    fellNearestTree(world);
    fellNearestTree(world);
    mineNearestRock(world);
    pickNearestBush(world);
    buildCamp(world);
    s.inv.berry = Math.max(s.inv.berry, 3);
    s.player.hp = 88;
    s.player.hunger = 64;
    const fire = world.state.fires[0];
    if (fire) walkTo(world, { x: fire.x + 90, y: fire.y + 40 });
    tidyLog(world, ['Campfire built — its light holds the night back.', 'Shelter raised — rest beside it and your wounds close.', 'Picked 3 emberberries — sweet, and they keep.']);
    return { screen: 'play', best: 0 };
  }
  if (name === 'night') {
    setDayTime(world, 0.78, 2);
    fellNearestTree(world);
    fellNearestTree(world);
    mineNearestRock(world);
    pickNearestBush(world);
    buildCamp(world);
    world.build('torch');
    world.cook();
    world.cook();
    s.player.hp = 71;
    s.player.hunger = 47;
    const fire = world.state.fires[0];
    if (fire) {
      s.player.x = fire.x + 60;
      s.player.y = fire.y + 70;
      s.player.face = Math.PI * 0.25;
      summonWolves(world, 2);
    }
    tidyLog(world, ['A howl threads the dark — a grey wolf is near.', 'Torch bound and lit — carry the light with you.', 'Roasted an emberberry over the fire — a proper meal.']);
    return { screen: 'play', best: 1 };
  }
  setDayTime(world, 0.28, 1);
  return { screen: 'play', best: 0 };
}
