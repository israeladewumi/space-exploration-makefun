// Keyboard and mouse: held keys for thrust, boost, brake and survey; edge
// presses for scan, map cycling and overlays; mouse aim and plot clicks.
// Listeners attach only when createInput runs, so importing stays DOM-free.
import { CANVAS_HEIGHT, CANVAS_WIDTH } from './config.js';

export function createInput(canvas) {
  const input = {
    held: new Set(),
    pressed: new Set(),
    mouse: { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT / 2, down: false },
    clicks: [],
  };
  const preventCodes = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  window.addEventListener('keydown', (event) => {
    if (preventCodes.has(event.code)) event.preventDefault();
    if (!event.repeat) input.pressed.add(event.code);
    input.held.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    input.held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.held.clear();
  });
  const toCanvasPoint = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * CANVAS_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
    };
  };
  canvas.addEventListener('mousemove', (event) => {
    const point = toCanvasPoint(event);
    input.mouse.x = point.x;
    input.mouse.y = point.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = toCanvasPoint(event);
    input.mouse.x = point.x;
    input.mouse.y = point.y;
    input.mouse.down = true;
    input.clicks.push(point);
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
  });
  return input;
}

export function readThrustKeys(input) {
  let x = 0;
  let y = 0;
  if (input.held.has('KeyA') || input.held.has('ArrowLeft')) x -= 1;
  if (input.held.has('KeyD') || input.held.has('ArrowRight')) x += 1;
  if (input.held.has('KeyW') || input.held.has('ArrowUp')) y -= 1;
  if (input.held.has('KeyS') || input.held.has('ArrowDown')) y += 1;
  return { x, y };
}

export function isHeld(input, code) {
  return input.held.has(code);
}

export function consumePressed(input, code) {
  if (!input.pressed.has(code)) return false;
  input.pressed.delete(code);
  return true;
}

export function clearPressed(input) {
  input.pressed.clear();
}

export function aimPointFromMouse(input, camera) {
  return {
    screenX: input.mouse.x,
    screenY: input.mouse.y,
    worldX: camera.x + (input.mouse.x - camera.viewX - camera.viewW / 2),
    worldY: camera.y + (input.mouse.y - camera.viewY - camera.viewH / 2),
  };
}

export function consumePlotClick(input) {
  if (input.clicks.length === 0) return null;
  return input.clicks.shift();
}

export function clearClicks(input) {
  input.clicks.length = 0;
}
