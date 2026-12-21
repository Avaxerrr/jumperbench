export type ShortcutScope = "workbench" | "build" | "history";

interface ShortcutDefinition {
  id: string;
  key: string;
  code?: string;
  shift?: boolean | null;
  primary?: boolean;
  scopes: readonly ShortcutScope[];
  keys: readonly string[];
  description: string;
}

/** Keyboard bindings, help text, and control hints share this source. */
export const SHORTCUTS = [
  { id: "quickAdd", key: "a", scopes: ["workbench"], keys: ["A"], description: "Search stock and saved custom components" },
  { id: "catalog", key: "a", shift: true, scopes: ["workbench"], keys: ["Shift", "A"], description: "Open the full component catalog" },
  { id: "select", key: "v", scopes: ["workbench"], keys: ["V"], description: "Select components or drag a selection box" },
  { id: "pan", key: "h", scopes: ["workbench"], keys: ["H"], description: "Select the hand / pan tool" },
  { id: "knife", key: "k", scopes: ["workbench"], keys: ["K"], description: "Cut wires: drag to preview, release to disconnect" },
  { id: "temporaryPan", key: " ", code: "Space", scopes: ["workbench"], keys: ["Space", "Drag"], description: "Temporarily pan the canvas" },
  { id: "fit", key: "f", scopes: ["workbench", "build"], keys: ["F"], description: "Fit the entire circuit in view" },
  { id: "focus", key: "f", shift: true, scopes: ["workbench", "build"], keys: ["Shift", "F"], description: "Focus the selected component, group, or wire" },
  { id: "copy", key: "c", primary: true, scopes: ["workbench"], keys: ["Ctrl", "C"], description: "Copy selected components and internal wires" },
  { id: "cut", key: "x", primary: true, scopes: ["workbench"], keys: ["Ctrl", "X"], description: "Cut selected components" },
  { id: "paste", key: "v", primary: true, scopes: ["workbench"], keys: ["Ctrl", "V"], description: "Paste components at the pointer" },
  { id: "duplicate", key: "d", primary: true, scopes: ["workbench"], keys: ["Ctrl", "D"], description: "Duplicate selected components" },
  { id: "rotate", key: "r", scopes: ["workbench"], keys: ["R"], description: "Rotate selection clockwise" },
  { id: "rotateBack", key: "r", shift: true, scopes: ["workbench"], keys: ["Shift", "R"], description: "Rotate selection counterclockwise" },
  { id: "selectAll", key: "a", primary: true, scopes: ["workbench"], keys: ["Ctrl", "A"], description: "Select all components" },
  { id: "group", key: "g", scopes: ["workbench"], keys: ["G"], description: "Create a group from selected components" },
  { id: "ungroup", key: "g", shift: true, scopes: ["workbench"], keys: ["Shift", "G"], description: "Ungroup; keep the components and wires" },
  { id: "edit", key: "enter", scopes: ["workbench"], keys: ["Enter"], description: "Edit the selected component, group, or wire" },
  { id: "delete", key: "delete", scopes: ["workbench"], keys: ["Delete"], description: "Delete selected components or disconnect the selected wire" },
  { id: "power", key: "p", scopes: ["workbench"], keys: ["P"], description: "Toggle simulation power" },
  { id: "probe", key: "m", scopes: ["workbench"], keys: ["M"], description: "Toggle the multimeter" },
  { id: "trace", key: "t", scopes: ["workbench"], keys: ["T"], description: "Trace the hovered pin or toggle net tracing" },
  { id: "help", key: "?", shift: null, scopes: ["workbench", "build"], keys: ["?"], description: "Show shortcut help" },
  { id: "cancel", key: "escape", scopes: ["workbench", "build"], keys: ["Esc"], description: "Cancel the current interaction or dismiss the current view" },
  { id: "undo", key: "z", primary: true, scopes: ["history"], keys: ["Ctrl", "Z"], description: "Undo the last edit in this sheet" },
  { id: "redo", key: "z", primary: true, shift: true, scopes: ["history"], keys: ["Ctrl", "Shift", "Z"], description: "Redo the last edit in this sheet" },
  { id: "redoAlternate", key: "y", primary: true, scopes: ["history"], keys: ["Ctrl", "Y"], description: "Redo (alternate shortcut)" },
  { id: "buildMark", key: " ", code: "Space", scopes: ["build"], keys: ["Space"], description: "Mark the current wire wired and advance" },
  { id: "buildPrevious", key: "arrowleft", scopes: ["build"], keys: ["←"], description: "Previous connection" },
  { id: "buildNext", key: "arrowright", scopes: ["build"], keys: ["→"], description: "Next connection" },
] as const satisfies readonly ShortcutDefinition[];

export type ShortcutId = (typeof SHORTCUTS)[number]["id"];

export function shortcutLabel(id: ShortcutId): string {
  return SHORTCUTS.find(shortcut => shortcut.id === id)!.keys.join("+");
}

export function matchShortcut(event: KeyboardEvent, scope: ShortcutScope): ShortcutId | null {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey) return null;
  for (const shortcut of SHORTCUTS as readonly ShortcutDefinition[]) {
    if (!shortcut.scopes.includes(scope)) continue;
    if (Boolean(shortcut.primary) !== Boolean(event.ctrlKey || event.metaKey)) continue;
    if (shortcut.shift !== null && Boolean(shortcut.shift) !== event.shiftKey) continue;
    if (shortcut.code ? event.code !== shortcut.code : event.key.toLowerCase() !== shortcut.key) continue;
    return shortcut.id as ShortcutId;
  }
  return null;
}

const CONTROL_SELECTOR = 'input, textarea, select, summary, [contenteditable]:not([contenteditable="false"]), '
  + '[role="textbox"], [role="combobox"], [role="listbox"], [role="menuitem"], [role="checkbox"], '
  + '[role="radio"], [role="slider"], [role="spinbutton"], [role="tab"], .cm-editor';

/** Native controls and mounted overlays own their keyboard before canvas commands. */
export function shortcutEventAllowed(event: KeyboardEvent, allowEscapeFromButton = false, scope?: ShortcutScope): boolean {
  if (event.defaultPrevented || event.repeat || event.isComposing) return false;
  if (document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open], [role="menu"]')) return false;
  const target = event.target;
  if (!(target instanceof Element)) return true;
  if (target.matches(".jb-sheet-tab, .jb-sheetbar-add:not(.jb-sheetbar-code)") && matchShortcut(event, "workbench") === "paste") return true;
  if (target.closest(CONTROL_SELECTOR)) return false;
  if (target.closest('button, a[href], [role="button"], [role="link"]')) {
    // Ordinary buttons have no native undo operation. Keep history available
    // after toolbar actions without stealing their Space / Enter activation.
    return (allowEscapeFromButton && event.key === "Escape")
      || (scope === "history" && matchShortcut(event, "history") !== null);
  }
  return true;
}
