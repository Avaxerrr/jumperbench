// @vitest-environment happy-dom
import { render, type ComponentProps } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { computeDiagram, DEFAULT_SIMULATION_INPUT, normalizeWiringSpec } from "@jumperbench/core";
vi.mock("../canvas/useCanvasInteraction.js", () => ({ useCanvasInteraction: (options: { selectedBoardIds: Set<string> }) => ({
  ...options, pan: { x: 0, y: 0 }, zoom: 1, toolMode: "pan", spaceHeld: false, dragOffsets: null,
  marqueeRect: null, knifeTrail: null, knifeHitWireIds: new Set(), wiringFromRef: null, cursorWorld: null,
  svgRef: { current: null }, worldGroupRef: { current: null }, isCircuitOffscreen: false,
  fitToCircuit() {}, zoomIn() {}, zoomOut() {}, setToolMode() {}, clearBoardSelection() {}, startBoardDrag() {},
  activateTool() {},
  focusSelection() {}, consumeSuppressContextMenu() { return false; }, wasDragged() { return false; },
  handleCanvasPointerCancel() {}, clientToWorld(x: number, y: number) { return { x, y }; },
  startGroupDrag() {}, handleWheel() {}, handleCanvasPointerDown() {}, handleCanvasPointerMove() {}, handleCanvasPointerUp() {},
}) }));
import { DiagramCanvas } from "../DiagramCanvas.js";
const root = document.createElement("div"); document.body.append(root);
afterEach(() => act(() => render(null, root)));
const computed = computeDiagram(normalizeWiringSpec({ title: "Selected board focus", boards: [
  { id: "a", pins: { left: ["P", "Q"] } }, { id: "b", pins: { left: ["P", "Q"] } },
  { id: "c", pins: { left: ["P", "Q"] } },
], wires: [{ id: "out", from: "a.P", to: "b.P" }, { id: "in", from: "b.Q", to: "a.Q" }, { id: "other", from: "c.P", to: "c.Q" }] }));
const noop = () => {};
const props: ComponentProps<typeof DiagramCanvas> = {
  sheetId: "one", savedViewport: null, onViewportChange: noop, computed, lens: "workbench", traceMode: false,
  simPowered: false, buildActiveWireId: null, activeTrace: null, traceThroughPassives: true, simulation: null,
  simInput: DEFAULT_SIMULATION_INPUT, probeMode: false, probeRedPin: null, probeBlackPin: null, activeTab: "Other",
  visibleWireIds: new Set(["other"]), hoveredWireId: "other", selectedWireId: null,
  selectedBoardIds: new Set(["a"]), connectionBoardIds: new Set(["a"]), setSelectedBoardIds: noop,
  wiredKeys: new Set(), colorOverrides: {}, layoutLocked: false, allowUnsafeWiring: false, hasCustomLayout: false,
  sidebarOpen: true, userLibrary: [], theme: "dark", palette: "eda", onHoverWire: noop, onSelectWire: noop,
  onSelectSingleBoard: noop, onOpenWireActions: noop, onQuickToggleWired: noop, onMoveBoards: noop, onDeleteBoards: noop,
  onFlipBoard: noop, onBreakWire: noop, onBreakWires: noop, onOpenAddPart: noop, onToggleShortcuts: noop, onToggleLock: noop,
  onResetLayout: noop, onOpenAddPartAt: noop, onQuickAddPartAt: noop, onEditBoard: noop, onOpenBoardInfo: noop, onEditPin: noop,
  onConnectPins: () => false, onTracePin: noop, onExitTraceMode: noop, onToggleTraceThroughPassives: noop,
  onToggleSimPower: noop, onToggleProbeMode: noop, onToggleTraceMode: noop, onToggleSimSwitch: noop, onToggleSimMcuUsb: noop,
  onCycleSimGpio: noop, onPlaceSimProbePin: noop,
};
const highlighted = () => [...root.querySelectorAll<SVGElement>('[data-connection-highlighted="true"]')].map(g => g.dataset.wireId);
it("retains every board connection while hovering unrelated wires, including wires outside the current filter", () => {
  act(() => render(<DiagramCanvas {...props} />, root));
  expect(highlighted()).toEqual(["out", "in"]);
  expect(root.querySelector<SVGElement>('[data-wire-id="out"]')!.style.opacity).toBe("1");
  expect(root.querySelector<SVGElement>('[data-wire-id="other"]')!.style.opacity).toBe("0.1");
});
it("lets an explicitly selected connection take focus outside the filter, and yields to diagnostic tools", () => {
  act(() => render(<DiagramCanvas {...props} selectedWireId="out" />, root));
  expect(highlighted()).toEqual([]);
  expect(root.querySelector<SVGElement>('[data-wire-id="out"]')!.style.opacity).toBe("1");
  act(() => render(<DiagramCanvas {...props} traceMode />, root)); expect(highlighted()).toEqual([]);
  act(() => render(<DiagramCanvas {...props} probeMode />, root)); expect(highlighted()).toEqual([]);
});
it("keeps frame backgrounds behind wires and readable header controls above them", () => {
  const framed = { ...computed, diagram: { ...computed.diagram, canvasGroups: [{ id: "g", name: "Cluster", boardIds: ["a", "b"] }] } };
  act(() => render(<DiagramCanvas {...props} computed={framed} />, root));
  const background = root.querySelector('[data-canvas-group-id="g"]')!;
  const header = root.querySelector('[data-canvas-group-header-id="g"]')!;
  const wire = root.querySelector('[data-wire-id="out"]')!;
  expect(background.compareDocumentPosition(wire) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(wire.compareDocumentPosition(header) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(root.querySelectorAll('[data-canvas-group-id="g"]')).toHaveLength(1);
  expect(header.querySelector('rect')?.getAttribute('fill')).toBe("#111113");
});
it("keeps Build's active wire and endpoint boards visible outside a selected group's connections", () => {
  act(() => render(<DiagramCanvas {...props} lens="build" buildActiveWireId="other" selectedWireId="other" />, root));
  expect(highlighted()).toEqual(["out", "in"]);
  expect(root.querySelector<SVGElement>('[data-wire-id="other"]')!.style.opacity).toBe("1");
  expect(root.querySelector<SVGElement>('g[data-board-id="c"]')!.style.opacity).toBe("1");
});

const context = (selector: string) => act(() => {
  root.querySelector(selector)!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 200, clientY: 100 }));
});
const menuItem = (prefix: string) => [...root.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find(item => item.textContent?.startsWith(prefix))!;

it("previews and disconnects every incident component wire in one operation", () => {
  const disconnect = vi.fn();
  act(() => render(<DiagramCanvas {...props} onBreakWires={disconnect} />, root));
  context('[data-board-id="a"]');
  expect(root.querySelector('[role="menu"]')?.getAttribute("aria-label")).toBe("Component actions");
  const item = menuItem("Disconnect all"); expect(item.textContent).toContain("2");
  act(() => item.focus());
  expect([...root.querySelectorAll('[data-disconnect-preview="true"]')].map(w => w.getAttribute("data-wire-id"))).toEqual(["out", "in"]);
  expect(disconnect).not.toHaveBeenCalled();
  act(() => item.click());
  expect(disconnect).toHaveBeenCalledExactlyOnceWith(["out", "in"]);
  expect(root.querySelector('[role="menu"]')).toBeNull();
  expect(root.querySelectorAll('[data-disconnect-preview="true"]')).toHaveLength(0);
});
it("distinguishes group contents from boundary wires and does not expose internal alignment by selecting a frame", () => {
  const disconnect = vi.fn(), selected = vi.fn();
  const framed = { ...computed, diagram: { ...computed.diagram, canvasGroups: [{ id: "g", name: "Cluster", boardIds: ["a", "b"] }] } };
  act(() => render(<DiagramCanvas {...props} computed={framed} selectedBoardIds={new Set()} selectedCanvasGroupId="g"
    onSelectGroup={selected} onBreakWires={disconnect} />, root));
  expect(root.textContent).toContain("Group: Cluster"); expect(root.textContent).not.toContain("Align Left");
  context('[aria-label="Select group Cluster"]');
  expect(menuItem("Disconnect external").disabled).toBe(true);
  expect(menuItem("Disconnect all").textContent).toContain("2");
  act(() => menuItem("Disconnect all").click());
  expect(disconnect).toHaveBeenCalledExactlyOnceWith(["out", "in"]);
});
it("keeps Build menus free of destructive and layout editing actions", () => {
  act(() => render(<DiagramCanvas {...props} lens="build" />, root)); context('[data-board-id="a"]');
  expect(root.textContent).not.toContain("Disconnect all"); expect(root.textContent).not.toContain("Delete component");
  expect(root.textContent).not.toContain("Properties ·"); expect(menuItem("Show connections")).toBeTruthy();
});
it("does not let retired Alt-click or Ctrl-right-click gestures disconnect wires", () => {
  const disconnect = vi.fn(); act(() => render(<DiagramCanvas {...props} onBreakWire={disconnect} />, root));
  act(() => { root.querySelector('[data-wire-id="out"]')!.dispatchEvent(new MouseEvent("click", { bubbles: true, altKey: true })); });
  act(() => { root.querySelector('[data-wire-id="out"]')!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, ctrlKey: true })); });
  expect(disconnect).not.toHaveBeenCalled();
});
it("disables alignments that would stack components, while keeping explicit arrangement available", () => {
  const overlappingRow = { ...computed, boards: computed.boards.map((board, index) => ({ ...board, rect: { ...board.rect, x: index * 600, y: 100 } })) };
  act(() => render(<DiagramCanvas {...props} computed={overlappingRow} selectedBoardIds={new Set(["a", "b"])} />, root));
  const left = [...root.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "Align Left")!;
  expect(left.disabled).toBe(true); expect(left.title).toContain("overlap");
  expect([...root.querySelectorAll("button")].some(button => button.textContent === "Arrange selected")).toBe(true);
});
it("Escape dismisses only the context menu and restores canvas focus", () => {
  const clear = vi.fn(); act(() => render(<DiagramCanvas {...props} onClearConnections={clear} />, root));
  context('[data-board-id="a"]');
  const menu = root.querySelector('[role="menu"]')!;
  act(() => { menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(root.querySelector('[role="menu"]')).toBeNull();
  expect(document.activeElement).toBe(root.querySelector("svg.jb-canvas-svg")); expect(clear).not.toHaveBeenCalled();
});
it("closes an open menu and its disconnect preview when the circuit changes", () => {
  act(() => render(<DiagramCanvas {...props} />, root)); context('[data-board-id="a"]');
  act(() => menuItem("Disconnect all").focus());
  expect(root.querySelectorAll('[data-disconnect-preview="true"]')).toHaveLength(2);
  act(() => render(<DiagramCanvas {...props} computed={{ ...computed, diagram: { ...computed.diagram } }} />, root));
  expect(root.querySelector('[role="menu"]')).toBeNull();
  expect(root.querySelectorAll('[data-disconnect-preview="true"]')).toHaveLength(0);
});
it("keeps hover, keyboard focus, and disconnect preview synchronized in menus", () => {
  act(() => render(<DiagramCanvas {...props} />, root)); context('[data-board-id="a"]');
  const item = menuItem("Disconnect all");
  act(() => { item.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })); });
  // Preact maps onMouseEnter to a direct mouseenter listener in this DOM.
  act(() => { item.dispatchEvent(new MouseEvent("mouseenter")); });
  expect(document.activeElement).toBe(item);
  expect(root.querySelectorAll('[data-disconnect-preview="true"]')).toHaveLength(2);
  act(() => { item.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true })); });
  expect(document.activeElement).toBe(menuItem("Focus selection"));
  expect(root.querySelectorAll('[data-disconnect-preview="true"]')).toHaveLength(0);
});
