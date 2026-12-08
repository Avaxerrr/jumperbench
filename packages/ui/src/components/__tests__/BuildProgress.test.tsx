// @vitest-environment happy-dom
import { render, type ComponentProps } from "preact";
import { useState } from "preact/hooks";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { computeDiagram, normalizeWiringSpec, registerPartPackage, DEFAULT_SIMULATION_INPUT, type ComputedDiagram, type WiringSpecInput } from "@jumperbench/core";
import { useBenchLenses } from "../../state/useBenchLenses.js";
import { BuildModeBar } from "../BuildModeBar.js";
import { WireChecklist } from "../WireChecklist.js";
import { groupBuildWires } from "../../state/buildSequence.js";

const root = document.createElement("div"); document.body.append(root);
afterEach(() => render(null, root));
const noop = () => {};
const toast = vi.fn();
let current: ReturnType<typeof useBenchLenses>;
let checked = new Set<string>();

function fixture(): WiringSpecInput {
  const boards: WiringSpecInput["boards"] = [{ id: "hub", name: "Hub", kind: "mcu", pins: { left: [
    { id: "V5", role: "power_5v" }, { id: "GND", role: "gnd" }, ...Array.from({ length: 40 }, (_, i) => ({ id: `SIG${i}`, role: "gpio" as const }))] } }];
  const wires: NonNullable<WiringSpecInput["wires"]> = [];
  for (let board = 0; board < 5; board++) {
    boards.push({ id: `b${board}`, name: `Board ${board + 1}`, kind: "module", pins: { left: [
      { id: "VCC", role: "power_5v" }, { id: "GND", role: "gnd" }, ...Array.from({ length: 8 }, (_, i) => ({ id: `P${i}`, role: "gpio" as const }))] } });
    wires.push({ id: `b${board}-power`, from: "hub.V5", to: `b${board}.VCC` }, { id: `b${board}-ground`, from: `b${board}.GND`, to: "hub.GND" });
    for (let pin = 0; pin < 8; pin++) wires.push({ id: `b${board}-signal${pin}`, from: `hub.SIG${board * 8 + pin}`, to: `b${board}.P${pin}` });
  }
  return { id: "build-regression", title: "Five boards, ten connections each", boards, wires };
}

function Harness({ computed, initial = [], visible, onFocusBoard = noop, onSelectBoard = noop }: { computed: ComputedDiagram; initial?: string[]; visible?: Set<string>; onFocusBoard?: (id: string) => void; onSelectBoard?: (id: string) => void }) {
  const [wired, setWired] = useState(new Set(initial));
  checked = wired;
  const visibleIds = visible ?? new Set(computed.wires.map(rw => rw.wire.id));
  const setChecked = (key: string, value: boolean) => setWired(previous => { const next = new Set(previous); if (value) next.add(key); else next.delete(key); return next; });
  current = useBenchLenses({ computed, wiredKeys: wired, visibleWireIds: visibleIds, setWireChecked: setChecked,
    onClearSelection: noop, onResetTabToAll: noop, showToast: toast });
  const sidebar: ComponentProps<typeof WireChecklist> = {
    computed, lens: "build", orderedWires: current.buildOrderedWires, wireGroups: current.buildGroups, selectedBoard: null, selectedCount: 0,
    simPowered: false, simInput: DEFAULT_SIMULATION_INPUT, simulation: null, probeMode: false, probeRedPin: null,
    probeBlackPin: null, multimeterReading: null, visibleWireIds: visibleIds,
    selectedWireId: current.buildOrderedWires[current.buildStepIndex]?.wire.id ?? null,
    wiredKeys: wired, colorOverrides: {}, theme: "dark", onToggleWired: current.toggleBuildWireChecked,
    onSelectWire: id => { const index = current.buildOrderedWires.findIndex(rw => rw.wire.id === id); if (index >= 0) current.setBuildStepIndex(index); },
    onHoverWire: noop, onOpenColorPicker: noop, onFocusBoard, onSelectBoard, onClearBoardSelection: noop,
    onClearChecklist: noop, onToggleSimSwitch: noop, onSetSimPotPosition: noop, onSetSimGpioDrive: noop,
    onToggleProbeMode: noop, onClearProbes: noop, onResetSimControls: noop, onEditBoardInline: noop,
    onSaveBoardToLibrary: noop, onAddPin: noop, onEditPin: noop, onReorderPin: noop, onOpenBoardInfo: noop,
    onFlipBoard: noop, onDeleteBoard: noop,
  };
  return <><BuildModeBar computed={computed} currentBoard={current.buildCurrentBoard} currentGroup={current.buildCurrentGroup} orderedWires={current.buildOrderedWires} stepIndex={current.buildStepIndex}
    wiredKeys={wired} colorOverrides={{}} theme="dark" onPrev={() => current.setBuildStepIndex(i => i - 1)}
    onNext={() => current.setBuildStepIndex(i => i + 1)} onMarkWiredAndNext={current.markCurrentBuildWireAndNext} onExit={noop} />
    <WireChecklist {...sidebar} /></>;
}
const compute = (spec = fixture()) => computeDiagram(normalizeWiringSpec(spec));
const active = () => current.buildOrderedWires[current.buildStepIndex]?.wire;
const cards = () => [...root.querySelectorAll<HTMLElement>(".jb-wire-card")];
const markButton = () => root.querySelector<HTMLButtonElement>(".jb-build-bar .jb-btn-primary, .jb-build-bar .jb-btn-success")!;
const click = (element: HTMLElement) => act(() => element.click());

