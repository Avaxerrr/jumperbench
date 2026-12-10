// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { PowerProfileEditor } from "../PowerProfileEditor.js";
import { WireElectricalEditor } from "../WireElectricalEditor.js";
import { PowerSupportBadge } from "../PowerSupportBadge.js";
import { AddPartModal } from "../AddPartModal.js";
import type { PowerProfileInput } from "@jumperbench/core";

const root = document.createElement("div"); document.body.append(root);
afterEach(() => act(() => render(null, root)));
const pins = [{ id: "VIN", role: "power_vin" as const }, { id: "GND", role: "gnd" as const }, { id: "3V3", role: "power_3v3" as const }, { id: "USB", role: "usb_power" as const }, { id: "IO1", role: "gpio" as const }];
const system: PowerProfileInput = { version: 1, kind: "system", selectedMode: "run", evidence: { basis: "configured", conditions: "Synthetic authoring reference" },
  modes: [{ id: "run", loads: [{ id: "own", pinId: "3V3", returnPinId: "GND", nominalVoltageV: 3.3, minVoltageV: 3, maxVoltageV: 3.6, model: { type: "unknown", reason: "Assembly consumption has not been measured" } }] }],
  connections: [{ fromPinId: "USB", toPinId: "VIN", resistanceOhms: .1 }], converters: [{ id: "ldo", input: { pinId: "VIN", returnPinId: "GND", minVoltageV: 4.5, maxVoltageV: 12 }, output: { pinId: "3V3", returnPinId: "GND", voltageV: 3.3, maxCurrentMa: 500 }, efficiency: .9 }],
  logic: { supplyPinId: "3V3", returnPinId: "GND", minVoltageV: 3, maxVoltageV: 3.6 } };
