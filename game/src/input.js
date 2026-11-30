// Emberfall Vale — input. Keyboard movement, one-shot action keys and the
// mouse: the world asks this module what the player is doing each frame,
// never the DOM directly.
export const ACTION_NONE = 0;

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export function createInput(canvas) {
  const held = new Set();
  const queue = [];
  let mouse = { x: 0, y: 0, down: false, clicked: false };
  let paused = false;

  function onKeyDown(e) {
    if (e.repeat) return;
    const dir = KEYMAP[e.code];
    if (dir) {
      held.add(dir);
      e.preventDefault();
      return;
    }
    const action = {
      Space: 'swing', KeyE: 'interact', KeyF: 'eat', KeyC: 'cook',
      Digit1: 'buildFire', Digit2: 'buildShelter', Digit3: 'buildTorch',
      KeyT: 'toggleTorch', KeyP: 'pause', Escape: 'pause', KeyM: 'mute',
      Enter: 'confirm',
    }[e.code];
    if (action) {
      queue.push(action);
      e.preventDefault();
    }
  }
  function onKeyUp(e) {
    const dir = KEYMAP[e.code];
    if (dir) held.delete(dir);
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  }
  function onMouseDown(e) {
    onMouseMove(e);
    mouse.down = true;
    mouse.clicked = true;
  }
  function onMouseUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    /** Movement vector for this frame, from held keys. */
    direction() {
      let x = 0;
      let y = 0;
      if (held.has('left')) x -= 1;
      if (held.has('right')) x += 1;
      if (held.has('up')) y -= 1;
      if (held.has('down')) y += 1;
      return { x, y };
    },
    /** One-shot actions queued since the last frame, as a flags object. */
    takeActions() {
      const actions = { swing: false, interact: false, eat: false, cook: false, buildFire: false, buildShelter: false, buildTorch: false, toggleTorch: false, pause: false, mute: false, confirm: false };
      while (queue.length > 0) {
        const a = queue.shift();
        if (a === 'pause') paused = !paused;
        else if (a in actions) actions[a] = true;
      }
      if (mouse.clicked) {
        actions.swing = true;
        mouse.clicked = false;
      }
      actions.paused = paused;
      return actions;
    },
    mouse() {
      return mouse;
    },
    setPaused(value) {
      paused = value;
    },
    isPaused() {
      return paused;
    },
  };
}
