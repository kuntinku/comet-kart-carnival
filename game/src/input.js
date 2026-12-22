// Keyboard + mouse + touch input. Arrows/WASD drive, Shift drifts,
// Space (or E / click) fires the item, P pauses, M mutes.

export const keys = { up: false, down: false, left: false, right: false, drift: false, item: false };
let itemQueued = false;
export const pointer = { x: 0, y: 0, down: false, clicked: false };

const MAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift', KeyK: 'drift',
  Space: 'item', KeyE: 'item', KeyJ: 'item',
};

export function initInput(canvas, onKey) {
  window.addEventListener('keydown', (e) => {
    const action = MAP[e.code];
    if (action) {
      if (action === 'item' && !keys.item) itemQueued = true;
      keys[action] = true;
      e.preventDefault();
    }
    if (onKey) onKey(e.code);
  });
  window.addEventListener('keyup', (e) => {
    const action = MAP[e.code];
    if (action) { keys[action] = false; e.preventDefault(); }
  });
  const setPointer = (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = (e.clientX - r.left) * (canvas.width / r.width);
    pointer.y = (e.clientY - r.top) * (canvas.height / r.height);
  };
  canvas.addEventListener('pointermove', setPointer);
  canvas.addEventListener('pointerdown', (e) => { setPointer(e); pointer.down = true; pointer.clicked = true; });
  window.addEventListener('pointerup', () => { pointer.down = false; });
}

export function consumeItemPress() {
  const was = itemQueued;
  itemQueued = false;
  return was;
}

export function consumeClick() {
  const was = pointer.clicked;
  pointer.clicked = false;
  return was;
}
