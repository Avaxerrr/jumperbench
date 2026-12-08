// @vitest-environment happy-dom
import { render, type ComponentProps } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { computeDiagram, normalizeWiringSpec, type WiringSpecInput } from "@jumperbench/core";
import { BoardConnections } from "../BoardConnections.js";
import { WireLayer } from "../canvas/WireLayer.js";
import { CanvasGroupLayer } from "../canvas/CanvasGroupLayer.js";
import { CanvasGroupModal } from "../CanvasGroupModal.js";
import { BuildModeBar } from "../BuildModeBar.js";
import { groupBuildWires } from "../../state/buildSequence.js";

const root = document.createElement("div"); document.body.append(root);
afterEach(() => { act(() => render(null, root)); vi.clearAllMocks(); });
const spec: WiringSpecInput = { title: "Direct connections", boards: [
  { id: "a", name: "Board A", kind: "module", pins: { left: ["P", "Q"] } },
  { id: "b", name: "Board B", kind: "module", pins: { left: ["P", "Q"] } },
  { id: "c", name: "Board C", kind: "module", pins: { left: ["P", "Q"] } },
], wires: [{ id: "out", from: "a.P", to: "b.P" }, { id: "in", from: "b.Q", to: "a.Q" }, { id: "other", from: "c.P", to: "c.Q" }] };
const computed = computeDiagram(normalizeWiringSpec(spec));
const group = { id: "frame", name: "Sensors", color: "#3B82F6", boardIds: ["a", "b"] };
const noop = () => {};
const click = (node: HTMLElement) => act(() => node.click());

it("lists incoming and outgoing direct connections with status and selects a wire without marking it", () => {
  const selected = vi.fn();
  const checked = new Set([computed.wires[0]!.wire.stableKey]);
  act(() => render(<BoardConnections computed={computed} board={computed.diagram.boardMap.get("a")!}
    wiredKeys={checked} selectedWireId="in" colorOverrides={{}} theme="dark" onSelectWire={selected} />, root));
  expect(root.querySelectorAll("[data-connection-wire-id]")).toHaveLength(2);
  expect(root.textContent).toContain("P → Board B.PWired"); expect(root.textContent).toContain("Q → Board B.QTo wire");
  expect(root.querySelector('[data-connection-wire-id="in"]')?.getAttribute("aria-pressed")).toBe("true");
  click(root.querySelector<HTMLButtonElement>('[data-connection-wire-id="out"]')!);
  expect(selected).toHaveBeenCalledWith("out"); expect([...checked]).toEqual([computed.wires[0]!.wire.stableKey]);
});

const wireProps: ComponentProps<typeof WireLayer> = { computed, lens: "workbench", traceMode: false, simPowered: false,
  activeTrace: null, simulation: null, dragOffsets: null, visibleWireIds: new Set(["other"]), focusWireId: null,
  connectionWireIds: new Set(["out", "in"]), selectedWireId: null, wiredKeys: new Set(), errorWireIds: new Set(),
  warnWireIds: new Set(), knifeHitWireIds: new Set(), colorOverrides: {}, theme: "dark", bg: "#111113",
  wiringStartPos: null, cursorWorld: null, proposedWireEval: null, allowUnsafeWiring: false,
  onHoverWire: noop, onSelectWire: noop, onOpenWireActions: noop, onQuickToggleWired: noop, onBreakWire: noop, onTracePin: noop };
it("highlights every attached wire despite filters, dims unrelated wires and preserves Build's active wire", () => {
  act(() => render(<svg><WireLayer {...wireProps} /></svg>, root));
  const opacity = (id: string) => root.querySelector<SVGElement>(`[data-wire-id="${id}"]`)!.style.opacity;
  expect(opacity("out")).toBe("1"); expect(opacity("in")).toBe("1"); expect(opacity("other")).toBe("0.1");
  act(() => render(<svg><WireLayer {...wireProps} lens="build" focusWireId="other" /></svg>, root));
  expect(opacity("other")).toBe("1"); expect(opacity("out")).toBe("1");
  act(() => render(<svg><WireLayer {...wireProps} traceMode connectionWireIds={null} /></svg>, root));
  expect(opacity("out")).toBe("1"); expect(opacity("other")).toBe("1");
});

