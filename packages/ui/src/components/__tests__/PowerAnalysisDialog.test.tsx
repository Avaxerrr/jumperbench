// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { DEFAULT_SIMULATION_INPUT, normalizeWiringSpec, simulateDiagram, type WiringSpecInput } from "@jumperbench/core";
import { PowerAnalysisDialog } from "../PowerAnalysisDialog.js";

const root = document.createElement("div"); document.body.append(root);
afterEach(() => act(() => render(null, root)));
const circuit: WiringSpecInput = { title: "Scenario UI reference", boards: [
  { id: "source", kind: "psu", voltage: "5V", props: { outputVoltageV: 5, maxCurrentA: 1 }, pins: { right: ["VCC", "GND"] } },
  { id: "load", kind: "module", pins: { left: ["VCC", "GND"] }, powerProfile: { version: 1, kind: "load", selectedMode: "idle", modes: [
    { id: "idle", loads: [{ id: "main", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 5, minVoltageV: 4, maxVoltageV: 6, model: { type: "constant-current", typicalMa: 100, peakMa: 100 } }] },
    { id: "active", loads: [{ id: "main", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 5, minVoltageV: 4, maxVoltageV: 6, model: { type: "constant-current", typicalMa: 200, peakMa: 200 } }] },
  ] } },
], wires: [{ from: "source.VCC", to: "load.VCC", electrical: { resistanceOhms: .2 } }, { from: "load.GND", to: "source.GND" }] };
const context = { circuit, input: { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true } };
const button = (name: string) => [...root.querySelectorAll<HTMLButtonElement>("button")].find(element => element.textContent?.trim() === name)!;
const change = (label: string, value: string) => act(() => { const element = root.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`[aria-label="${label}"]`)!; element.value = value; element.dispatchEvent(new Event(element.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
const click = (name: string) => act(() => button(name).click());
const draw = () => act(() => render(<PowerAnalysisDialog context={context} onClose={() => {}} />, root));

it("runs native mode events on a frozen circuit and invalidates prior results when scenario settings change", async () => {
  const original = JSON.stringify(circuit); draw(); change("Scenario duration (s)", "2"); change("Sample interval (s)", "1"); click("Add scenario event"); change("Event 1 time (s)", "1"); change("Event 1 value", "active"); click("Run scenario");
  await vi.waitFor(() => expect(root.querySelector('[aria-label="Scenario results"]')).not.toBeNull());
  expect(root.textContent).toContain("3 operating points"); expect(root.querySelectorAll('[aria-label="Scenario results"] tbody tr')).toHaveLength(3);
  expect(JSON.stringify(circuit)).toBe(original);
  change("Scenario duration (s)", "3"); expect(root.querySelector('[aria-label="Scenario results"]')).toBeNull();
});

it("rejects excessive sample counts and supports cancelling after the current operating point", async () => {
  draw(); change("Scenario duration (s)", "10000"); change("Sample interval (s)", "1"); expect(button("Run scenario").disabled).toBe(true);
  expect(root.textContent).toContain("2000 samples"); change("Scenario duration (s)", "1000"); click("Run scenario"); click("Cancel scenario");
  await vi.waitFor(() => expect(root.textContent).toContain("Scenario cancelled after the current operating point"));
  expect(button("Run scenario").disabled).toBe(false);
});

it("keeps invalid imports from becoming comparisons and recovers from invalid tolerance settings", () => {
  draw(); change("Measurement records (JSON)", '{"fake":true}'); expect(button("Compare measurements").disabled).toBe(true);
  const source = simulateDiagram(normalizeWiringSpec(circuit), context.input).sourcePower![0]!;
  change("Measurement records (JSON)", JSON.stringify([{ sourcePinRef: source.pinRef, voltageV: source.voltageV, currentMa: source.currentMa, powerMw: source.powerMw,
    basis: "synthetic", conditions: "Software fixture only", equipment: "Synthetic reference" }]));
  expect(root.textContent).toContain("0 measured, 1 synthetic");
  change("Current tolerance (%)", "-1"); expect(button("Compare measurements").disabled).toBe(true);
  change("Current tolerance (%)", "5"); expect(button("Compare measurements").disabled).toBe(false); click("Compare measurements");
  expect(root.textContent).toContain("Within selected tolerances");
  change("Current tolerance (%)", "10"); expect(root.querySelector('[aria-label="Measurement comparison"]')).toBeNull();
});

it("exports recorded scenario results with the exact wire model and explicit synthetic measurement provenance", async () => {
  const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:power-validation"), revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const clicks = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  try { draw(); change("Scenario duration (s)", "1"); click("Run scenario"); await vi.waitFor(() => expect(root.querySelector('[aria-label="Scenario results"]')).not.toBeNull()); click("Export validation report");
    const blob = create.mock.lastCall![0] as Blob; const text = await blob.text(); const report = JSON.parse(text);
    expect(report.circuit.wires[0].electrical).toEqual({ resistanceOhms: .2 }); expect(report.timeline.samples).toHaveLength(2); expect(report.simulationInput.powered).toBe(true); expect(report.scope).toContain("no compiled firmware emulation"); expect(report.appBuild).toBeTruthy();
  } finally { create.mockRestore(); revoke.mockRestore(); clicks.mockRestore(); }
});


it("validates device commands, runs property events, and clears stale results after editing advanced JSON", async () => {
  draw(); change("Scenario duration (s)", "2");
  change("Advanced scenario events (JSON)", '{"not":"an array"}'); expect(button("Run scenario").disabled).toBe(true);
  change("Advanced scenario events (JSON)", JSON.stringify([{timeSeconds:1,componentProps:{source:{outputVoltageV:4.5}}}]));
  expect(button("Run scenario").disabled).toBe(false); click("Run scenario");
  await vi.waitFor(() => expect(root.querySelector('[aria-label="Scenario results"]')).not.toBeNull());
  change("Advanced scenario events (JSON)", "["); expect(root.querySelector('[aria-label="Scenario results"]')).toBeNull(); expect(button("Run scenario").disabled).toBe(true);
});
