// @vitest-environment happy-dom
import { render } from "preact";
import { useState } from "preact/hooks";
import { act } from "preact/test-utils";
import { afterEach, expect, it } from "vitest";
import { computeDiagram, getBoardConnections, normalizeWiringSpec, type ComputedDiagram } from "@jumperbench/core";
import { useConnectionSelection } from "../useConnectionSelection.js";
import { useBenchLenses, type BenchLens } from "../useBenchLenses.js";
import { BuildModeBar } from "../../components/BuildModeBar.js";
import { CanvasGroupLayer } from "../../components/canvas/CanvasGroupLayer.js";

const root = document.createElement("div"); document.body.append(root);
afterEach(() => act(() => render(null, root)));
const diagram = computeDiagram(normalizeWiringSpec({ title: "Group connection targets", boards: ["a", "b", "c", "d", "e", "f"].map(id => ({ id, name: `Board ${id}`, pins: { left: ["P1", "P2", "P3"] } })),
  wires: [{ id: "inside", from: "a.P1", to: "b.P1" }, { id: "boundary", from: "b.P2", to: "c.P1" },
    { id: "loop", from: "a.P2", to: "a.P3" }, { id: "outside", from: "d.P1", to: "e.P1" }],
  canvasGroups: [{ id: "cluster", name: "Sensors", boardIds: ["a", "b"] }, { id: "solo", name: "One board", boardIds: ["c"] }, { id: "empty", name: "No connections", boardIds: ["f"] }] }));
