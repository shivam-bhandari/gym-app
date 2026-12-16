import { useSyncExternalStore } from 'react';
import { createInitialState } from './logic';
import type { AppState } from './types';
import { parseState } from './validate';

const KEY = 'gym-app-state';

// ---------- Store: every change is written to localStorage immediately ----------

function load(): AppState {
  const raw = localStorage.getItem(KEY);
  if (!raw) return createInitialState();
  try {
    return parseState(JSON.parse(raw));
  } catch {
    // Keep unreadable data instead of overwriting it, so it can still be recovered.
    localStorage.setItem(`${KEY}-unreadable-${Date.now()}`, raw);
    return createInitialState();
  }
}

let state: AppState = load();
const listeners = new Set<() => void>();

export function getState(): AppState {
  return state;
}

export function update(change: (s: AppState) => AppState): void {
  const next = change(state);
  if (next === state) return;
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Could not save', err);
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState);
}
