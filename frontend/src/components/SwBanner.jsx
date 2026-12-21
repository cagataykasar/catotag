import React, { useEffect, useState } from "react";
import { XIcon } from "./Icons";
import { applyUpdate } from "../serviceWorkerRegistration";

const READY_TIMEOUT_MS = 5000;

let swState = { waiting: null, ready: false };
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn({ ...swState }));

export function notifySwUpdate(registration) {
  swState = { waiting: registration, ready: false };
  emit();
}

export function notifySwReady() {
  swState = { ...swState, ready: true };
  emit();
}

export default function SwBanner() {
  const [state, setState] = useState(() => ({ ...swState }));

  useEffect(() => {
    listeners.add(setState);
    return () => {
      listeners.delete(setState);
    };
  }, []);

  useEffect(() => {
    if (!state.ready || state.waiting) return;
    const timer = setTimeout(() => {
      swState = { ...swState, ready: false };
      emit();
    }, READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [state.ready, state.waiting]);

  if (!state.waiting && !state.ready) return null;

  const dismissUpdate = () => {
    swState = { ...swState, waiting: null };
    emit();
  };

  const dismissReady = () => {
    swState = { ...swState, ready: false };
    emit();
  };

  return (
    <div
      className="fixed inset-x-0 z-30 bottom-[calc(68px+env(safe-area-inset-bottom))] md:bottom-0 bg-ink-900 border-t border-ink-700 motion-safe:animate-toast-in"
      role="status"
      aria-live="polite"
    >
      {state.waiting ? (
        <div className="max-w-5xl mx-auto px-4 min-h-[44px] flex items-center justify-between gap-3 text-sm">
          <span className="font-medium text-fg">Update available</span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => applyUpdate(state.waiting)}
              className="h-11 px-3 rounded font-display font-bold text-sm uppercase tracking-[0.08em] text-accent-text hover:bg-ink-800 transition"
            >
              Reload
            </button>
            <button
              type="button"
              onClick={dismissUpdate}
              aria-label="Dismiss update notification"
              className="w-11 h-11 -mr-2 grid place-items-center rounded text-ink-400 hover:text-fg hover:bg-ink-800 transition"
            >
              <XIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="max-w-5xl mx-auto px-4 min-h-[44px] flex items-center justify-between gap-3 text-sm text-ink-200">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-accent-text shrink-0" aria-hidden="true" />
            <span>Ready to work offline</span>
          </div>
          <button
            type="button"
            onClick={dismissReady}
            aria-label="Dismiss offline notification"
            className="w-11 h-11 -mr-2 grid place-items-center rounded text-ink-400 hover:text-fg hover:bg-ink-800 transition"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
