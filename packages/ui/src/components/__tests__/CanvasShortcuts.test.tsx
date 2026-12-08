// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computeDiagram, normalizeWiringSpec } from "@jumperbench/core";
import { useCanvasInteraction } from "../canvas/useCanvasInteraction.js";
import { useBenchLenses } from "../../state/useBenchLenses.js";

const root = document.createElement("div"); document.body.append(root);
const computed = computeDiagram(normalizeWiringSpec({ title: "Shortcuts and cutting", boards: [
  { id: "s", kind: "battery", voltage: "5V" }, { id: "r", kind: "resistor" },
], wires: [{ from: "s.POS", to: "r.A" }, { from: "r.B", to: "s.NEG" }] }));
computed.wires[0]!.points = [{ x: 0, y: 20 }, { x: 100, y: 20 }];
computed.wires[1]!.points = [{ x: 0, y: 50 }, { x: 100, y: 50 }];
let current: ReturnType<typeof useCanvasInteraction>;
const callbacks = { onOpenQuickAdd: vi.fn(), onOpenAddPart: vi.fn(), onCreateGroup: vi.fn(), onUngroup: vi.fn(),
  onEditSelection: vi.fn(), onBreakWires: vi.fn(), onBreakWire: vi.fn(), onDeleteBoards: vi.fn(), onFlipBoard: vi.fn(),
  onClearConnections: vi.fn(), onToggleSimPower: vi.fn(), onToggleProbeMode: vi.fn(), onToggleTraceMode: vi.fn(),
  onExitDiagnostics: vi.fn(),
  onToggleShortcuts: vi.fn(), setSelectedBoardIds: vi.fn(), onMoveBoards: vi.fn(), onSelectSingleBoard: vi.fn() };
const initial = { sheetId: "one", lens: "workbench" as "workbench" | "build", selectedBoardIds: new Set<string>(),
  diagnosticMode: null as "probe" | "trace" | null,
  selectedGroupId: null as string | null, selectedGroupBoardIds: [] as string[], selectedWireId: null as string | null };
let props = { ...initial };
let activeDiagram = computed;
function Harness() {
  current = useCanvasInteraction({ ...props, ...callbacks, computed: activeDiagram, savedViewport: { zoom: 1, pan: { x: 0, y: 0 } },
    onViewportChange() {}, effectiveDragLocked: false });
  return null;
}
const mount = () => act(() => render(<Harness />, root));
const press = (key: string, options: KeyboardEventInit = {}, target: Element = document.body) => act(() => {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options }));
});
const pointer = (x: number, y: number, button = 0) => new PointerEvent("pointermove", { clientX: x, clientY: y, button, pointerId: 1 });
const stroke = () => {
  act(() => current.handleCanvasPointerDown(pointer(50, 0)));
  act(() => current.handleCanvasPointerMove(pointer(50, 80)));
};
beforeEach(() => { vi.clearAllMocks(); props = { ...initial, selectedBoardIds: new Set() }; activeDiagram = computed; mount(); });
afterEach(() => { act(() => render(null, root)); root.replaceChildren(); });

