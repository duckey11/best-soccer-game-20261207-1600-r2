// Keyboard + mouse input. Arrows/WASD move, Space passes, Shift shoots,
// S sprints, C triggers Surge, mouse click passes toward the click or
// shoots when the goal is clicked. No network, no listeners outside the game.
export function makeInput() {
  return {
    keys: new Set(),
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },
    pressed: new Set(), // keys pressed since the last frame (edge-triggered)
    canvasRect: null,
  };
}

export function bindInput(input, canvas, onKey) {
  window.addEventListener('keydown', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!input.keys.has(k)) input.pressed.add(k);
    input.keys.add(k);
    if (onKey) onKey(k);
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    input.keys.delete(k);
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.clickX = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.clickY = (e.clientY - r.top) * (canvas.height / r.height);
    input.mouse.clicked = true;
  });
  window.addEventListener('blur', () => input.keys.clear());
}

export function inputEndFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}

// Movement vector from held keys: [dx, dy] normalised, or null.
export function moveVector(input) {
  let dx = 0;
  let dy = 0;
  if (input.keys.has('ArrowLeft') || input.keys.has('a')) dx -= 1;
  if (input.keys.has('ArrowRight') || input.keys.has('d')) dx += 1;
  if (input.keys.has('ArrowUp') || input.keys.has('w')) dy -= 1;
  if (input.keys.has('ArrowDown') || input.keys.has('s')) dy += 1;
  if (dx === 0 && dy === 0) return null;
  const len = Math.hypot(dx, dy);
  return [dx / len, dy / len];
}

export function inputSprinting(input) {
  return input.keys.has('s') && (input.keys.has('ArrowUp') || input.keys.has('ArrowDown') || input.keys.has('ArrowLeft') || input.keys.has('ArrowRight') || input.keys.has('w') || input.keys.has('a') || input.keys.has('d'));
}

export function inputPassPressed(input) {
  return input.pressed.has(' ');
}

export function inputShootPressed(input) {
  return input.pressed.has('Shift');
}

export function inputSurgePressed(input) {
  return input.pressed.has('c');
}
