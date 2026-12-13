import { useSyncExternalStore } from "react";

/** The device's calendar day. `iso` is that local date as `YYYY-MM-DD`. */
export interface LocalDay {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly iso: string;
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function readLocalDay(): LocalDay {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  return { year, month, day, iso: `${year}-${pad(month)}-${pad(day)}` };
}

let current = readLocalDay();
const subscribers = new Set<() => void>();
let timer: number | undefined;

function subscribe(listener: () => void) {
  subscribers.add(listener);
  // One shared minute timer re-reads the clock, so every dial rolls over at midnight.
  timer ??= window.setInterval(() => {
    const next = readLocalDay();
    if (next.iso === current.iso) return;
    current = next;
    for (const notify of subscribers) notify();
  }, 60_000);
  return () => {
    subscribers.delete(listener);
    if (subscribers.size === 0) {
      window.clearInterval(timer);
      timer = undefined;
    }
  };
}

/**
 * The device's calendar day, shared by every reader.
 *
 * It re-renders only when the local date changes. Public views such as Home and
 * the rail show this device date; Habits never uses it and always shows the
 * owner date that the API supplies.
 */
export function useLocalDay(): LocalDay {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => current,
  );
}