let selection: ReturnType<typeof useConnectionSelection>, build: ReturnType<typeof useBenchLenses>, checked: Set<string>, componentSelection: Set<string>;
function Harness({ sheetId = "sheet", lens = "build", computed = diagram }: { sheetId?: string; lens?: BenchLens; computed?: ComputedDiagram }) {
  const [selected, setSelected] = useState(new Set<string>());
  componentSelection = selected;
  const [wired, setWired] = useState(new Set([diagram.wires[0]!.wire.stableKey])); checked = wired;
  build = useBenchLenses({ computed, visibleWireIds: new Set(computed.wires.map(w => w.wire.id)), wiredKeys: wired,
    setWireChecked: (id, value) => setWired(previous => { const next = new Set(previous); if (value) next.add(id); else next.delete(id); return next; }),
    onClearSelection() {}, onResetTabToAll() {}, showToast() {} });
  selection = useConnectionSelection({ sheetId, lens, computed, currentBoard: build.buildCurrentBoard,
    selectedBoardIds: selected, setSelectedBoardIds: setSelected });
  return <><svg><CanvasGroupLayer computed={computed} dragOffsets={null} editable={false} selectedGroupId={selection.selectedGroupId}
    onStartDrag={() => {}} onSelect={selection.selectGroup} onEdit={() => {}} /></svg>
    <BuildModeBar computed={computed} currentBoard={build.buildCurrentBoard} orderedWires={build.buildOrderedWires} stepIndex={build.buildStepIndex}
      connectionTarget={selection.target} showAllConnections={selection.showAllConnections} onToggleConnections={selection.toggle} onClearConnections={selection.clear}
      wiredKeys={wired} colorOverrides={{}} theme="dark" onPrev={() => build.setBuildStepIndex(i => i - 1)} onNext={() => build.setBuildStepIndex(i => i + 1)}
      onMarkWiredAndNext={build.markCurrentBuildWireAndNext} onExit={() => {}} /></>;
}
const mount = (props = {}) => act(() => render(<Harness {...props} />, root));
const choose = (id: string) => act(() => { root.querySelector<SVGGElement>(`[aria-label="Select group ${diagram.diagram.canvasGroups!.find(g => g.id === id)!.name}"]`)!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
const wires = () => getBoardConnections(diagram, selection.boardIds).map(w => w.wire.id);

it("targets an explicitly selected group and includes internal, boundary and same-board wires once", () => {
  mount(); const order = build.buildOrderedWires.map(w => w.wire.id), active = build.buildStepIndex, before = [...checked];
  choose("cluster"); expect(selection.target).toMatchObject({ type: "group", name: "Sensors" });
  expect(root.querySelector('[aria-label="Select group Sensors"]')?.getAttribute("aria-pressed")).toBe("true");
  expect(root.querySelector('[data-connection-target-type="group"]')?.textContent).toContain("Group: Sensors");
  expect(selection.showAllConnections).toBe(false); act(() => selection.toggle());
  expect(wires()).toEqual(["inside", "boundary", "loop"]);
  expect(build.buildOrderedWires.map(w => w.wire.id)).toEqual(order); expect(build.buildStepIndex).toBe(active); expect([...checked]).toEqual(before);
});
it("leaves normal Mark Wired & Next behavior available while inspecting a group", () => {
  mount(); choose("cluster"); act(() => selection.toggle());
  const current = build.buildOrderedWires[build.buildStepIndex]!.wire, before = new Set(checked);
  act(() => root.querySelector<HTMLButtonElement>('.jb-build-bar .jb-btn-primary,.jb-build-bar .jb-btn-success')!.click());
  before.add(current.stableKey); expect(checked).toEqual(before); expect(selection.showAllConnections).toBe(true);
  expect(build.buildOrderedWires[build.buildStepIndex]!.wire.id).not.toBe(current.id);
});
it("resets the overview on component or manual multi-selection and distinguishes a single-member group", () => {
  mount(); choose("cluster"); act(() => selection.toggle());
  act(() => selection.selectBoards(new Set(["a", "b"])));
  expect(selection.selectedGroupId).toBeNull(); expect(selection.target?.type).toBe("board"); expect(selection.showAllConnections).toBe(false);
  choose("solo"); expect(selection.target).toMatchObject({ type: "group", id: "solo" });
  act(() => selection.toggle()); expect(wires()).toEqual(["boundary"]);
  act(() => selection.selectBoards(new Set(["c"])));
  expect(selection.target).toMatchObject({ type: "board", id: "c" }); expect(selection.showAllConnections).toBe(false);
});
it("updates renamed groups and membership from the current circuit without leaving stale highlights", () => {
  mount(); choose("cluster"); act(() => selection.toggle());
  const updated = { ...diagram, diagram: { ...diagram.diagram, canvasGroups: [{ id: "cluster", name: "Renamed", boardIds: ["b"] }] } };
  mount({ computed: updated });
  expect(selection.target).toMatchObject({ type: "group", name: "Renamed", boardIds: ["b"] });
  expect(wires()).toEqual(["inside", "boundary"]); expect(selection.showAllConnections).toBe(true);
  act(() => selection.maintainBoards(previous => previous));
  expect(selection.target?.type).toBe("group"); expect(selection.showAllConnections).toBe(true);
});
it("clears deleted groups and does not reactivate their overview when undo restores them", () => {
  mount(); choose("cluster"); act(() => selection.toggle());
  mount({ computed: { ...diagram, diagram: { ...diagram.diagram, canvasGroups: [] } } });
  expect(selection.showAllConnections).toBe(false); expect(selection.selectedGroupId).toBeNull();
  mount(); expect(selection.showAllConnections).toBe(false); expect(selection.selectedGroupId).toBeNull();
});
it("clears project and mode scopes and handles groups with no attached wires", () => {
  mount(); choose("empty"); act(() => selection.toggle()); expect(wires()).toEqual([]);
  mount({ sheetId: "another" }); expect(selection.showAllConnections).toBe(false); expect(selection.selectedGroupId).toBeNull();
  choose("cluster"); act(() => selection.toggle()); mount({ sheetId: "another", lens: "workbench" });
  expect(selection.showAllConnections).toBe(false); expect(selection.selectedGroupId).toBeNull();
});
it("Escape clears an active group overview without marking wires or changing the current Build step", () => {
  mount(); choose("cluster"); act(() => selection.toggle()); const step = build.buildStepIndex, before = [...checked];
  act(() => { document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(selection.showAllConnections).toBe(false); expect(selection.selectedGroupId).toBeNull();
  expect(build.buildStepIndex).toBe(step); expect([...checked]).toEqual(before);
});
it("keeps named group focus separate from explicit component selection", () => {
  mount({ lens: "workbench" }); choose("cluster");
  expect(selection.selectedGroupId).toBe("cluster");
  expect(componentSelection.size).toBe(0);
  expect([...selection.boardIds]).toEqual(["a", "b"]);
  act(() => selection.selectBoards(new Set(["a"])));
  expect(selection.selectedGroupId).toBeNull();
  expect([...componentSelection]).toEqual(["a"]);
  expect([...selection.boardIds]).toEqual(["a"]);
});
