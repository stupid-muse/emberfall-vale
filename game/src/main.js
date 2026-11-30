// Emberfall Vale — boot and the one loop. Input is read every frame, the
// world advances in fixed 1/60 s steps, and the renderer paints what is
// there. The game moves between title, play, paused and game over.
//
// ?seed=N fixes the vale. ?shot=start|day|dusk|night (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, DAY_LENGTH, STEP, WORLD_H, WORLD_W } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUILD, EVENT_CHOP, EVENT_COOK, EVENT_DAWN, EVENT_DUSK, EVENT_EAT, EVENT_HURT, EVENT_OVER, EVENT_PICKUP, EVENT_WOLF_DOWN } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
window.__world = world; // play-test / screenshot handle (read-only use)

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score lasts this visit only.
  }
}

function sizeCanvas() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.resize(w, h);
  return { w, h };
}

function runShot(name) {
  const scene = stageShot(name, world);
  const { w, h } = sizeCanvas();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, w, h, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let view = sizeCanvas();
  window.addEventListener('resize', () => { view = sizeCanvas(); });

  // A handle for automated play-testing: the world, the screen, a starter.
  window.__game = {
    world,
    get screen() { return screen; },
    start() { startGame(); },
  };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather by day — the wolves come at night.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const days = world.state.day - 1;
    if (days > best) {
      best = days;
      saveBest(best);
    }
    audio.gameOver();
    announce(`Game over. You survived ${days} days. Best ${best}.`);
  }

  function playSound(events) {
    if (events & EVENT_CHOP) audio.chop();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_COOK) audio.cook();
    if (events & EVENT_HURT) audio.hurt();
    if (events & EVENT_WOLF_DOWN) audio.wolfDown();
    if (events & EVENT_DAWN) audio.dawn();
    if (events & EVENT_DUSK) { audio.dusk(); audio.howl(); }
  }

  /** One fixed step. `actions` was taken once by the frame loop. */
  function step(actions) {
    if (screen === SCREEN_TITLE) {
      // The vale idles behind the title: daylight drifts, nothing else moves.
      world.state.time += STEP;
      world.state.dayTime = (world.state.time / DAY_LENGTH) % 1;
      world.state.day = Math.floor(world.state.time / DAY_LENGTH) + 1;
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, input.direction(), actions);
    playSound(events);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HURT) announce('A wolf bit you — keep it off with the hatchet!');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    if (actions.mute) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    // Space (or a click) is the hatchet in play — and the "begin" key on the
    // title, pause and game-over screens.
    const confirm = actions.confirm || actions.swing;
    if (confirm && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      audio.unlock();
      startGame();
    } else if (confirm && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (actions.pause) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      // One-shot actions (a key press, a click) fire on the first step only;
      // held movement keys still steer every step.
      const once = { swing: false, interact: false, eat: false, cook: false, buildFire: false, buildShelter: false, buildTorch: false, toggleTorch: false };
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? actions : { ...actions, ...once });
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    // Mouse aim: the keeper faces the cursor, through the same camera the
    // renderer uses.
    const m = input.mouse();
    if (screen === SCREEN_PLAY) {
      const p = world.state.player;
      const camX = clamp(p.x - view.w / 2, 0, WORLD_W - view.w);
      const camY = clamp(p.y - view.h / 2, 0, WORLD_H - view.h);
      const wx = m.x + camX;
      const wy = m.y + camY;
      if (Math.hypot(wx - p.x, wy - p.y) > 30) p.face = Math.atan2(wy - p.y, wx - p.x);
    }
    renderer.draw(world.state, screen, view.w, view.h, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfall Vale. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