it("locates each checklist board and selects its wiring without checking connections or opening its inspector", () => {
  const diagram = compute(), focus = vi.fn(), inspect = vi.fn();
  act(() => render(<Harness computed={diagram} onFocusBoard={focus} onSelectBoard={inspect} />, root));
  for (let board = 4; board >= 0; board--) {
    const header = root.querySelector<HTMLButtonElement>(`.jb-wire-group-header[data-board-id="b${board}"]`)!;
    expect(header.tagName).toBe("BUTTON"); expect(header.type).toBe("button");
    expect(header.getAttribute("aria-label")).toContain(`Board ${board + 1}`);
    expect(header.getAttribute("aria-label")).toContain("0 of 10 connections wired");
    click(header);
    expect(focus).toHaveBeenLastCalledWith(`b${board}`);
    expect(active()?.id).toBe(`b${board}-power`);
    expect(current.buildCurrentBoard?.id).toBe(`b${board}`);
    expect(root.querySelector('.jb-wire-card-selected')?.getAttribute('data-board-id')).toBe(`b${board}`);
    expect(checked.size).toBe(0);
  }
  expect(inspect).not.toHaveBeenCalled();
});

it("resumes a clicked board at its first unchecked connection and keeps Mark Wired in that board", () => {
  const diagram = compute(), initial = diagram.wires.slice(20, 22).map(w => w.wire.stableKey);
  act(() => render(<Harness computed={diagram} initial={initial} />, root));
  click(root.querySelector<HTMLElement>('.jb-wire-group-header[data-board-id="b2"]')!);
  expect(active()?.id).toBe("b2-signal0"); expect(checked.size).toBe(2);
  click(markButton());
  expect(active()?.id).toBe("b2-signal1"); expect(checked.size).toBe(3);
});

it("can revisit a fully checked board without changing any checkmarks", () => {
  const diagram = compute(), initial = diagram.wires.slice(30, 40).map(w => w.wire.stableKey), focus = vi.fn();
  act(() => render(<Harness computed={diagram} initial={initial} onFocusBoard={focus} />, root));
  const header = root.querySelector<HTMLElement>('.jb-wire-group-header[data-board-id="b3"]')!;
  click(header); click(header);
  expect(active()?.id).toBe("b3-power"); expect(focus).toHaveBeenCalledTimes(2);
  expect([...checked]).toEqual(initial);
  expect(markButton().textContent).toContain("Already Wired");
});

