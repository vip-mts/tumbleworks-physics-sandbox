// Tumbleworks — input.js
// Mouse and keyboard: where the pointer is, what is selected, what a click
// does in build mode vs run mode, and the action queue the main loop reads.
// Buttons live in the toolbar (their geometry comes from config.js), the rest
// of the canvas is the build yard. No input ever reaches the physics directly;
// it goes through the callbacks the game wires up in main.js.

import { GRID, PARTS, PART_BY_KEY, TOOLBAR_H, VIEW, toolbarLayout } from './config.js';
import { bodyAt } from './world.js';

export const ACTION_NONE = 0;
export const ACTION_CONFIRM = 1;
export const ACTION_RUN = 2;
export const ACTION_NEXT_LEVEL = 4;
export const ACTION_ROTATE = 8;
export const ACTION_CLEAR = 16;
export const ACTION_DELETE_HOVER = 32;

export function createInput(canvas, hooks) {
  const layout = toolbarLayout();
  const state = {
    mouseX: VIEW.width / 2,
    mouseY: 300,
    mouseIn: false,
    ghostAngle: 0,
    actions: ACTION_NONE,
    dragging: null,
    dragOffsetX: 0,
    dragOffsetY: 0,
  };

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  function hitToolbar(x, y) {
    if (y > TOOLBAR_H) return null;
    for (const tab of layout.tabs) {
      if (x >= tab.x && x <= tab.x + tab.w && y >= tab.y && y <= tab.y + tab.h) {
        return { type: 'tab', id: tab.id };
      }
    }
    for (const btn of layout.parts) {
      if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) {
        return { type: 'part', id: btn.id };
      }
    }
    const run = layout.run;
    if (x >= run.x && x <= run.x + run.w && y >= run.y && y <= run.y + run.h) {
      return { type: 'run' };
    }
    return { type: 'bar' };
  }

  function snap(v) {
    return Math.round(v / GRID) * GRID;
  }

  canvas.addEventListener('mousemove', (event) => {
    const p = toLogical(event);
    state.mouseX = p.x;
    state.mouseY = p.y;
    state.mouseIn = true;
    if (state.dragging) {
      state.dragging.dragX = p.x;
      state.dragging.dragY = p.y;
    }
    hooks.onMove?.(p.x, p.y);
  });

  canvas.addEventListener('mouseleave', () => {
    state.mouseIn = false;
    hooks.onMove?.(null, null);
  });

  canvas.addEventListener('mousedown', (event) => {
    const p = toLogical(event);
    state.mouseX = p.x;
    state.mouseY = p.y;
    hooks.onGesture?.();
    if (event.button === 2) {
      // Right-click deletes the part under the cursor.
      hooks.onDeleteAt?.(p.x, p.y);
      return;
    }
    if (event.button !== 0) return;
    const hit = hitToolbar(p.x, p.y);
    if (hit) {
      if (hit.type === 'tab') hooks.onLevel?.(hit.id);
      else if (hit.type === 'part') hooks.onSelectPart?.(hit.id);
      else if (hit.type === 'run') state.actions |= ACTION_RUN;
      return;
    }
    const body = bodyAt(hooks.world(), p.x, p.y);
    if (hooks.isTitle?.()) {
      // The first click anywhere dismisses the title screen; it places nothing.
      state.actions |= ACTION_CONFIRM;
      return;
    }
    if (hooks.isRunning?.() && body) {
      // In run mode, grab and drag the body.
      state.dragging = {
        body,
        offsetX: body.x - p.x,
        offsetY: body.y - p.y,
        dragX: p.x,
        dragY: p.y,
      };
      hooks.onDragStart?.(state.dragging);
      return;
    }
    if (!hooks.isRunning?.()) {
      // In build mode, click places the selected part.
      hooks.onPlace?.(snap(p.x), snap(p.y), state.ghostAngle);
    } else {
      state.actions |= ACTION_CONFIRM;
    }
  });

  canvas.addEventListener('mouseup', (event) => {
    if (event.button !== 0) return;
    if (state.dragging) {
      hooks.onDragEnd?.(state.dragging);
      state.dragging = null;
    }
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    hooks.onGesture?.();
    const part = PART_BY_KEY[event.key];
    if (part) {
      hooks.onSelectPart?.(part.id);
      return;
    }
    switch (event.key) {
      case ' ':
        event.preventDefault();
        state.actions |= ACTION_RUN;
        break;
      case 'r':
      case 'R':
        state.ghostAngle += event.shiftKey ? -Math.PI / 12 : Math.PI / 12;
        state.actions |= ACTION_ROTATE;
        break;
      case 'l':
      case 'L':
        state.actions |= ACTION_NEXT_LEVEL;
        break;
      case 'c':
      case 'C':
        state.actions |= ACTION_CLEAR;
        break;
      case 'Delete':
      case 'Backspace':
      case 'x':
      case 'X':
        state.actions |= ACTION_DELETE_HOVER;
        break;
      case 'Enter':
        state.actions |= ACTION_CONFIRM;
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (event) => {
    if (event.key === ' ') event.preventDefault();
  });

  return {
    state,
    /** Take and clear the queued one-shot actions. */
    takeActions() {
      const a = state.actions;
      state.actions = ACTION_NONE;
      return a;
    },
    /** The snapped ghost position for the renderer, or null off-canvas. */
    ghost() {
      if (!state.mouseIn || state.mouseY < TOOLBAR_H + 4) return null;
      return { x: snap(state.mouseX), y: snap(state.mouseY) };
    },
    ghostAngle() {
      return state.ghostAngle;
    },
    pointer() {
      return { x: state.mouseX, y: state.mouseY, inside: state.mouseIn };
    },
  };
}

/** The part buttons' labels, for the help line. */
export function partHelp() {
  return PARTS.map((p) => `${p.key} ${p.name} ${p.cost}`).join(' · ');
}
