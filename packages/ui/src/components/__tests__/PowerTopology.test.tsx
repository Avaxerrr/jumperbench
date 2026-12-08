// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeAll, expect, it } from "vitest";
import { computeDiagram, DEFAULT_SIMULATION_INPUT, normalizeWiringSpec, registerPartPackage } from "@jumperbench/core";
import { topologyExample } from "../../../../core/src/parts/examples/topology.example.js";
import { PartInspectorPanel, type PartInspectorPanelProps } from "../PartInspectorPanel.js";

const root = document.createElement("div");
document.body.append(root);
afterEach(() => render(null, root));
beforeAll(() => {
  registerPartPackage(topologyExample);
  registerPartPackage({ components: [{ kind: "ui-topology-load", label: "Rated load", defaultPins: { left: [{ id: "VCC", role: "power_vcc" }] },
    power: { draw: () => ({ typicalMa: 200, peakMa: 200 }) } }] });
});

it("updates registered conductive power paths when live switch state changes", () => {
  const computed = computeDiagram(normalizeWiringSpec({ title: "Live power path", boards: [
    { id: "source", kind: "example-topology-source" }, { id: "bridge", kind: "example-topology-bridge" }, { id: "load", kind: "ui-topology-load" },
  ], wires: [{ from: "source.A", to: "bridge.A_IN" }, { from: "bridge.A_OUT", to: "load.VCC" }] }));
  const noop = () => {};
  const props: PartInspectorPanelProps = {
    computed, selectedBoard: null, selectedCount: 0, simPowered: false,
    simInput: { ...DEFAULT_SIMULATION_INPUT, switchClosed: { bridge: true } }, simulation: null,
    probeMode: false, probeRedPin: null, probeBlackPin: null, multimeterReading: null,
    onToggleSimSwitch: noop, onSetSimPotPosition: noop, onSetSimGpioDrive: noop, onToggleProbeMode: noop,
    onClearProbes: noop, onResetSimControls: noop, onEditBoardInline: noop, onSaveBoardToLibrary: noop,
    onAddPin: noop, onEditPin: noop, onReorderPin: noop, onOpenBoardInfo: noop, onFlipBoard: noop,
    onDeleteBoard: noop, onFocusBoard: noop, onClearBoardSelection: noop,
  };
  act(() => render(<PartInspectorPanel {...props} />, root));
  expect(root.textContent).toContain("200 / 100 mA");
  act(() => render(<PartInspectorPanel {...props} simInput={{ ...props.simInput, switchClosed: { bridge: false } }} />, root));
  expect(root.textContent).not.toContain("200 / 100 mA");
});