it("keeps board clicks inside the shown task even when an earlier shared connection is hidden", () => {
  const diagram = compute({ title: "Filtered shared tasks", boards: ["a", "b", "c"].map(id => ({ id, kind: "module", pins: { left: ["P1", "P2", "P3"] } })), wires: [
    { id: "a-b", from: "a.P1", to: "b.P1" }, { id: "b-c", from: "b.P2", to: "c.P1" }, { id: "c-loop", from: "c.P2", to: "c.P3" },
  ] });
  const visible = new Set(["b-c", "c-loop"]), focus = vi.fn();
  act(() => render(<Harness computed={diagram} visible={visible} onFocusBoard={focus} />, root));
  act(() => current.setBuildStepIndex(1)); expect(active()?.id).toBe("c-loop");
  click(root.querySelector<HTMLElement>('.jb-wire-group-header[data-board-id="b"]')!);
  expect(active()?.id).toBe("b-c"); expect(focus).toHaveBeenLastCalledWith("b");
  expect(cards().map(card => card.dataset.wireId)).toEqual(["b-c", "c-loop"]); expect(checked.size).toBe(0);
});

it("scrolls the pending connection back into view when reactivating its already selected board", () => {
  const diagram = compute(), visible = new Set(diagram.wires.map(w => w.wire.id));
  const initial = diagram.wires.slice(0, 8).map(w => w.wire.stableKey);
  act(() => render(<Harness computed={diagram} initial={initial} visible={visible} />, root));
  const header = root.querySelector<HTMLElement>('.jb-wire-group-header[data-board-id="b0"]')!;
  click(header);
  const selected = active()!.id;
  const list = root.querySelector<HTMLElement>('.jb-wire-list')!, card = root.querySelector<HTMLElement>('.jb-wire-card-selected')!;
  vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 200));
  vi.spyOn(card, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 1000, 100, 60));
  list.scrollTop = 0; // Focusing a heading can scroll away from its pending row.
  click(header);
  expect(active()?.id).toBe(selected); expect([...checked]).toEqual(initial);
  expect(list.scrollTop).toBe(860);
});

it("follows the checklist's board-by-board order through all fifty mixed power and signal wires", () => {
  const diagram = compute(); toast.mockClear();
  act(() => render(<Harness computed={diagram} />, root));
  act(() => current.setLens("build"));
  for (let i = 0; i < diagram.wires.length; i++) {
    expect(active()?.id).toBe(diagram.wires[i]!.wire.id);
    click(markButton());
    expect(checked.has(diagram.wires[i]!.wire.stableKey)).toBe(true);
  }
  expect(checked.size).toBe(50);
  expect(toast).toHaveBeenCalledTimes(1);
  expect(markButton().textContent).toContain("All Done!");
});

it("manual checkboxes and Mark Wired & Next advance the same selected row without double checking", () => {
  const diagram = compute(); act(() => render(<Harness computed={diagram} />, root));
  click(cards()[0]!.querySelector("input")!);
  expect(active()?.id).toBe(diagram.wires[1]!.wire.id);
  click(markButton());
  expect(active()?.id).toBe(diagram.wires[2]!.wire.id);
  expect(cards()[2]!.classList.contains("jb-wire-card-selected")).toBe(true);
  click(cards()[2]!.querySelector("input")!);
  expect(active()?.id).toBe(diagram.wires[3]!.wire.id);
  click(cards()[0]!.querySelector("input")!);
  expect(active()?.id).toBe(diagram.wires[0]!.wire.id);
  expect(checked.size).toBe(2);
});

it("wraps to earlier unfinished rows and only announces completion when every visible wire is checked", () => {
  const diagram = compute(), initial = diagram.wires.slice(1, -1).map(rw => rw.wire.stableKey);
  toast.mockClear(); act(() => render(<Harness computed={diagram} initial={initial} />, root));
  act(() => current.setBuildStepIndex(diagram.wires.length - 1));
  click(markButton());
  expect(active()?.id).toBe(diagram.wires[0]!.wire.id);
  expect(toast).not.toHaveBeenCalled();
  expect(markButton().textContent).not.toContain("All Done!");
  click(markButton());
  expect(checked.size).toBe(50); expect(toast).toHaveBeenCalledOnce();
  expect(markButton().textContent).toContain("All Done!");
});

