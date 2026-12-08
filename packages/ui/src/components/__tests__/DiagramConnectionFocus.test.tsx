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
