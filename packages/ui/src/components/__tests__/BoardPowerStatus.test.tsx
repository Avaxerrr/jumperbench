// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { computeDiagram, DEFAULT_SIMULATION_INPUT, normalizeWiringSpec, simulateDiagram, type SimulationInputState, type WiringSpecInput } from "@jumperbench/core";
import { BoardLayer } from "../canvas/BoardLayer.js";

const root = document.createElement("div"); document.body.append(root);
afterEach(() => act(() => render(null, root)));
const spec: WiringSpecInput = { title: "Power header", boards: [
  { id: "s3", template: "espressif/esp32-s3-devkitc-1-n16r8" },
  { id: "uno", template: "arduino/uno-r3" },
] };
const computed = computeDiagram(normalizeWiringSpec(spec));
const input: SimulationInputState = { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true, mcuUsbPower: { s3: false, uno: false } };
function props(overrides: Partial<Parameters<typeof BoardLayer>[0]> = {}): Parameters<typeof BoardLayer>[0] {
  return { computed, lens: "workbench", traceMode: false, simPowered: true, activeTrace: null,
    simulation: simulateDiagram(computed.diagram, input), simInput: input,
    probeMode: false, probeRedPin: null, probeBlackPin: null, dragOffsets: null, activeFilterBoardIds: null,
    selectedBoardIds: new Set(), highlightedPins: new Set(), hoveredPinRef: null, wiringFromRef: null,
    proposedWireEval: null, allowUnsafeWiring: false, effectiveDragLocked: false, theme: "dark", textPrimary: "#fff",
    textMuted: "#999", pinHoleBg: "#111", pinRing: "#999", onStartBoardDrag: vi.fn(), onEditBoard: vi.fn(),
    onOpenBoardInfo: vi.fn(), onEditPin: vi.fn(), onHoverPin: vi.fn(), onSetWiringFrom: vi.fn(),
    onConnectPins: vi.fn(() => true), onTracePin: vi.fn(), onToggleSimSwitch: vi.fn(), onToggleSimMcuUsb: vi.fn(),
    onCycleSimGpio: vi.fn(), onPlaceSimProbePin: vi.fn(), ...overrides };
}
const draw = (p: Parameters<typeof BoardLayer>[0]) => act(() => render(<svg><BoardLayer {...p} /></svg>, root));

it("puts power state and USB toggle in one header row with no floating duplicate", () => {
  draw(props());
  for (const board of computed.boards) {
    const g = root.querySelector(`[data-board-id="${board.board.id}"]`)!;
    expect(g.querySelectorAll(".jb-board-power-strip")).toHaveLength(1);
    expect(g.querySelectorAll(".jb-board-usb-control")).toHaveLength(1);
    expect(g.querySelector(".jb-board-power-reading")?.textContent).toBe("Unpowered");
    expect(g.querySelector(".jb-board-usb-control")?.getAttribute("aria-pressed")).toBe("false");
    for (const rect of g.querySelectorAll(".jb-board-power-strip rect")) {
      expect(Number(rect.getAttribute("y"))).toBeGreaterThanOrEqual(board.rect.y);
      expect(Number(rect.getAttribute("y")) + Number(rect.getAttribute("height"))).toBeLessThanOrEqual(board.rect.y + board.headerHeight);
    }
    expect([...g.querySelectorAll("text")].filter(t => t.textContent === "UNPOWERED")).toHaveLength(0);
  }
});

it("uses the live USB-powered reading when the supply is enabled", () => {
  const simInput = { ...input, mcuUsbPower: { s3: true, uno: true } };
  draw(props({ simInput, simulation: simulateDiagram(computed.diagram, simInput) }));
  expect(root.querySelector('[data-board-id="s3"] .jb-board-power-reading')?.textContent).toBe("3.3V · USB");
  expect(root.querySelector('[data-board-id="uno"] .jb-board-power-reading')?.textContent).toBe("5.0V · USB");
  expect(root.querySelectorAll('[aria-pressed="true"]')).toHaveLength(2);
});

it("keeps external power distinct from a disabled USB supply", () => {
  const ext = computeDiagram(normalizeWiringSpec({ title: "External supply", boards: [spec.boards[0]!,
    { id: "supply", kind: "psu", name: "5V supply", voltage: "5V" }],
    wires: [{ from: "supply.V5", to: "s3.5V" }, { from: "supply.GND", to: "s3.GND" }] }));
  draw(props({ computed: ext, simulation: simulateDiagram(ext.diagram, input) }));
  expect(root.querySelector('.jb-board-power-reading')?.textContent).toBe("3.3V · EXT");
  expect(root.querySelector('.jb-board-usb-control')?.getAttribute("aria-pressed")).toBe("false");
});

it("supports pointer and keyboard control without dragging or editing the board", () => {
  const p = props(); draw(p);
  const control = root.querySelector('.jb-board-usb-control')!;
  act(() => {
    control.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    control.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    control.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    control.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    control.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    control.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true }));
  });
  expect(p.onToggleSimMcuUsb).toHaveBeenCalledTimes(3);
  expect(p.onToggleSimMcuUsb).toHaveBeenCalledWith("s3");
  expect(p.onStartBoardDrag).not.toHaveBeenCalled();
  expect(p.onEditBoard).not.toHaveBeenCalled();
});

it("restores metadata when simulation is off or in Build without moving pins", () => {
  draw(props());
  const pin = () => root.querySelector('[data-pin-ref="s3.GPIO4"]')!.innerHTML;
  const before = pin();
  for (const mode of [{ simPowered: false }, { lens: "build" as const }]) {
    draw(props(mode));
    expect(root.querySelector('.jb-board-power-strip')).toBeNull();
    expect(root.querySelector('.jb-board-usb-control')).toBeNull();
    expect(pin()).toBe(before);
    expect(root.textContent).toContain("16MB Flash");
  }
});

it("keeps full subtitle and power details available while displaying compact status", () => {
  draw(props());
  const title = root.querySelector('.jb-board-power-strip > title')?.textContent;
  expect(title).toContain("UNPOWERED");
  expect(title).toContain("16MB Flash");
});

it("reserves a stable status row on custom controllers without a subtitle", () => {
  const custom = computeDiagram(normalizeWiringSpec({ title: "Bare controller", boards: [
    { id: "mcu", name: "Custom controller", kind: "mcu", pins: { left: ["3V3", "GND"], right: ["GPIO4"] } },
  ] }));
  expect(custom.boards[0]!.headerHeight).toBe(52);
  draw(props({ computed: custom, simulation: simulateDiagram(custom.diagram, input) }));
  expect(root.querySelector('.jb-board-power-strip')).not.toBeNull();
});

it("retains fault information in the integrated power row", () => {
  const simulation = simulateDiagram(computed.diagram, input);
  simulation.boardStates.s3 = { boardId: "s3", status: "overvoltage", active: false, detail: "OVERVOLTAGE" };
  draw(props({ simulation }));
  expect(root.querySelector('[data-board-id="s3"] .jb-board-power-strip')?.getAttribute("aria-label")).toContain("OVERVOLTAGE");
  expect(root.querySelector('[data-board-id="s3"] .jb-board-power-strip circle')?.getAttribute("fill")).toBe("#EF4444");
});