it("skips manually completed rows while keeping a filtered checklist and the step bar in one order", () => {
  const diagram = compute(), visible = new Set(diagram.wires.slice(10, 20).map(rw => rw.wire.id));
  act(() => render(<Harness computed={diagram} visible={visible} initial={[diagram.wires[12]!.wire.stableKey]} />, root));
  expect(cards()).toHaveLength(10);
  expect(active()?.id).toBe(diagram.wires[10]!.wire.id);
  click(markButton()); click(markButton());
  expect(active()?.id).toBe(diagram.wires[13]!.wire.id);
  expect(cards()[3]!.classList.contains("jb-wire-card-selected")).toBe(true);
});

it("keeps the active wire by stable identity when external edits insert earlier connections", () => {
  const spec = fixture(), diagram = compute(spec);
  act(() => render(<Harness computed={diagram} />, root));
  act(() => current.setBuildStepIndex(12)); const selected = active()!.stableKey;
  const updated = compute({ ...spec, wires: [{ id: "inserted", from: "hub.SIG39", to: "b0.P0" }, ...spec.wires!] });
  act(() => render(<Harness computed={updated} />, root));
  expect(active()?.stableKey).toBe(selected);
});

it("automatically groups interleaved connections into five complete board tasks", () => {
  const spec = fixture();
  spec.wires = Array.from({ length: 10 }, (_, pin) => Array.from({ length: 5 }, (_, board) => spec.wires![board * 10 + pin]!)).flat();
  const diagram = compute(spec), groups = groupBuildWires(diagram);
  expect(groups.map(group => group.board.id)).toEqual(["b0", "b1", "b2", "b3", "b4"]);
  expect(groups.map(group => group.wires.length)).toEqual([10, 10, 10, 10, 10]);
  expect(new Set(groups.flatMap(group => group.wires.map(w => w.wire.id))).size).toBe(50);
  for (let index = 0; index < groups.length; index++) {
    const board = groups[index]!.board.id;
    expect(groups.slice(index + 1).flatMap(group => group.wires).some(w => w.wire.fromBoardId === board || w.wire.toBoardId === board)).toBe(false);
  }
  act(() => render(<Harness computed={diagram} />, root));
  const headers = [...root.querySelectorAll<HTMLElement>(".jb-wire-group-header")];
  expect(headers.map(header => header.dataset.boardId)).toEqual(["b0", "b1", "b2", "b3", "b4"]);
  for (const group of groups) for (const wire of group.wires) {
    expect(active()?.id).toBe(wire.wire.id);
    expect(current.buildCurrentBoard?.id).toBe(group.board.id);
    expect(root.querySelector<HTMLElement>(".jb-wire-card-selected")?.dataset.boardId).toBe(group.board.id);
    click(markButton());
  }
  expect(checked.size).toBe(50);
});

it("counts earlier shared connections even when this board's own rows are all checked", () => {
  const diagram = compute({ title: "Shared connections", boards: ["a", "b", "c"].map(id => ({ id, name: id.toUpperCase(), kind: "module", pins: { left: ["P1", "P2", "P3"] } })), wires: [
    { id: "a-b", from: "a.P1", to: "b.P1" }, { id: "b-c", from: "b.P2", to: "c.P1" }, { id: "c-loop", from: "c.P2", to: "c.P3" },
  ] });
  const key = diagram.wires.find(w => w.wire.id === "b-c")!.wire.stableKey;
  act(() => render(<Harness computed={diagram} initial={[key]} />, root));
  const header = root.querySelector<HTMLElement>('.jb-wire-group-header[data-board-id="b"]')!;
  expect(header.textContent).toContain("1/2");
  expect(header.dataset.complete).toBe("false");
  click(root.querySelector<HTMLElement>('.jb-wire-card[data-wire-id="a-b"] input')!);
  expect(root.querySelector<HTMLElement>('.jb-wire-group-header[data-board-id="b"]')?.dataset.complete).toBe("true");
});

