// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { computeDiagram, DEFAULT_SIMULATION_INPUT, normalizeWiringSpec, type PowerProfileInput } from "@jumperbench/core";
import { PowerProfileEditor } from "../PowerProfileEditor.js";
import { AddPartModal } from "../AddPartModal.js";
import { PartInspectorPanel, type PartInspectorPanelProps } from "../PartInspectorPanel.js";
import { useUserLibrary } from "../../state/useUserLibrary.js";
import type { JumperBenchBridge } from "../../bridge/types.js";

const root = document.createElement("div"); document.body.append(root);
afterEach(() => act(() => render(null, root)));
const pins = [{ id: "VCC", role: "power_vcc" as const }, { id: "GND", role: "gnd" as const }, { id: "VIO", role: "power_vcc" as const }];
const profile: PowerProfileInput = { version: 1, kind: "load", evidence: { basis: "configured" }, selectedMode: "run", modes: [
  { id: "run", label: "Operating", loads: [{ id: "main", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 3.3, minVoltageV: 3, maxVoltageV: 3.6,
    model: { type: "constant-current", typicalMa: 20, peakMa: 30 } }] },
] };
const field = (label: string) => root.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`[aria-label="${label}"]`)!;
const change = (label: string, value: string) => act(() => { const e = field(label); e.value = value; e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
const button = (text: string) => [...root.querySelectorAll<HTMLButtonElement>("button")].find(b => b.textContent?.trim() === text)!;
const click = (e: HTMLElement) => act(() => e.click());
const draw = (props: Parameters<typeof PowerProfileEditor>[0]) => act(() => render(<PowerProfileEditor {...props} />, root));

it('preserves authored directional/USB/selector paths while editing a system load, and validates canonical pins',()=>{
  const apply=vi.fn();const p:PowerProfileInput={...profile,kind:'system',converters:[],connections:[],inputPaths:[{id:'usb',fromPinId:'VIO',toPinId:'VCC',forwardVoltageV:.3,resistanceOhms:.1}],usbSource:{pinId:'VIO',returnPinId:'GND',voltageV:5,resistanceOhms:.1},exclusiveInputs:[['VIO'],['VCC']]};
  draw({pins,value:p,onApply:apply});change('Load 1 typical current (mA)','22');click(button('Apply power profile'));
  expect(apply.mock.lastCall![0]).toMatchObject({inputPaths:p.inputPaths,usbSource:p.usbSource,exclusiveInputs:p.exclusiveInputs});
  change('Directional input paths',JSON.stringify([{...p.inputPaths![0],toPinId:'missing'}]));expect(button('Apply power profile').disabled).toBe(true);
  change('Directional input paths',JSON.stringify(p.inputPaths));expect(button('Apply power profile').disabled).toBe(false);
  change('Exclusive input groups','[["VIO"],["VIO"]]');expect(button('Apply power profile').disabled).toBe(true);
});

it('allows an unspecified converter capacity and clearing an entered rating without inventing a limit',()=>{
  const apply=vi.fn();draw({pins:[{id:'VIN'},{id:'OUT'},{id:'GND',role:'gnd'}],value:{version:1,kind:'converter',input:{pinId:'VIN',returnPinId:'GND',minVoltageV:4,maxVoltageV:12},output:{pinId:'OUT',returnPinId:'GND',voltageV:3.3},topology:'linear',efficiency:1,dropoutBehavior:'track-input'},onApply:apply});
  expect(field('Converter output limit (mA)').value).toBe('');expect(button('Apply power profile').disabled).toBe(false);
  change('Converter output limit (mA)','500');click(button('Apply power profile'));expect(apply.mock.lastCall![0].output.maxCurrentMa).toBe(500);
  change('Converter output limit (mA)','');click(button('Apply power profile'));expect(apply.mock.lastCall![0].output.maxCurrentMa).toBeUndefined();
  change('Converter topology','switching');change('Conversion efficiency (0–1)','0.9');click(button('Apply power profile'));expect(apply.mock.lastCall![0].dropoutBehavior).toBeUndefined();
});

it("leaves unprofiled parts at the component default instead of inventing consumption", () => {
  const draft = vi.fn(); draw({ pins, onDraftChange: draft });
  expect(field("Power profile behavior").value).toBe("default");
  expect(draft).toHaveBeenLastCalledWith(undefined, true);
  expect(root.textContent).toContain("Missing consumption stays unknown");
  expect(root.querySelectorAll('input[type="number"]')).toHaveLength(0);
});

it("requires entered current ratings and applies validated supply and return mapping", () => {
  const apply = vi.fn(), draft = vi.fn(); draw({ pins, onApply: apply, onDraftChange: draft });
  change("Power profile behavior", "load");
  expect(button("Apply power profile").disabled).toBe(true);
  expect(draft.mock.lastCall?.[1]).toBe(false);
  change("Load 1 typical current (mA)", "20"); change("Load 1 peak current (mA)", "30");
  expect(button("Apply power profile").disabled).toBe(true);
  change("Load 1 minimum voltage (V)", "3"); change("Load 1 maximum voltage (V)", "3.6");
  expect(button("Apply power profile").disabled).toBe(false); click(button("Apply power profile"));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ version: 1, kind: "load", selectedMode: "mode1", modes: [expect.objectContaining({ loads: [expect.objectContaining({ pinId: "VCC", returnPinId: "GND", model: { type: "constant-current", typicalMa: 20, peakMa: 30 } })] })] }));
  expect(root.textContent).toContain("replaces the part's internal DC model");
});

