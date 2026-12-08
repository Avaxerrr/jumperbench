// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { CanvasContextMenu, type CanvasMenuAction } from "../canvas/CanvasContextMenu.js";
import { IconGrid, IconLocate, IconScissors } from "../Icons.js";

const root = document.createElement("div"); document.body.append(root);
afterEach(() => { act(() => render(null, root)); vi.restoreAllMocks(); });
const key = (element: Element, value: string) => act(() => {
  element.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true }));
});
const item = (id: string) => root.querySelector<HTMLButtonElement>(`[data-menu-action="${id}"]`)!;
function mount() {
  const run = vi.fn(), close = vi.fn(), preview = vi.fn();
  const actions: CanvasMenuAction[] = [
    { id: "focus", label: "Focus selection", icon: IconLocate, shortcut: "focus", run },
    { id: "arrange", label: "Arrange contents", icon: IconGrid, separatorBefore: true, children: [
      { id: "grid", label: "Grid", icon: IconGrid, run }, { id: "row", label: "Horizontal row", run },
    ] },
    { id: "disconnect", label: "Disconnect all", icon: IconScissors, count: 6, danger: true, separatorBefore: true, run, preview },
  ];
  act(() => render(<CanvasContextMenu x={30} y={30} label="Group actions" actions={actions} onClose={close} onClearPreview={() => {}} />, root));
  return { run, close, preview };
}

it("separates labels, decorative icons, shortcuts and wire counts", () => {
  mount();
  expect(item("focus").querySelector(".jb-canvas-menu-label")?.textContent).toBe("Focus selection");
  expect(item("focus").querySelector("kbd")?.textContent).toBe("Shift+F");
  expect(item("focus").querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  expect(item("disconnect").querySelector('[aria-label="6 wires"]')?.textContent).toBe("6");
  expect(root.querySelectorAll('[role="separator"]')).toHaveLength(2);
  expect(root.querySelectorAll('[role="menuitem"]')).toHaveLength(3);
});
it("navigates a submenu independently and closes it before dismissing the main menu", () => {
  const { close, run } = mount();
  act(() => item("arrange").focus()); key(item("arrange"), "ArrowRight");
  expect(item("arrange").getAttribute("aria-expanded")).toBe("true");
  expect(document.activeElement).toBe(item("grid"));
  key(item("grid"), "ArrowUp"); expect(document.activeElement).toBe(item("row"));
  key(item("row"), "Escape");
  expect(root.querySelectorAll('[role="menu"]')).toHaveLength(1);
  expect(document.activeElement).toBe(item("arrange")); expect(close).not.toHaveBeenCalled();
  expect(run).not.toHaveBeenCalled();
  key(item("arrange"), "Escape"); expect(close).toHaveBeenCalledOnce();
});
it("opens on hover or click without arranging until a child action is chosen", () => {
  const { run, close } = mount();
  act(() => { item("arrange").dispatchEvent(new MouseEvent("mouseenter")); });
  expect(root.querySelector('[aria-label="Arrange contents"][role="menu"]')).not.toBeNull();
  expect(run).not.toHaveBeenCalled(); expect(close).not.toHaveBeenCalled();
  act(() => item("row").click()); expect(run).toHaveBeenCalledOnce(); expect(close).toHaveBeenCalledOnce();
});
it("flips submenus to the left when opening near the viewport edge", () => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const child = this.classList.contains("jb-canvas-submenu");
    return { x: 800, y: 40, left: 800, top: 40, width: child ? 196 : 252, height: 180,
      right: child ? 996 : window.innerWidth - 8, bottom: 220, toJSON() {} };
  });
  mount(); act(() => item("arrange").click());
  const submenu = root.querySelector<HTMLElement>(".jb-canvas-submenu")!;
  expect(parseFloat(submenu.style.left)).toBe(600);
});