it("shows selectable frames in Build without editing controls and supports keyboard selection", () => {
  const selected = vi.fn(), edited = vi.fn(), drag = vi.fn();
  const framed = computeDiagram(normalizeWiringSpec({ ...spec, canvasGroups: [group] }));
  act(() => render(<svg><CanvasGroupLayer computed={framed} dragOffsets={null} editable={false} onSelect={selected} onEdit={edited} onStartDrag={drag} /></svg>, root));
  expect(root.querySelector('[aria-label="Edit group Sensors"]')).toBeNull();
  const header = root.querySelector('[aria-label="Select group Sensors"]')!;
  act(() => { header.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); });
  expect(selected).toHaveBeenCalledWith(group); expect(edited).not.toHaveBeenCalled();
  expect(groupBuildWires(framed).map(g => g.wires.map(w => w.wire.stableKey))).toEqual(groupBuildWires(computed).map(g => g.wires.map(w => w.wire.stableKey)));
});

it("saves named frame membership through the sandbox-safe form and ungroups without deleting parts", () => {
  const saved = vi.fn(), removed = vi.fn(), close = vi.fn();
  act(() => render(<CanvasGroupModal initial={group} boards={computed.diagram.boards} groups={[group]} onSave={saved} onRemove={removed} onClose={close} />, root));
  const input = root.querySelector<HTMLInputElement>('[aria-label="Group name"]')!;
  act(() => { input.value = "  Analog inputs  "; input.dispatchEvent(new Event("input", { bubbles: true })); });
  click(root.querySelector<HTMLButtonElement>('[data-local-submit]')!);
  expect(saved).toHaveBeenCalledWith({ ...group, name: "Analog inputs" }); expect(close).toHaveBeenCalledOnce();
  click([...root.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === "Ungroup components")!);
  expect(removed).toHaveBeenCalledWith("frame"); expect(computed.boards).toHaveLength(3);
});

it("disables saving an empty group and labels transfers from other frames", () => {
  act(() => render(<CanvasGroupModal initial={{ ...group, boardIds: [] }} boards={computed.diagram.boards}
    groups={[{ ...group, id: "other" }]} onSave={noop} onRemove={noop} onClose={noop} />, root));
  expect(root.querySelector<HTMLButtonElement>('[data-local-submit]')!.disabled).toBe(true);
  expect(root.textContent).toContain("moves from Sensors");
  click(root.querySelector<HTMLInputElement>('[aria-label="Include Board C"]')!);
  expect(root.querySelector<HTMLButtonElement>('[data-local-submit]')!.disabled).toBe(false);
});

it("keeps destructive canvas shortcuts out of the group editor", () => {
  const canvasKey = vi.fn(); window.addEventListener("keydown", canvasKey);
  try {
    act(() => render(<CanvasGroupModal initial={group} boards={computed.diagram.boards} groups={[group]} onSave={noop} onRemove={noop} onClose={noop} />, root));
    const save = root.querySelector<HTMLButtonElement>('[data-local-submit]')!;
    for (const key of ["Delete", "Backspace", "x"]) act(() => { save.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); });
    expect(canvasKey).not.toHaveBeenCalled();
  } finally { window.removeEventListener("keydown", canvasKey); }
});

it("Build connection toggle and Escape leave wiring progress and navigation unchanged", () => {
  const toggle = vi.fn(), cleared = vi.fn(), exit = vi.fn(), mark = vi.fn();
  act(() => render(<BuildModeBar computed={computed} orderedWires={computed.wires} stepIndex={1}
    currentBoard={computed.diagram.boards[0]} connectionBoard={computed.diagram.boards[0]} showAllConnections
    onToggleConnections={toggle} onClearConnections={cleared} wiredKeys={new Set()} colorOverrides={{}} theme="dark"
    onPrev={noop} onNext={noop} onMarkWiredAndNext={mark} onExit={exit} />, root));
  click([...root.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.startsWith("Hide all connections"))!);
  expect(toggle).toHaveBeenCalledOnce(); expect(root.textContent).toContain("Step 2 / 3"); expect(mark).not.toHaveBeenCalled();
  act(() => { document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(cleared).toHaveBeenCalledOnce(); expect(exit).not.toHaveBeenCalled(); expect(mark).not.toHaveBeenCalled();
});
