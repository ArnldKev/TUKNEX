'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { Type } from 'lucide-react';
import './nexi-reading.css';

const preferenceKey = 'tuknex.nexi.text-size';
const preferenceEvent = 'tuknex:nexi-text-size';
let temporaryPreference: boolean | undefined;

function readPreference() {
  if (temporaryPreference !== undefined) return temporaryPreference;
  try { return window.localStorage.getItem(preferenceKey) === 'large'; }
  catch { return false; }
}

function subscribe(update: () => void) {
  window.addEventListener('storage', update);
  window.addEventListener(preferenceEvent, update);
  return () => {
    window.removeEventListener('storage', update);
    window.removeEventListener(preferenceEvent, update);
  };
}

export function NexiTextSize() {
  const large = useSyncExternalStore(subscribe, readPreference, () => false);

  useEffect(() => {
    document.documentElement.toggleAttribute('data-nexi-large-text', large);
  }, [large]);

  function toggle() {
    const next = !large;
    try {
      window.localStorage.setItem(preferenceKey, next ? 'large' : 'normal');
      temporaryPreference = undefined;
    } catch { temporaryPreference = next; }
    window.dispatchEvent(new Event(preferenceEvent));
  }

  return <button className="nexi-text-size" type="button" aria-pressed={large} onClick={toggle}>
    <Type size={19} aria-hidden="true"/> Letra grande
  </button>;
}
