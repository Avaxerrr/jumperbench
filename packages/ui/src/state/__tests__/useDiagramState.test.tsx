// @vitest-environment happy-dom
import { render } from "preact";
import { flushSync } from "preact/compat";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { WiringSpecInput } from "@jumperbench/core";
import type { JumperBenchBridge } from "../../bridge/types.js";

const host = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("../../bridge/createBridge.js", () => ({ createJumperBenchBridge: () => host.create() }));
import { useDiagramState } from "../useDiagramState.js";

const root = document.createElement("div"); document.body.append(root);
let current: ReturnType<typeof useDiagramState>;
const circuit = (id: string): WiringSpecInput => ({ id, title: `Circuit ${id}`, boards: [
  { id: "battery", kind: "battery", voltage: "5V" }, { id: "r", kind: "resistor", value: "1kΩ" },
], wires: [{ from: "battery.POS", to: "r.A" }, { from: "r.B", to: "battery.NEG" }] });
function Harness() {
  current = useDiagramState();
  return <>
    <output>{current.spec?.title}</output>
    {current.sheetTabs.map(tab => <button type="button" data-circuit={tab.sourceDiagramId}
      onClick={() => current.selectSheetTab(tab.id)}>{tab.spec.title}</button>)}
    <button type="button" data-build onClick={() => current.setLens("build")}>Build</button>
  </>;
}
const build = () => root.querySelector<HTMLButtonElement>("[data-build]")!.click();
const switchTo = (id: string) => root.querySelector<HTMLButtonElement>(`[data-circuit="${id}"]`)!.click();

beforeEach(() => {
  window.localStorage.clear();
  const bridge: JumperBenchBridge = {
    mode: "mcp-app", canSendMessage: false, canUpdateContext: false,
    start: vi.fn(async callbacks => {
      callbacks.onDiagram({ spec: circuit("a"), revision: 1 });
      callbacks.onDiagram({ spec: circuit("b"), revision: 1, activate: false });
    }),
    saveState: vi.fn(async () => {}), loadLocalState: () => null,
    saveUserLibrary: vi.fn(async () => {}), loadLocalLibrary: () => [],
    askAi: vi.fn(async () => false), syncContextToAi: vi.fn(async () => false), stop: vi.fn(),
  };
  host.create.mockReturnValue(bridge);
  act(() => render(<Harness />, root));
  expect(current.spec?.id).toBe("a");
});
afterEach(() => { act(() => render(null, root)); window.localStorage.clear(); vi.clearAllMocks(); });

it("keeps a fast Build click on a freshly committed circuit instead of a delayed sheet reset undoing it", () => {
  act(build);
  expect(current.lens).toBe("build");
  act(() => {
    // Commit the title/tab change while after-paint effects are still queued,
    // then accept the next user event before those passive effects run.
    flushSync(() => switchTo("b"));
    expect(root.querySelector("output")?.textContent).toBe("Circuit b");
    flushSync(build);
  });
  expect(current.spec?.id).toBe("b");
  expect(current.lens).toBe("build");
  expect(current.buildOrderedWires).toHaveLength(2);
});

it("resets an existing Build mode before the newly selected circuit can accept interactions", () => {
  act(build);
  expect(current.lens).toBe("build");
  act(() => {
    flushSync(() => switchTo("b"));
    expect(current.spec?.id).toBe("b");
    expect(current.lens).toBe("workbench");
    flushSync(build);
  });
  expect(current.lens).toBe("build");
});

it("clears the previous circuit's trace before the new circuit is presented", () => {
  act(() => { current.toggleTraceMode(); current.setTracedPinRef("battery.POS"); });
  expect(current.traceMode).toBe(true);
  expect(current.tracedPinRef).toBe("battery.POS");
  act(() => {
    flushSync(() => switchTo("b"));
    expect(current.spec?.id).toBe("b");
    expect(current.traceMode).toBe(false);
    expect(current.tracedPinRef).toBeNull();
  });
});

