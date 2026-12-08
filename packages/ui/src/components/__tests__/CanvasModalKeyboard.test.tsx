// @vitest-environment happy-dom
import { render } from "preact";
import { useState } from "preact/hooks";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { computeDiagram, normalizeWiringSpec } from "@jumperbench/core";
import { useCanvasInteraction } from "../canvas/useCanvasInteraction.js";
import { ShortcutsModal } from "../ShortcutsModal.js";

const root = document.createElement("div"); document.body.append(root);
afterEach(() => act(() => render(null, root)));
const computed = computeDiagram(normalizeWiringSpec({ title: "Modal keyboard ownership", boards: [{ id: "r", kind: "resistor" }], wires: [] }));
const cleared = vi.fn(), deleted = vi.fn();
let select: (ids: Set<string>) => void, openHelp: () => void;
function Harness() {
  const [selected, setSelected] = useState(new Set<string>()), [help, setHelp] = useState(false);
  select = setSelected; openHelp = () => setHelp(true);
  useCanvasInteraction({ sheetId: "one", savedViewport: null, onViewportChange() {}, computed, lens: "workbench", effectiveDragLocked: true,
    selectedWireId: null, selectedBoardIds: selected, setSelectedBoardIds: setSelected,
    onClearConnections: () => { cleared(); setSelected(new Set()); }, onMoveBoards() {}, onDeleteBoards: deleted,
    onFlipBoard() {}, onBreakWire() {}, onBreakWires() {}, onOpenAddPart() {}, onToggleShortcuts: openHelp });
  return <>{help && <ShortcutsModal onClose={() => setHelp(false)} />}</>;
}
it("leaves canvas selection intact while Escape closes a body-focused Help dialog", () => {
  cleared.mockClear(); act(() => render(<Harness />, root));
  act(() => select(new Set(["r"]))); act(openHelp);
  expect(root.querySelector('[role="dialog"]')).not.toBeNull();
  act(() => { document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
  expect(root.querySelector('[role="dialog"]')).toBeNull(); expect(cleared).not.toHaveBeenCalled();
  act(() => { document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
  expect(cleared).toHaveBeenCalledOnce();
});
