// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { SHORTCUTS, matchShortcut, shortcutEventAllowed, shortcutLabel } from "../shortcuts.js";

const key = (value: string, options: KeyboardEventInit = {}) => new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true, ...options });
afterEach(() => document.body.replaceChildren());

describe("shortcut registry", () => {
  it("separates quick search, catalog, native Tab navigation, and browser combinations", () => {
    expect(matchShortcut(key("a"), "workbench")).toBe("quickAdd");
    expect(matchShortcut(key("A", { shiftKey: true }), "workbench")).toBe("catalog");
    expect(matchShortcut(key("a", { ctrlKey: true }), "workbench")).toBe("selectAll");
    for (const value of ["Tab", "Backspace", "x", "Home", "!"]) expect(matchShortcut(key(value), "workbench")).toBeNull();
    for (const value of ["f", "t", "w", "r", "l"]) expect(matchShortcut(key(value, { ctrlKey: true }), "workbench")).toBeNull();
    expect(shortcutLabel("knife")).toBe("K");
  });

  it("has no conflicting bindings within a scope", () => {
    for (const scope of ["workbench", "build", "history"] as const) {
      const signatures = SHORTCUTS.filter(binding => (binding.scopes as readonly string[]).includes(scope))
        .map(binding => {
          const definition = binding as { key: string; shift?: boolean | null; primary?: boolean };
          return `${definition.key}:${Boolean(definition.primary)}:${definition.shift ?? false}`;
        });
      expect(new Set(signatures).size).toBe(signatures.length);
    }
  });

  it("accepts Command history shortcuts and rejects repeats, composition and extra modifiers", () => {
    expect(matchShortcut(key("z", { metaKey: true }), "history")).toBe("undo");
    expect(matchShortcut(key("Z", { ctrlKey: true, shiftKey: true }), "history")).toBe("redo");
    expect(matchShortcut(key("y", { ctrlKey: true }), "history")).toBe("redoAlternate");
    for (const options of [{ repeat: true }, { isComposing: true }, { altKey: true }, { shiftKey: true }]) {
      expect(matchShortcut(key("p", options), "workbench")).toBeNull();
    }
    const consumed = key("a"); consumed.preventDefault();
    expect(matchShortcut(consumed, "workbench")).toBeNull();
  });

  it("keeps editing commands out of Build and Build advancement out of Workbench", () => {
    for (const value of ["a", "g", "k", "Delete", "p"]) expect(matchShortcut(key(value), "build")).toBeNull();
    expect(matchShortcut(key(" ", { code: "Space" }), "build")).toBe("buildMark");
    expect(matchShortcut(key(" ", { code: "Space" }), "workbench")).toBe("temporaryPan");
  });
});

describe("keyboard ownership", () => {
  const allowedFrom = (element: Element, value = "a", escapeButtons = false) => {
    if (!element.isConnected) document.body.append(element);
    const event = key(value);
    element.dispatchEvent(event);
    return shortcutEventAllowed(event, escapeButtons);
  };

  it("protects inputs, content editors, nested control icons and menu items", () => {
    for (const markup of ['<input />', '<textarea></textarea>', '<select></select>', '<div contenteditable="true"><span></span></div>',
      '<button><span></span></button>', '<div role="tab"><span></span></div>', '<div role="menuitem"><span></span></div>',
      '<div class="cm-editor"><span></span></div>']) {
      const wrap = document.createElement("div"); wrap.innerHTML = markup; document.body.append(wrap);
      expect(allowedFrom(wrap.querySelector("span") ?? wrap.firstElementChild!)).toBe(false);
      document.body.replaceChildren();
    }
  });

  it("allows Build Escape from ordinary buttons but leaves their other keys native", () => {
    const button = document.createElement("button"); document.body.append(button);
    for (const value of ["a", " ", "ArrowLeft"]) expect(allowedFrom(button, value, true)).toBe(false);
    expect(allowedFrom(button, "Escape", true)).toBe(true);
    expect(allowedFrom(button, "Escape")).toBe(false);
  });

  it("allows only history combinations from ordinary toolbar buttons while editors and overlays retain ownership", () => {
    const button = document.createElement("button"); document.body.append(button);
    const from = (target: Element, value: string, options: KeyboardEventInit = {}) => {
      const event = key(value, options); target.dispatchEvent(event);
      return shortcutEventAllowed(event, false, "history");
    };
    expect(from(button, "z", { ctrlKey: true })).toBe(true);
    expect(from(button, "Z", { metaKey: true, shiftKey: true })).toBe(true);
    expect(from(button, "y", { ctrlKey: true })).toBe(true);
    for (const value of [" ", "Enter", "ArrowRight"]) expect(from(button, value)).toBe(false);
    expect(from(button, "a", { ctrlKey: true })).toBe(false);
    const input = document.createElement("input"); document.body.append(input);
    expect(from(input, "z", { ctrlKey: true })).toBe(false);
    const menu = document.createElement("div"); menu.setAttribute("role", "menu"); document.body.append(menu);
    expect(from(button, "z", { ctrlKey: true })).toBe(false);
  });

  it("gives mounted menus and dialogs ownership even while focus remains on the canvas", () => {
    for (const role of ["menu", "dialog", "alertdialog"]) {
      const overlay = document.createElement("div"); overlay.setAttribute("role", role); document.body.append(overlay);
      expect(shortcutEventAllowed(key("Delete"))).toBe(false);
      expect(shortcutEventAllowed(key("z", { ctrlKey: true }))).toBe(false);
      overlay.remove();
    }
    expect(shortcutEventAllowed(key("a"))).toBe(true);
  });
});