it("rejects inverted ratings, invalid voltage ranges and missing terminals", () => {
  const apply = vi.fn(); draw({ pins, value: profile, onApply: apply });
  change("Load 1 peak current (mA)", "10"); expect(button("Apply power profile").disabled).toBe(true);
  expect(root.querySelector('[role="alert"]')?.textContent).toContain("Peak current");
  change("Load 1 peak current (mA)", "30"); change("Load 1 nominal voltage (V)", "5"); expect(button("Apply power profile").disabled).toBe(true);
  change("Load 1 nominal voltage (V)", "3.3");
  draw({ pins: pins.filter(p => p.id !== "VCC"), value: profile, onApply: apply });
  expect(button("Apply power profile").disabled).toBe(true); expect(root.querySelector('[role="alert"]')?.textContent).toContain("VCC");
  expect(apply).not.toHaveBeenCalled();
});

it("keeps explicit reference-only data visible and rejects newly unused supply terminals", () => {
  const apply = vi.fn(); draw({ pins, value: null, onApply: apply });
  expect(field("Power profile behavior").value).toBe("reference");
  click(button("Apply power profile")); expect(apply.mock.lastCall![0]).toMatchObject({ version: 1, kind: "reference" });
  draw({ pins: pins.map(pin => ({ ...pin, unused: pin.id === "VCC" })), value: profile, onApply: apply });
  expect(button("Apply power profile").disabled).toBe(true);
  expect(root.querySelector('[role="alert"]')?.textContent).toContain("unused terminal VCC");
});

it("edits named operating modes and independent supply inputs without merging them", () => {
  const apply = vi.fn(); draw({ pins, value: profile, onApply: apply });
  click(button("Add operating mode")); change("Power mode name", "Sleep");
  change("Load 1 typical current (mA)", "1"); change("Load 1 peak current (mA)", "2");
  click(button("Add supply input")); expect(button("Apply power profile").disabled).toBe(true);
  change("Load 2 supply pin", "VIO"); change("Load 2 typical current (mA)", "3"); change("Load 2 peak current (mA)", "4");
  change("Load 2 minimum voltage (V)", "3"); change("Load 2 maximum voltage (V)", "3.6");
  expect(button("Apply power profile").disabled).toBe(true);
  change("Power profile operating mode", "run");
  expect(field("Load 2 supply pin").value).toBe("VIO");
  change("Load 2 typical current (mA)", "3"); change("Load 2 peak current (mA)", "4");
  change("Load 2 minimum voltage (V)", "3"); change("Load 2 maximum voltage (V)", "3.6");
  change("Power profile operating mode", "mode1");
  click(button("Apply power profile"));
  const saved = apply.mock.lastCall![0]; expect(saved.modes).toHaveLength(2); expect(saved.selectedMode).toBe("mode1");
  expect(saved.modes[0].loads[0].model.typicalMa).toBe(20); expect(saved.modes[1].label).toBe("Sleep");
  expect(saved.modes[1].loads.map((load: { pinId: string }) => load.pinId)).toEqual(["VCC", "VIO"]);
  expect(saved.modes[0].loads.map((load: { pinId: string }) => load.pinId)).toEqual(["VCC", "VIO"]);
});