describe("canvas keyboard commands", () => {
  it("opens quick search and the full catalog independently and ignores repeated toggles", () => {
    press("a"); press("A", { shiftKey: true });
    expect(callbacks.onOpenQuickAdd).toHaveBeenCalledOnce(); expect(callbacks.onOpenAddPart).toHaveBeenCalledOnce();
    press("p", { repeat: true }); press("p", { isComposing: true }); press("p");
    expect(callbacks.onToggleSimPower).toHaveBeenCalledOnce();
    press("Tab"); expect(callbacks.onOpenQuickAdd).toHaveBeenCalledOnce();
  });

  it("does not run shortcuts from native controls or a mounted overlay", () => {
    const button = document.createElement("button"); root.append(button); press("a", {}, button);
    const input = document.createElement("input"); root.append(input); press("Delete", {}, input);
    const dialog = document.createElement("div"); dialog.setAttribute("role", "dialog"); root.append(dialog); press("p");
    expect(callbacks.onOpenQuickAdd).not.toHaveBeenCalled(); expect(callbacks.onDeleteBoards).not.toHaveBeenCalled();
    expect(callbacks.onToggleSimPower).not.toHaveBeenCalled();
  });

  it("uses explicit component selection for grouping and named group selection for ungroup/edit", () => {
    props = { ...props, selectedBoardIds: new Set(["s", "r"]) }; mount(); press("g");
    expect(callbacks.onCreateGroup).toHaveBeenCalledOnce();
    props = { ...props, selectedBoardIds: new Set(), selectedGroupId: "group", selectedGroupBoardIds: ["s", "r"] }; mount();
    press("G", { shiftKey: true }); press("Enter"); press("Delete");
    expect(callbacks.onUngroup).toHaveBeenCalledOnce(); expect(callbacks.onEditSelection).toHaveBeenCalledOnce();
    expect(callbacks.onDeleteBoards).not.toHaveBeenCalled();
  });

  it("disconnects a selected wire with Delete but retires Backspace and mixed X flipping", () => {
    props = { ...props, selectedWireId: computed.wires[0]!.wire.id }; mount();
    press("Backspace"); press("x"); expect(callbacks.onBreakWire).not.toHaveBeenCalled(); expect(callbacks.onFlipBoard).not.toHaveBeenCalled();
    press("Delete"); expect(callbacks.onBreakWire).toHaveBeenCalledWith(computed.wires[0]!.wire.id);
  });
  it("deletes the explicitly focused wire before any stale component selection", () => {
    props = { ...props, selectedWireId: computed.wires[0]!.wire.id, selectedBoardIds: new Set(["s", "r"]) }; mount();
    press("Delete");
    expect(callbacks.onBreakWire).toHaveBeenCalledExactlyOnceWith(computed.wires[0]!.wire.id);
    expect(callbacks.onDeleteBoards).not.toHaveBeenCalled();
  });

  it("focuses a selected wire or group without changing the selection or circuit", () => {
    props = { ...props, selectedWireId: computed.wires[0]!.wire.id }; mount();
    callbacks.setSelectedBoardIds.mockClear();
    press("F", { shiftKey: true });
    expect(current.zoom).toBe(1.45);
    const wirePan = { ...current.pan };
    props = { ...props, selectedWireId: null, selectedGroupId: "group", selectedGroupBoardIds: ["s", "r"] }; mount();
    press("F", { shiftKey: true });
    expect(current.pan).not.toEqual(wirePan);
    expect(callbacks.setSelectedBoardIds).not.toHaveBeenCalled(); expect(callbacks.onMoveBoards).not.toHaveBeenCalled();
  });

  it("drags a member individually after group selection while the group heading moves all members", () => {
    props = { ...props, selectedGroupId: "group", selectedGroupBoardIds: ["s", "r"] }; mount();
    const board = computed.boards[0]!;
    act(() => current.startBoardDrag(board.board.id, board.rect, pointer(0, 0)));
    expect(callbacks.setSelectedBoardIds).toHaveBeenLastCalledWith(new Set([board.board.id]));
    act(() => current.handleCanvasPointerMove(pointer(30, 40)));
    act(() => current.handleCanvasPointerUp(pointer(30, 40)));
    expect(Object.keys(callbacks.onMoveBoards.mock.calls[0]![0])).toEqual([board.board.id]);
    callbacks.setSelectedBoardIds.mockClear(); callbacks.onMoveBoards.mockClear();
    act(() => current.startGroupDrag(["s", "r"], pointer(0, 0)));
    act(() => current.handleCanvasPointerMove(pointer(30, 40)));
    act(() => current.handleCanvasPointerUp(pointer(30, 40)));
    expect(Object.keys(callbacks.onMoveBoards.mock.calls[0]![0]).sort()).toEqual(["r", "s"]);
    expect(callbacks.setSelectedBoardIds).not.toHaveBeenCalled();
  });

  it("leaves Build Escape exclusively to Build controls and keeps editing shortcuts inactive", () => {
    props = { ...props, lens: "build", selectedBoardIds: new Set(["s"]) }; mount();
    press("Escape"); press("Delete"); press("k"); press("a");
    expect(callbacks.onClearConnections).not.toHaveBeenCalled(); expect(callbacks.onDeleteBoards).not.toHaveBeenCalled();
    expect(callbacks.onOpenQuickAdd).not.toHaveBeenCalled(); expect(current.toolMode).not.toBe("knife");
  });
});

