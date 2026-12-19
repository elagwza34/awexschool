"use client";

import { useState, useSyncExternalStore, type ChangeEvent } from "react";

const screens = ["login", "register", "teacher", "reset"] as const;
export type DraftScreen = typeof screens[number];
const prefix = "awex:auth-draft:";
const lifetime = 30 * 60 * 1000;
const cleanup = new Map<DraftScreen, number>();
type Field = "email" | "name" | "phone" | "kind";

function scheduleCleanup(screen: DraftScreen, expires: number) {
  window.clearTimeout(cleanup.get(screen));
  const remaining = expires - Date.now();
  if (!(remaining > 0 && remaining <= lifetime)) {
    sessionStorage.removeItem(prefix + screen);
    cleanup.delete(screen);
    return;
  }
  cleanup.set(screen, window.setTimeout(() => {
    try { sessionStorage.removeItem(prefix + screen); } catch { /* Storage disabled. */ }
    cleanup.delete(screen);
  }, remaining));
}

function read(screen: DraftScreen): Partial<Record<Field, string>> {
  const key = prefix + screen;
  try {
    const stored = sessionStorage.getItem(key);
    if (stored) {
      const draft = JSON.parse(stored);
      if (draft.expires > Date.now() && draft.values) return draft.values;
    }
  } catch { /* Storage may be disabled. */ }
  return {};
}

function subscribe(update: () => void) {
  window.addEventListener("pageshow", update);
  return () => window.removeEventListener("pageshow", update);
}

export function maintainAuthDrafts(signedIn: boolean) {
  try {
    for (const screen of screens) {
      const raw = sessionStorage.getItem(prefix + screen);
      if (!raw) continue;
      let expires = 0;
      try { expires = JSON.parse(raw).expires; } catch { /* Discard malformed drafts. */ }
      scheduleCleanup(screen, signedIn ? 0 : expires);
    }
  } catch { /* Storage may be disabled. */ }
}

// Only explicitly bound contact fields participate. Never serialize the form.
export function useAuthField(screen: DraftScreen, field: Field) {
  const [edited, setValue] = useState<string>();
  const restored = useSyncExternalStore(subscribe, () => {
    const saved = read(screen)[field];
    return typeof saved === "string" ? saved : "";
  }, () => "");

  function onChange(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const next = event.currentTarget.value;
    setValue(next);
    try {
      const values = { ...read(screen), [field]: next };
      const expires = Date.now() + lifetime;
      sessionStorage.setItem(prefix + screen, JSON.stringify({ values, expires }));
      scheduleCleanup(screen, expires);
    } catch { /* Keep the in-memory value when storage is unavailable. */ }
  }
  return { value: edited ?? restored, onChange };
}