it("validates constant-power/resistance parameters and evidence provenance", () => {
  const apply = vi.fn(); draw({ pins, value: profile, onApply: apply, stock: true });
  change("Load 1 model", "constant-power"); change("Load 1 typical power (mW)", "66"); change("Load 1 peak power (mW)", "99");
  change("Power profile evidence basis", "documented"); expect(button("Apply power profile").disabled).toBe(true);
  change("Power profile source", "https://example.test/datasheet.pdf#page=8"); change("Power profile conditions", "3.3V, 25C, selected operating mode");
  click(button("Apply power profile")); expect(apply.mock.lastCall![0].evidence).toMatchObject({ basis: "documented", conditions: "3.3V, 25C, selected operating mode" });
  change("Load 1 model", "resistance"); change("Load 1 resistance (Ω)", "0"); expect(button("Apply power profile").disabled).toBe(true);
  change("Load 1 resistance (Ω)", "330"); click(button("Apply power profile"));
  expect(apply.mock.lastCall![0].modes[0].loads[0].model).toEqual({ type: "resistance", resistanceOhms: 330 });
  expect(root.textContent).toContain("do not alter the manufacturer catalog");
});

it("authors a converter with explicit efficiency and quiescent-loss semantics", () => {
  const apply = vi.fn(); draw({ pins: [{ id: "VIN" }, { id: "GND" }, { id: "OUT" }], defaultVoltageV: 5, onApply: apply });
  change("Power profile behavior", "converter"); change("Converter minimum input (V)", "4.5"); change("Converter maximum input (V)", "12");
  change("Converter output voltage (V)", "3.3"); change("Converter output limit (mA)", "500"); change("Conversion efficiency (0–1)", "0.9");
  click(button("Apply power profile")); expect(apply.mock.lastCall![0]).toMatchObject({ kind: "converter", input: { pinId: "VIN", returnPinId: "GND" }, output: { pinId: "OUT", returnPinId: "GND", voltageV: 3.3 }, efficiency: .9, quiescentMa: 0 });
  change("Conversion efficiency (0–1)", "1.1"); expect(button("Apply power profile").disabled).toBe(true);
  expect(root.textContent).toContain("measured overall efficiency");
});

it("adds and saves a profiled custom board with its original kind and pins", () => {
  const added = vi.fn(), saved = vi.fn();
  act(() => render(<AddPartModal userLibrary={[]} onAddPart={added} onSaveSpecToLibrary={saved} onDeleteLibraryItem={() => {}} onImportLibraryJson={() => true} onClose={() => {}} />, root));
  click(button("Custom")); change("Power profile behavior", "load");
  expect(root.querySelector<HTMLButtonElement>('button[data-local-submit]')!.disabled).toBe(true);
  change("Load 1 typical current (mA)", "20"); change("Load 1 peak current (mA)", "40");
  change("Load 1 minimum voltage (V)", "3"); change("Load 1 maximum voltage (V)", "3.6");
  click(root.querySelector<HTMLButtonElement>('button[data-local-submit]')!);
  expect(added).toHaveBeenCalledOnce(); expect(saved).toHaveBeenCalledOnce();
  expect(added.mock.calls[0]![0]).toMatchObject({ kind: "module", pins: { left: ["VCC", "GND", "SDA", "SCL"] }, powerProfile: { kind: "load" } });
  expect(saved.mock.calls[0]![0]).toEqual(added.mock.calls[0]![0]);
});

it("applies the profile from Inspector through the ordinary board patch callback", () => {
  const computed = computeDiagram(normalizeWiringSpec({ title: "Inspector", boards: [{ id: "custom", kind: "module", name: "Custom", pins: { left: ["VCC", "GND"] }, powerProfile: profile }] }));
  const patch = vi.fn(); const noop = () => {};
  const props: PartInspectorPanelProps = { computed, selectedBoard: computed.boards[0]!.board, selectedCount: 1, simPowered: false, simInput: DEFAULT_SIMULATION_INPUT, simulation: null,
    probeMode: false, probeRedPin: null, probeBlackPin: null, multimeterReading: null, onToggleSimSwitch: noop, onSetSimPotPosition: noop, onSetSimGpioDrive: noop,
    onToggleProbeMode: noop, onClearProbes: noop, onResetSimControls: noop, onEditBoardInline: patch, onSaveBoardToLibrary: noop, onAddPin: noop, onEditPin: noop,
    onReorderPin: noop, onOpenBoardInfo: noop, onFlipBoard: noop, onDeleteBoard: noop, onFocusBoard: noop, onClearBoardSelection: noop };
  act(() => render(<PartInspectorPanel {...props} />, root));
  change("Load 1 typical current (mA)", "21"); click(button("Apply power profile"));
  expect(patch).toHaveBeenCalledWith("custom", expect.objectContaining({ powerProfile: expect.objectContaining({ kind: "load" }) }));
  change("Power profile behavior", "default"); click(button("Apply power profile")); expect(patch).toHaveBeenLastCalledWith("custom", { powerProfile: undefined });
});

