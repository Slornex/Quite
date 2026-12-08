/**
 * Shared Escape stack — the app's single "back" control.
 *
 * Every dismissible layer (menus, popovers, dialogs, the map, settings)
 * registers a handler while it is open. A single global keydown listener in
 * App dispatches Escape to the topmost (most recently opened) consumer, so
 * only one layer reacts per press. When nothing claims the key, App treats
 * Escape as "back".
 *
 * Handler contract: return `false` to decline (the next handler down the
 * stack gets a shot); return anything else — including nothing — to claim
 * the key, even when the handler deliberately does nothing (e.g. focus is
 * inside a text field that owns its own Escape).
 */

export type EscapeHandler = (e: KeyboardEvent) => boolean | void;

interface EscapeEntry {
  id: number;
  handler: EscapeHandler;
}

const stack: EscapeEntry[] = [];
let nextId = 1;

/** Register an Escape consumer; returns an unregister function. */
export function pushEscape(handler: EscapeHandler): () => void {
  const id = nextId++;
  stack.push({ id, handler });
  return () => {
    const i = stack.findIndex((s) => s.id === id);
    if (i !== -1) stack.splice(i, 1);
  };
}

/**
 * Dispatch Escape to consumers top-down. Returns true when a handler
 * claimed the key (handled it or explicitly declined to act).
 */
export function runEscape(e: KeyboardEvent): boolean {
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i].handler(e) !== false) return true;
  }
  return false;
}
