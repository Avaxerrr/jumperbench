import {
  configureCatalogPart, getAllComponentTemplates, getCatalogOptions,
  type BoardSpec, type ComponentTemplate, type SavedLibraryItem,
} from "@jumperbench/core";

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

// Store just the preset ID and typed options. Never serialize a board, user labels or wiring.
function stockKey(spec: Omit<BoardSpec, "id">) {
  const template = getAllComponentTemplates().find(t => t.templateId === spec.catalogId);
  if (template) {
    const defaults = getCatalogOptions(template);
    const options = getCatalogOptions({ ...template, spec });
    if (options.some(field => defaults.some(item => item.key === field.key && item.value !== field.value))) {
      // Some defaults are inferred from another property (e.g. voltage from color). Preserve explicit choices.
      const values = Object.fromEntries(options.map(o => [o.key, o.value]));
      return "cfg:" + JSON.stringify([template.templateId, values]);
    }
  }
  return "cmp:" + spec.catalogId;
}

export function configuredQuickPart(key: string, templates: readonly ComponentTemplate[]) {
  if (!key.startsWith("cfg:")) return;
  try {
    const [id, values] = JSON.parse(key.slice(4));
    const template = templates.find(t => t.templateId === id);
    if (!template || !values || typeof values !== "object" || Array.isArray(values)) return;
    const spec = configureCatalogPart(template, values);
    const defaults = getCatalogOptions(template);
    const summary = getCatalogOptions({ ...template, spec })
      .filter(option => defaults.some(item => item.key === option.key && item.value !== option.value))
      .map(option => String(option.value) + (option.unit ?? "")).join(" · ");
    return { spec, template, summary };
  } catch { /* Unknown or outdated preferences should never block the catalog. */ }
}

export function rememberPart(spec: Omit<BoardSpec, "id">, library: SavedLibraryItem[]) {
  const saved = library.find(item => item.spec === spec);
  const key = saved ? "lib:" + saved.id : spec.catalogId ? stockKey(spec) : null;
  if (!key) return;
  const prefs = quickPreferences();
  saveQuickPreferences({ ...prefs, recent: [key, ...prefs.recent.filter(id => id !== key)].slice(0, 8) });
}