it("rejects invalid library power mappings atomically and preserves a valid profile round trip", () => {
  const bridge = { loadLocalLibrary: () => [], saveUserLibrary: vi.fn() } as unknown as JumperBenchBridge, toast = vi.fn();
  let library!: ReturnType<typeof useUserLibrary>;
  function Harness() { library = useUserLibrary(bridge, toast); return null; }
  act(() => render(<Harness />, root));
  const item = { id: "custom", label: "Custom", savedAt: "2026-12-10T00:00:00Z", spec: { kind: "module", pins: { left: ["VCC", "GND"] }, powerProfile: profile } };
  const invalid = structuredClone(item); invalid.spec.pins.left = ["OTHER", "GND"];
  let result = true; act(() => { result = library.importLibraryJson(JSON.stringify({ items: [item, invalid] })); });
  expect(result).toBe(false); expect(bridge.saveUserLibrary).not.toHaveBeenCalled(); expect(library.userLibrary).toHaveLength(0);
  act(() => { result = library.importLibraryJson(JSON.stringify({ items: [item] })); });
  expect(result).toBe(true); expect(library.userLibrary[0]!.spec.powerProfile).toEqual(profile);
  const board = normalizeWiringSpec({ title: "Saved", boards: [{ id: "part", ...library.userLibrary[0]!.spec }] }).boards[0]!;
  act(() => library.saveNormalizedBoardToLibrary(board)); expect(library.userLibrary[0]!.spec.powerProfile).toEqual(profile);
});

it("hides obsolete electrical property controls when a profile replaces a bench supply", () => {
  const loadProfile: PowerProfileInput = { version: 1, kind: "load", selectedMode: "run", modes: [{ id: "run", loads: [{ id: "main", pinId: "V5", returnPinId: "GND", nominalVoltageV: 5, minVoltageV: 4.5, maxVoltageV: 5.5, model: { type: "constant-current", typicalMa: 10, peakMa: 20 } }] }] };
  const computed = computeDiagram(normalizeWiringSpec({ title: "Overridden supply", boards: [{ id: "supply", catalogId: "bench-psu", powerProfile: loadProfile }] }));
  const noop = () => {};
  const props: PartInspectorPanelProps = { computed, selectedBoard: computed.boards[0]!.board, selectedCount: 1, simPowered: false, simInput: DEFAULT_SIMULATION_INPUT, simulation: null,
    probeMode: false, probeRedPin: null, probeBlackPin: null, multimeterReading: null, onToggleSimSwitch: noop, onSetSimPotPosition: noop, onSetSimGpioDrive: noop,
    onToggleProbeMode: noop, onClearProbes: noop, onResetSimControls: noop, onEditBoardInline: noop, onSaveBoardToLibrary: noop, onAddPin: noop, onEditPin: noop,
    onReorderPin: noop, onOpenBoardInfo: noop, onFlipBoard: noop, onDeleteBoard: noop, onFocusBoard: noop, onClearBoardSelection: noop };
  act(() => render(<PartInspectorPanel {...props} />, root));
  expect(field("Load 1 typical current (mA)")).not.toBeNull();
  expect(root.querySelector('[aria-label="USB output"]')).toBeNull();
  expect(root.querySelector('[aria-label="USB current limit"]')).toBeNull();
  expect(root.querySelector('[aria-label="Output voltage (V)"]')).toBeNull();
  expect(root.querySelector('[aria-label="Reset component to defaults"]')).toBeNull();
});

it("validates template-only library records without overriding inherited board identity", () => {
  const bridge = { loadLocalLibrary: () => [], saveUserLibrary: vi.fn() } as unknown as JumperBenchBridge;
  let library!: ReturnType<typeof useUserLibrary>;
  function Harness() { library = useUserLibrary(bridge, () => {}); return null; }
  act(() => render(<Harness />, root));
  act(() => { library.importLibraryJson(JSON.stringify([{ label: "Uno template", spec: { template: "arduino/uno-r3" } }])); });
  const saved = library.userLibrary[0]!.spec;
  expect(saved.kind).toBeUndefined(); expect(saved.visual).toBeUndefined(); expect(saved.position).toBeUndefined();
  const board = normalizeWiringSpec({ title: "Inherited", boards: [{ id: "uno", ...saved }] }).boards[0]!;
  expect(board.kind).toBe("mcu"); expect(board.visual).toBe("arduino-uno");
});
