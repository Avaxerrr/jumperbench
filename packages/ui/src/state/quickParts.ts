import type { BoardSpec, SavedLibraryItem } from "@jumperbench/core";

type Preferences = { recent: string[]; favorites: string[] };
const storageKey = "jumperbench.quickParts.v1";
let memory: Preferences = { recent: [], favorites: [] };

export function quickPreferences(): Preferences {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (!data) return memory;
    const valid = (value: unknown): string[] => Array.isArray(value)
      ? [...new Set(value.filter(item => typeof item === "string"))] : [];
    return { recent: valid(data.recent).slice(0, 8), favorites: valid(data.favorites) };
  } catch { return memory; }
}

export function saveQuickPreferences(prefs: Preferences) {
  memory = prefs;
  try { localStorage.setItem(storageKey, JSON.stringify(prefs)); } catch { /* Restricted embedded storage */ }
  return prefs;
}

// Only remember catalog/library identifiers, never a copy of a custom circuit or part.
export function rememberPart(spec: Omit<BoardSpec, "id">, library: SavedLibraryItem[]) {
  const saved = library.find(item => item.spec === spec);
  const key = saved ? "lib:" + saved.id : spec.catalogId ? "cmp:" + spec.catalogId : null;
  if (!key) return;
  const prefs = quickPreferences();
  saveQuickPreferences({ ...prefs, recent: [key, ...prefs.recent.filter(id => id !== key)].slice(0, 8) });
}