describe("explicit wire cutting", () => {
  it("discards a pending cut if a concurrent update changes the circuit geometry", () => {
    press("k"); stroke();
    const added = { ...computed.wires[0]!, wire: { ...computed.wires[0]!.wire, id: "unpreviewed" } };
    activeDiagram = { ...computed, wires: [...computed.wires, added] }; mount();
    expect(current.knifeHitWireIds.size).toBe(0); expect(current.knifeTrail).toBeNull();
    act(() => current.handleCanvasPointerUp(pointer(50, 80)));
    expect(callbacks.onBreakWires).not.toHaveBeenCalled();
  });
  for (const [shortcut, callback] of [["m", "onToggleProbeMode"], ["t", "onToggleTraceMode"]] as const) {
    it(`switches from cutting to ${shortcut} without leaving a pending destructive gesture`, () => {
      press("k"); stroke(); press(shortcut);
      expect(current.toolMode).toBe("select"); expect(current.knifeTrail).toBeNull();
      expect(callbacks[callback]).toHaveBeenCalledOnce();
      act(() => current.handleCanvasPointerUp(pointer(50, 80)));
      expect(callbacks.onBreakWires).not.toHaveBeenCalled();
    });
  }
  for (const diagnosticMode of ["probe", "trace"] as const) {
    it(`cancels cutting when an external toolbar enables ${diagnosticMode}`, () => {
      press("k"); stroke(); props = { ...props, diagnosticMode }; mount();
      expect(current.toolMode).toBe("select"); expect(current.knifeTrail).toBeNull();
      act(() => current.handleCanvasPointerUp(pointer(50, 80)));
      expect(callbacks.onBreakWires).not.toHaveBeenCalled();
    });
  }
  it("previews crossed wires and commits both in one batch on release, keeping the tool active", () => {
    press("k"); stroke();
    expect(current.knifeHitWireIds).toEqual(new Set(computed.wires.map(wire => wire.wire.id)));
    expect(callbacks.onBreakWires).not.toHaveBeenCalled();
    act(() => current.handleCanvasPointerUp(pointer(50, 80)));
    expect(callbacks.onBreakWires).toHaveBeenCalledExactlyOnceWith(computed.wires.map(wire => wire.wire.id));
    expect(current.knifeTrail).toBeNull(); expect(current.toolMode).toBe("knife");
  });

  it("cancels a stroke first, then exits the tool on the next Escape", () => {
    press("k"); stroke(); press("Escape");
    expect(current.knifeTrail).toBeNull(); expect(current.toolMode).toBe("knife");
    act(() => current.handleCanvasPointerUp(pointer(50, 80)));
    expect(callbacks.onBreakWires).not.toHaveBeenCalled();
    press("Escape"); expect(current.toolMode).toBe("select");
  });

  it("cancels pending cuts when opening component search and includes the release point when committing", () => {
    press("k"); stroke(); press("a");
    act(() => current.handleCanvasPointerUp(pointer(50, 80)));
    expect(callbacks.onBreakWires).not.toHaveBeenCalled();
    act(() => current.handleCanvasPointerDown(pointer(50, 0)));
    act(() => current.handleCanvasPointerUp(pointer(50, 80)));
    expect(callbacks.onBreakWires).toHaveBeenCalledExactlyOnceWith(computed.wires.map(wire => wire.wire.id));
  });

  for (const interruption of ["pointercancel", "blur", "sheet", "build", "select"] as const) {
    it(`never commits an interrupted stroke after ${interruption}`, () => {
      press("k"); stroke();
      if (interruption === "sheet") { props = { ...props, sheetId: "two" }; mount(); }
      else if (interruption === "build") { props = { ...props, lens: "build" }; mount(); }
      else if (interruption === "select") press("v");
      else act(() => { window.dispatchEvent(new Event(interruption)); });
      act(() => current.handleCanvasPointerUp(pointer(50, 80)));
      expect(callbacks.onBreakWires).not.toHaveBeenCalled(); expect(current.knifeTrail).toBeNull();
    });
  }

  it("does not turn Ctrl+right drag into a destructive shortcut", () => {
    act(() => current.handleCanvasPointerDown(new PointerEvent("pointerdown", { button: 2, ctrlKey: true })));
    act(() => current.handleCanvasPointerMove(pointer(50, 80, 2)));
    act(() => current.handleCanvasPointerUp(pointer(50, 80, 2)));
    expect(callbacks.onBreakWires).not.toHaveBeenCalled(); expect(current.knifeTrail).toBeNull();
  });
});

it("keeps diagnostic and canvas tools mutually exclusive through the real bench state", () => {
  let bench: ReturnType<typeof useBenchLenses>;
  function CombinedHarness() {
    bench = useBenchLenses({ computed, visibleWireIds: new Set(computed.wires.map(wire => wire.wire.id)),
      wiredKeys: new Set(), setWireChecked() {}, onClearSelection() {}, onResetTabToAll() {}, showToast() {} });
    current = useCanvasInteraction({ ...initial, ...callbacks, computed, savedViewport: { zoom: 1, pan: { x: 0, y: 0 } },
      onViewportChange() {}, effectiveDragLocked: false, diagnosticMode: bench.probeMode ? "probe" : bench.traceMode ? "trace" : null,
      onToggleProbeMode: bench.toggleProbeMode, onToggleTraceMode: bench.toggleTraceMode, onExitDiagnostics: bench.exitDiagnostics });
    return null;
  }
  act(() => render(<CombinedHarness />, root));
  press("k"); press("m"); expect(bench!.probeMode).toBe(true); expect(current.toolMode).toBe("select");
  act(() => current.activateTool("knife"));
  expect(bench!.probeMode).toBe(false); expect(current.toolMode).toBe("knife");
  act(() => bench!.toggleTraceMode());
  expect(bench!.traceMode).toBe(true); expect(current.toolMode).toBe("select");
  press("k"); expect(bench!.traceMode).toBe(false); expect(current.toolMode).toBe("knife");
  press("t"); expect(bench!.traceMode).toBe(true); expect(current.toolMode).toBe("select");
  press("v"); expect(bench!.traceMode).toBe(false); expect(current.toolMode).toBe("select");
});