const button = (name: string) => [...root.querySelectorAll<HTMLButtonElement>("button")].find(element => element.textContent?.trim() === name)!;
const field = (label: string) => root.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`[aria-label="${label}"]`)!;
const change = (label: string, value: string) => act(() => { const element = field(label); element.value = value; element.dispatchEvent(new Event(element.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
const click = (name: string) => act(() => button(name).click());

it("edits a combined board system without losing its own unknown load, converter, copper or GPIO supply", () => {
  const apply = vi.fn(); act(() => render(<PowerProfileEditor value={system} pins={pins} onApply={apply} />, root));
  expect(field("Power profile behavior").value).toBe("system");
  change("Load 1 unknown reason", "Unknown assembly draw remains explicit");
  click("Apply power profile");
  const saved = apply.mock.lastCall![0];
  expect(saved).toMatchObject({ kind: "system", converters: [{ id: "ldo" }], connections: [{ fromPinId: "USB", toPinId: "VIN" }], logic: { supplyPinId: "3V3" } });
  expect(saved.modes[0].loads[0].model).toEqual({ type: "unknown", reason: "Unknown assembly draw remains explicit" });
  expect(root.textContent).toContain("explicitly supplied manual GPIO");
});

it("switches a system stage to linear regulation while retaining thermal data and removing switching-only parameters", () => {
  const value = structuredClone(system); if (value.kind !== "system") throw new Error("Fixture");
  value.converters![0]!.characteristics = { thermal: { ambientC: 25, thermalResistanceCPerW: 40, maxTemperatureC: 100 }, ripple: { inductanceUh: 22, outputCapacitanceUf: 100, esrOhms: .02, switchingFrequencyKhz: 400 }, efficiencyCurve: [{ outputCurrentMa: 0, efficiency: .8 }, { outputCurrentMa: 500, efficiency: .9 }] };
  const apply = vi.fn(); act(() => render(<PowerProfileEditor value={value} pins={pins} onApply={apply} />, root));
  change("Stage 1 topology", "linear"); click("Apply power profile");
  expect(apply.mock.lastCall![0].converters[0]).toMatchObject({ topology: "linear", efficiency: 1, characteristics: { thermal: { ambientC: 25 } } });
  expect(apply.mock.lastCall![0].converters[0].characteristics).not.toHaveProperty("ripple");
  expect(field("Stage 1 efficiency (0–1)")).toBeNull();
});

it("blocks malformed advanced model JSON immediately and recovers without dropping the stored profile", () => {
  const apply = vi.fn(), draft = vi.fn(); act(() => render(<PowerProfileEditor value={system} pins={pins} onApply={apply} onDraftChange={draft} />, root));
  change("Load 1 startup model", "{");
  expect(button("Apply power profile").disabled).toBe(true); expect(draft.mock.lastCall![1]).toBe(false);
  change("Power mode name", "Operating scenario"); expect(button("Apply power profile").disabled).toBe(true);
  change("Load 1 startup model", '{"durationMs":100,"currentMultiplier":2}'); click("Apply power profile");
  expect(apply.mock.lastCall![0].modes[0].loads[0].startup).toEqual({ durationMs: 100, currentMultiplier: 2 });
});

it("authors a battery curve with explicit pack data and rejects a missing or non-object model without crashing", () => {
  const apply = vi.fn(); act(() => render(<PowerProfileEditor pins={pins} onApply={apply} />, root));
  change("Power profile behavior", "battery"); expect(button("Apply power profile").disabled).toBe(true);
  change("Battery model and open-circuit curve", "null"); expect(button("Apply power profile").disabled).toBe(true);
  change("Battery model and open-circuit curve", JSON.stringify({ capacityMah: 2000, initialSoc: .8, internalResistanceOhms: .1, ocvCurve: [{ soc: 0, voltageV: 3 }, { soc: 1, voltageV: 4.2 }], maxDischargeMa: 500 }));
  click("Apply power profile"); expect(apply.mock.lastCall![0]).toMatchObject({ kind: "battery", model: { capacityMah: 2000, initialSoc: .8, maxDischargeMa: 500 } });
  change("Battery model and open-circuit curve", ""); expect(button("Apply power profile").disabled).toBe(true);
});

it("supports copper AWG and direct wire resistance with atomic validation and an explicit default reset", () => {
  const apply = vi.fn(); act(() => render(<WireElectricalEditor onApply={apply} />, root));
  change("Wire resistance model", "awg"); expect(button("Apply wire model").disabled).toBe(true);
  change("Conductor length (m)", "1"); change("Copper AWG", "22"); click("Apply wire model");
  expect(apply.mock.lastCall![0]).toMatchObject({ lengthM: 1, awg: 22, temperatureC: 20, contactResistanceOhms: 0 });
  change("Wire resistance model", "resistance"); change("Conductor resistance (Ω)", "0"); expect(button("Apply wire model").disabled).toBe(true);
  change("Conductor resistance (Ω)", ".2"); click("Apply wire model"); expect(apply.mock.lastCall![0]).toMatchObject({ resistanceOhms: .2 });
  expect(apply.mock.lastCall![0]).not.toHaveProperty("awg");
  change("Wire resistance model", "default"); click("Apply wire model"); expect(apply).toHaveBeenLastCalledWith(null);
});

it("refreshes an open wire editor after MCP changes or undo while retaining drafts during unchanged-parent renders", () => {
  const apply = vi.fn();
  act(() => render(<WireElectricalEditor value={{ resistanceOhms: .2 }} onApply={apply} />, root));
  change("Conductor resistance (Ω)", ".3");
  act(() => render(<WireElectricalEditor value={{ resistanceOhms: .2 }} onApply={apply} />, root));
  expect(field("Conductor resistance (Ω)").value).toBe("0.3");
  act(() => render(<WireElectricalEditor value={{ resistanceOhms: .8 }} onApply={apply} />, root));
  expect(field("Conductor resistance (Ω)").value).toBe("0.8");
  expect(root.textContent).toContain("0.8000 Ω");
  act(() => render(<WireElectricalEditor value={{ lengthM: 1, awg: 22 }} onApply={apply} />, root));
  expect(field("Wire resistance model").value).toBe("awg"); expect(field("Copper AWG").value).toBe("22");
  act(() => render(<WireElectricalEditor value={undefined} onApply={apply} />, root));
  expect(field("Wire resistance model").value).toBe("default");
  click("Apply wire model"); expect(apply).toHaveBeenLastCalledWith(null);
});

it("keeps malformed advanced drafts and their validation scoped to the correct operating mode", () => {
  const value = structuredClone(system); if (value.kind !== "system") throw new Error("Fixture");
  value.modes.push({ ...value.modes[0]!, id: "sleep", loads: structuredClone(value.modes[0]!.loads) });
  const apply = vi.fn(); act(() => render(<PowerProfileEditor value={value} pins={pins} onApply={apply} />, root));
  change("Load 1 startup model", "{"); change("Power profile operating mode", "sleep");
  expect(field("Load 1 startup model").value).toBe("");
  expect(button("Apply power profile").disabled).toBe(true); expect(root.querySelector('[role="alert"]')?.textContent).toContain("Mode run");
  change("Power profile operating mode", "run"); expect(field("Load 1 startup model").value).toBe("{");
  change("Load 1 startup model", '{"durationMs":100,"currentMultiplier":2}'); change("Power profile operating mode", "sleep");
  expect(field("Load 1 startup model").value).toBe(""); click("Apply power profile");
  expect(apply.mock.lastCall![0].modes.find((mode: { id: string }) => mode.id === "run").loads[0].startup).toEqual({ durationMs: 100, currentMultiplier: 2 });
  expect(apply.mock.lastCall![0].modes.find((mode: { id: string }) => mode.id === "sleep").loads[0].startup).toBeUndefined();
});

it("clears only the removed mode's malformed advanced draft when that mode is deleted", () => {
  const value = structuredClone(system); if (value.kind !== "system") throw new Error("Fixture");
  value.modes.push({ ...value.modes[0]!, id: "sleep", loads: structuredClone(value.modes[0]!.loads) });
  const apply = vi.fn(); act(() => render(<PowerProfileEditor value={value} pins={pins} onApply={apply} />, root));
  change("Load 1 startup model", "{"); click("Remove operating mode");
  expect(field("Power profile operating mode").value).toBe("sleep"); expect(button("Apply power profile").disabled).toBe(false);
  click("Apply power profile"); expect(apply.mock.lastCall![0].modes).toHaveLength(1);
});

it("describes configured and reference support without claiming measured hardware coverage", () => {
  act(() => render(<PowerSupportBadge part={{ kind: "module", powerProfile: system }} expanded />, root));
  expect(root.querySelector('[data-power-support="estimated"]')).not.toBeNull(); expect(root.textContent).toContain("not a measured hardware result");
  act(() => render(<PowerSupportBadge part={{ kind: "module", powerProfile: { version: 1, kind: "reference", reason: "Pinout only" } }} />, root));
  expect(root.querySelector('[data-power-support="reference"]')?.textContent).toBe("Wiring reference");
});

it("filters reusable boards by actual power support and keeps their profiles unchanged when added", () => {
  const add = vi.fn(), items = [{ id: "system", label: "Configured system", savedAt: "2026-12-10", spec: { kind: "module", powerProfile: system } },
    { id: "reference", label: "Reference system", savedAt: "2026-12-10", spec: { kind: "module", powerProfile: { version: 1 as const, kind: "reference" as const, reason: "Pinout only" } } }];
  act(() => render(<AddPartModal userLibrary={items} onAddPart={add} onSaveSpecToLibrary={() => {}} onDeleteLibraryItem={() => {}} onImportLibraryJson={() => false} onClose={() => {}} />, root));
  change("Power support filter", "reference"); expect(root.textContent).toContain("Reference system"); expect(root.textContent).not.toContain("Configured system");
  click("Add"); expect(add.mock.lastCall![0].powerProfile).toEqual(items[1]!.spec.powerProfile);
});

it("cannot add an old selected catalog part after the search hides it", () => {
  const add = vi.fn(); act(() => render(<AddPartModal userLibrary={[]} onAddPart={add} onSaveSpecToLibrary={() => {}} onDeleteLibraryItem={() => {}} onImportLibraryJson={() => false} onClose={() => {}} />, root));
  change("Search components", "no-component-matches-this-search-34851");
  const addButton = [...root.querySelectorAll<HTMLButtonElement>("button")].find(element => element.textContent?.trim().startsWith("Add "))!;
  expect(addButton.disabled).toBe(true); act(() => addButton.click()); expect(add).not.toHaveBeenCalled();
});