it("keeps attached resistor, LED and button branches together with their controller", () => {
  const diagram = compute({ title: "Practical Uno indicators", boards: [
    { id: "uno", template: "arduino/uno-r3" }, { id: "usb", kind: "psu", pins: { right: [{ id: "USB", role: "usb_power", voltage: "5V" }] } },
    { id: "r1", kind: "resistor" }, { id: "led1", kind: "led" }, { id: "r2", kind: "resistor" }, { id: "led2", kind: "led" }, { id: "button", kind: "button" },
  ], wires: [ { from: "usb.USB", to: "uno.USB" }, { from: "uno.5V", to: "r1.A" }, { from: "r1.B", to: "led1.A" }, { from: "led1.K", to: "uno.GND" },
    { from: "uno.D13", to: "r2.A" }, { from: "r2.B", to: "led2.A" }, { from: "led2.K", to: "uno.GND" }, { from: "uno.D2", to: "button.A" }, { from: "button.B", to: "uno.GND" } ] });
  const groups = groupBuildWires(diagram);
  expect(groups.map(group => group.board.id)).toEqual(["usb", "uno"]);
  expect(groups[1]!.members.map(board => board.id)).toEqual(["uno", "r1", "led1", "r2", "led2", "button"]);
  expect(groups.flatMap(group => group.wires)).toHaveLength(9);
});

it("follows the first authored connection without a blanket source/controller-last rule", () => {
  registerPartPackage({ components: [
    { kind: "build-source", label: "Build source", defaultPins: { left: [{ id: "USB", role: "usb_power" }] }, power: { sources: () => [{ pinId: "USB", voltageV: 5, maxCurrentMa: 500 }] } },
    { kind: "build-controller", label: "Build controller", controller: true, defaultPins: { left: [{ id: "USB", role: "usb_power" }, { id: "VCC", role: "power_5v" }, { id: "GND", role: "gnd" }, "SIG"] } },
  ] });
  const diagram = compute({ title: "Authored source first", boards: [{ id: "source", kind: "build-source" }, { id: "controller", kind: "build-controller" },
    { id: "sensor", kind: "module", pins: { left: [{ id: "VCC", role: "power_5v" }, { id: "GND", role: "gnd" }, "SIG"] } }],
  wires: [{ from: "source.USB", to: "controller.USB" }, { from: "controller.VCC", to: "sensor.VCC" }, { from: "controller.GND", to: "sensor.GND" }, { from: "controller.SIG", to: "sensor.SIG" }] });
  expect(groupBuildWires(diagram).map(group => group.board.id)).toEqual(["source", "sensor"]);
});

it("does not uncheck a wire when Mark Wired is invoked twice before the next render", () => {
  const diagram = compute(); act(() => render(<Harness computed={diagram} />, root));
  act(() => { current.markCurrentBuildWireAndNext(); current.markCurrentBuildWireAndNext(); });
  expect(checked.size).toBe(1);
  expect(checked.has(diagram.wires[0]!.wire.stableKey)).toBe(true);
  expect(active()?.id).toBe(diagram.wires[1]!.wire.id);
});

it("handles two quick toggles and explicit checkbox values without stale render state", () => {
  const diagram = compute(); act(() => render(<Harness computed={diagram} />, root));
  const key = diagram.wires[0]!.wire.stableKey;
  act(() => { current.toggleBuildWireChecked(key); current.toggleBuildWireChecked(key); });
  expect(checked.size).toBe(0);
  act(() => { current.toggleBuildWireChecked(key, true); current.toggleBuildWireChecked(key, true); });
  expect(checked.size).toBe(1);
});

it("does not claim the whole circuit is finished when only a filtered view is checked", () => {
  const diagram = compute(), visible = new Set([diagram.wires[0]!.wire.id]); toast.mockClear();
  act(() => render(<Harness computed={diagram} visible={visible} />, root));
  click(markButton());
  expect(root.querySelector(".jb-build-bar")?.textContent).not.toContain("All Done!");
  expect(toast).toHaveBeenLastCalledWith(expect.stringContaining("Shown connections"));
});
