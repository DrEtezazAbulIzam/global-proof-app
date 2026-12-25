import { useEffect, useRef } from 'react';
import { isEmbedded } from './api';

/**
 * The Back button, one way everywhere: the Android back button (or gesture) and the browser's Back.
 *
 * Back first closes the top-most open thing, then steps back one screen:
 *  - overlays: every MUI Dialog, Drawer, Menu, Popover and Select list. They are found by themselves (each one is a
 *    `.MuiModal-root` added to <body>), so no dialog needs its own code; back closes one as Escape does (its onClose).
 *    A dialog that does not close on Escape (a required choice) stays open.
 *  - screen steps inside a route that are React state, not the address (review → report, a chosen file on Home, a
 *    running check): registered with `useBackStep`; always below the overlays.
 *  - routes (#/history, #/account…) are ordinary history entries.
 *
 * History holds at most one extra entry, the "trap" (same address, state { gpTrap }), while anything is open.
 * Leaving it with Back closes the top-most layer; the trap comes back if more layers are open. When the last layer
 * closes by itself (a button), the trap is taken away with history.back(), so Back never needs a dead press and
 * no entries pile up. Forward onto a trap with nothing open steps straight back off it (nothing to reopen).
 */

interface Layer {
  kind: 'screen' | 'overlay';
  onBack: () => void;
  /** stays after Back (e.g. a running check: Back asks first, the screen stays) */
  keep?: boolean;
  el?: Element;
}

const stack: Layer[] = [];
const enabled = typeof window !== 'undefined' && !isEmbedded(); // inside the dashboard's frame the parent owns history
let pending = false; // our own history.back() is on its way
let wasTrap = false;
let trapHref = '';
let settleUntil = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

const isTrap = (s: unknown) => !!(s && typeof s === 'object' && (s as { gpTrap?: boolean }).gpTrap);

/** Bring history in line with the stack: a trap while anything is open, none otherwise. */
function sync() {
  if (!enabled || pending) return;
  const want = stack.length > 0;
  const onTrap = isTrap(history.state);
  if (want && !onTrap) {
    history.pushState({ ...(history.state ?? {}), gpTrap: true }, '');
    wasTrap = true; trapHref = location.href;
  } else if (!want && onTrap) {
    // just after a route change the new screen may still be registering its steps: give it a moment
    const wait = settleUntil - Date.now();
    if (wait > 0) { later(wait); return; }
    pending = true;
    history.back();
  }
}

function later(ms = 0) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; sync(); }, ms);
}

/** The person went back: the top-most layer closes (or, if it stays, does its own back step). */
function popTop() {
  const top = stack[stack.length - 1];
  if (!top) return;
  if (!top.keep) stack.pop();
  top.onBack();
}

function onHistory() {
  const nowTrap = isTrap(history.state);
  if (pending) { pending = false; wasTrap = nowTrap; later(); return; }
  // off the trap onto the entry below it (same address): Back
  const back = wasTrap && !nowTrap && location.href === trapHref;
  wasTrap = nowTrap;
  if (back) popTop();
  settleUntil = Date.now() + 150;
  later();
}

/** Every MUI modal (Dialog, Drawer, Menu, Popover, Select list) is a direct child of <body>. */
const isModal = (n: Node): n is Element => n instanceof Element && n.classList.contains('MuiModal-root') && !n.classList.contains('MuiModal-hidden');

function addOverlay(el: Element) {
  if (stack.some((x) => x.el === el)) return;
  const layer: Layer = {
    kind: 'overlay', el,
    onBack: () => {
      // as Escape: MUI calls the dialog's own onClose
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      // a required choice that does not close on Escape: still open after its transition, so it is back on the stack
      setTimeout(() => { if (el.isConnected && isModal(el)) { addOverlay(el); sync(); } }, 450);
    },
  };
  stack.push(layer);
}

function removeEl(el: Element) {
  const i = stack.findIndex((x) => x.el === el);
  if (i >= 0) stack.splice(i, 1);
}

if (enabled) {
  wasTrap = isTrap(history.state);
  if (wasTrap) trapHref = location.href;
  window.addEventListener('popstate', onHistory);
  window.addEventListener('hashchange', onHistory);
  new MutationObserver((records) => {
    let changed = false;
    for (const r of records) {
      r.addedNodes.forEach((n) => { if (isModal(n)) { addOverlay(n); changed = true; } });
      r.removedNodes.forEach((n) => { if (n instanceof Element) { removeEl(n); changed = true; } });
    }
    if (changed) later();
  }).observe(document.body, { childList: true });
  // a reload on a trap entry: nothing is open any more
  later(300);
}

/**
 * A screen step that Back undoes while `active` (e.g. the report → back to the review).
 * `onBack` should end the step (make `active` false); with `keep`, the step stays and `onBack` runs on every Back
 * (e.g. a running check asks whether to stop).
 */
export function useBackStep(active: boolean, onBack: () => void, opts?: { keep?: boolean }) {
  const cb = useRef(onBack);
  cb.current = onBack;
  const keep = !!opts?.keep;
  useEffect(() => {
    if (!active || !enabled) return;
    const layer: Layer = { kind: 'screen', keep, onBack: () => cb.current() };
    // screen steps sit below every overlay: an open dialog always closes first
    const firstOverlay = stack.findIndex((x) => x.kind === 'overlay');
    stack.splice(firstOverlay < 0 ? stack.length : firstOverlay, 0, layer);
    later();
    return () => { const i = stack.indexOf(layer); if (i >= 0) stack.splice(i, 1); later(); };
  }, [active, keep]);
}

/** Anything open (a dialog, a menu or a screen step) that Back would close first. */
export const backOpen = () => stack.length > 0;

/**
 * Android's back button (or gesture). Capacitor otherwise goes back in the web view, or leaves the app.
 * `atHome`: the first screen with nothing open; there the first Back shows `hint`, a second one within 2 s exits.
 */
export function useHardwareBack(atHome: () => boolean, hint: () => void) {
  const home = useRef(atHome);
  home.current = atHome;
  const tell = useRef(hint);
  tell.current = hint;
  useEffect(() => {
    if (!import.meta.env.VITE_NATIVE) return;
    let off: (() => void) | null = null;
    let stop = false;
    let lastBack = 0;
    (async () => {
      try {
        const { App } = await import('@capacitor/app');
        const h = await App.addListener('backButton', ({ canGoBack }) => {
          if (stack.length) {
            // on the trap: Back takes it away and the layer closes there (as in a browser); otherwise at once
            if (isTrap(history.state) && !pending) history.back();
            else { popTop(); later(); }
            return;
          }
          if (home.current()) {
            if (Date.now() - lastBack < 2000) { App.exitApp(); return; }
            lastBack = Date.now();
            tell.current();
            return;
          }
          // another route: the previous screen (the first screen if the app was opened on this one)
          if (canGoBack) history.back();
          else location.replace('#/');
        });
        if (stop) h.remove(); else off = () => h.remove();
      } catch { /* the plugin is missing (an older app): Capacitor's own back */ }
    })();
    return () => { stop = true; off?.(); };
  }, []);
}
