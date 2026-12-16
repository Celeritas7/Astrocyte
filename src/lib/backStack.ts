import { useEffect, useRef } from 'react';

// Overlays (flag, challenge sheet, print preview) each own one history entry, so the phone's
// Back button closes the topmost one instead of leaving the app. The URL never changes.
const DEPTH = 'astrocyteLayer';
type Layer = { close: () => void };
const layers: Layer[] = [];
let travelling = false;
let listening = false;

const depth = () => Number(window.history.state?.[DEPTH] ?? 0);

/** Make the number of marker entries match the number of open layers. */
function sync() {
  if (travelling) return; // history.go() is async; popstate calls sync() again
  const now = depth();
  if (now > layers.length) {
    travelling = true;
    window.history.go(layers.length - now);
  } else {
    for (let d = now + 1; d <= layers.length; d++) window.history.pushState({ ...window.history.state, [DEPTH]: d }, '');
  }
}

function onPopState() {
  if (travelling) travelling = false;
  else while (layers.length > depth()) layers.pop()!.close();
  sync(); // also steps back off a stale marker reached with Forward
}

export function useBackLayer(open: boolean, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    if (!listening) { window.addEventListener('popstate', onPopState); listening = true; }
    if (!open) { sync(); return; } // clears a marker left behind by a reload
    const layer: Layer = { close: () => close.current() };
    layers.push(layer);
    sync();
    return () => {
      const i = layers.indexOf(layer);
      if (i >= 0) { layers.splice(i, 1); sync(); } // closed by its own button, not by Back
    };
  }, [open]);
}