it("undoes and redoes group metadata and exact board positions independently without changing checked wires", () => {
  const original = current.spec;
  const wireKey = current.computed!.wires[0]!.wire.stableKey;
  act(() => current.setWireChecked(wireKey, true));
  act(() => current.saveCanvasGroup({ id: "cluster", name: "Output", boardIds: ["battery", "r"] }));
  act(() => current.moveBoards({ battery: { x: -117, y: 35 }, r: { x: 623, y: 195 } }));
  const positions = Object.fromEntries(current.computed!.boards.map(board => [board.board.id, { x: board.rect.x, y: board.rect.y }]));
  expect(positions).toMatchObject({ battery: { x: -117, y: 35 }, r: { x: 623, y: 195 } });
  act(() => current.undo());
  expect(current.spec?.canvasGroups).toHaveLength(1);
  expect(current.computed!.boards.find(board => board.board.id === "battery")!.rect.x).not.toBe(-117);
  act(() => current.undo()); expect(current.spec).toEqual(original);
  act(() => current.redo()); act(() => current.redo());
  expect(current.spec?.canvasGroups?.[0]?.name).toBe("Output");
  expect(current.computed!.boards.find(board => board.board.id === "battery")!.rect.x).toBe(-117);
  expect(current.wiredKeys.has(wireKey)).toBe(true);
});

it("copies wired selections across sheets and undoes paste and cut in their own sheets", () => {
  const both = new Set(["battery", "r"]);
  const original = current.spec;
  act(() => current.editParts("copy", both));
  act(() => switchTo("b"));
  const target = current.spec;
  act(() => current.editParts("paste", new Set(), { x: -100, y: 80 }));
  const pasted = current.spec!;
  expect(pasted.boards).toHaveLength(4);
  expect(pasted.wires).toHaveLength(4);
  expect(current.selectedBoardIds).toEqual(new Set(["battery_copy", "r_copy"]));
  expect(pasted.wires![2]).toMatchObject({ from: "battery_copy.POS", to: "r_copy.A" });
  act(() => current.undo());
  expect(current.spec).toEqual(target);
  act(() => current.redo());
  expect(current.spec).toEqual(pasted);
  act(() => switchTo("a"));
  expect(current.spec).toEqual(original);
  act(() => current.editParts("cut", new Set(["r"])));
  expect(current.spec!.wires).toHaveLength(0);
  act(() => current.undo());
  expect(current.spec).toEqual(original);
  act(() => current.editParts("paste", new Set()));
  expect(current.spec!.boards).toHaveLength(3);
  expect(current.spec!.wires).toHaveLength(2);
});

it("rotates a multi-selection as a unit and restores exact geometry through history", () => {
  const initial = current.spec;
  const rects = () => current.computed!.boards.map(b => b.rect);
  const before = rects();
  act(() => current.editParts("rotate", new Set(["battery", "r"])));
  expect(current.spec?.boards.map(b => b.rotation)).toEqual([90, 90]);
  expect(current.spec?.wires).toEqual(initial?.wires);
  const after = rects();
  act(() => current.undo());
  expect(rects()).toEqual(before);
  act(() => current.redo());
  expect(rects()).toEqual(after);
  act(() => current.editParts("rotateBack", new Set(["battery", "r"])));
  expect(rects()).toEqual(before);
});

it("cleans deleted group membership and restores it with undo", () => {
  act(() => current.saveCanvasGroup({ id: "g", name: "Power", boardIds: ["battery", "r"] }));
  act(() => current.deleteBoard("r"));
  expect(current.spec?.canvasGroups?.[0]?.boardIds).toEqual(["battery"]);
  act(() => current.undo()); expect(current.spec?.canvasGroups?.[0]?.boardIds).toEqual(["battery", "r"]);
  act(() => current.removeCanvasGroup("g"));
  expect(current.spec?.boards).toHaveLength(2); expect(current.spec?.wires).toHaveLength(2);
  expect(current.spec?.canvasGroups).toEqual([]);
  act(() => current.undo()); expect(current.spec?.canvasGroups).toHaveLength(1);
});

it("keeps undo and redo available from ordinary toolbar buttons while leaving editors and dialogs alone", () => {
  act(() => current.saveCanvasGroup({ id: "g", name: "Toolbar history", boardIds: ["battery", "r"] }));
  const button = root.querySelector<HTMLButtonElement>("[data-build]")!;
  const press = (target: Element, key: string, options: KeyboardEventInit = {}) => act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true, cancelable: true, ...options }));
  });
  press(button, "z"); expect(current.spec?.canvasGroups).toBeUndefined();
  press(button, "Z", { shiftKey: true }); expect(current.spec?.canvasGroups).toHaveLength(1);
  press(button, "z"); press(button, "y"); expect(current.spec?.canvasGroups).toHaveLength(1);
  const input = document.createElement("input"); root.append(input);
  press(input, "z"); expect(current.spec?.canvasGroups).toHaveLength(1);
  const dialog = document.createElement("div"); dialog.setAttribute("role", "dialog"); root.append(dialog);
  press(button, "z"); expect(current.spec?.canvasGroups).toHaveLength(1);
  dialog.remove(); input.remove();
});
