// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { expect, it, vi } from "vitest";
import { computeDiagram, DEFAULT_SIMULATION_INPUT, normalizeWiringSpec, restoreStockGeometry } from "@jumperbench/core";
import { PartInspectorPanel } from "../PartInspectorPanel.js";

it("offers an explicit restore action in the inspector and clears it on repair", () => {
  const root = document.createElement("div");
  document.body.append(root);
  const noop = () => {};
  const restore = vi.fn();
  const spec = { title: "R2", boards: [{ id: "r2", kind: "resistor", pins: { left: ["A"], top: ["B"] } }] };
  const draw = (input: unknown) => {
    const computed = computeDiagram(normalizeWiringSpec(input));
    act(() => render(<PartInspectorPanel computed={computed} selectedBoard={computed.boards[0]!.board}
      selectedCount={1} simPowered={false} simInput={DEFAULT_SIMULATION_INPUT} simulation={null}
      probeMode={false} probeRedPin={null} probeBlackPin={null} multimeterReading={null}
      onToggleSimSwitch={noop} onSetSimPotPosition={noop} onSetSimGpioDrive={noop} onToggleProbeMode={noop}
      onClearProbes={noop} onResetSimControls={noop} onEditBoardInline={noop} onSaveBoardToLibrary={noop}
      onAddPin={noop} onEditPin={noop} onReorderPin={noop} onOpenBoardInfo={noop} onFlipBoard={noop}
      onDeleteBoard={noop} onFocusBoard={noop} onClearBoardSelection={noop} onRestoreGeometry={restore} />, root));
  };
  try {
    draw(spec);
    expect(root.textContent).toContain("Custom terminal positions");
    const action = () => [...root.querySelectorAll("button")].find(b => b.textContent?.trim() === "Restore stock geometry");
    act(() => action()!.click());
    expect(restore).toHaveBeenCalledWith("r2");
    draw(restoreStockGeometry(spec, ["r2"]));
    expect(action()).toBeUndefined();
  } finally {
    act(() => render(null, root));
    root.remove();
  }
});
