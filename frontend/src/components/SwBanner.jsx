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
      className="toast-offset fixed inset-x-0 z-30 px-4 flex justify-center pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {state.waiting ? (
        <div className="pointer-events-auto animate-toast-in flex items-center gap-2.5 rounded-xl bg-ink-800 border border-accent/40 shadow-2xl shadow-black/60 pl-3.5 pr-1.5 py-2 text-sm text-white">
          <span className="font-medium">Update available</span>
          <span className="text-ink-400" aria-hidden="true">—</span>
          <button
            type="button"
            onClick={() => applyUpdate(state.waiting)}
            className="h-7 px-2.5 rounded-lg bg-accent text-ink-950 font-bold text-xs hover:brightness-110 transition"
          >
            Reload
          </button>
          <button
            type="button"
            onClick={dismissUpdate}
            aria-label="Dismiss update notification"
            className="w-7 h-7 grid place-items-center rounded-lg text-ink-400 hover:text-white hover:bg-ink-700 transition"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="pointer-events-auto animate-toast-in flex items-center gap-2 rounded-xl bg-ink-800 border border-ink-600 shadow-2xl shadow-black/60 pl-3.5 pr-1.5 py-2 text-sm text-ink-200">
          <span className="w-2 h-2 rounded-full bg-accent shrink-0" aria-hidden="true" />
          <span>Ready to work offline</span>
          <button
            type="button"
            onClick={dismissReady}
            aria-label="Dismiss offline notification"
            className="w-7 h-7 grid place-items-center rounded-lg text-ink-400 hover:text-white hover:bg-ink-700 transition"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
