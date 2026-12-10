// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { computeDiagram, DEFAULT_SIMULATION_INPUT, normalizeWiringSpec, type PowerAccountingReport, type PowerBudgetReport, type PowerSourceAccount, type SimulationResult } from "@jumperbench/core";
import { DynamicPowerBudgetCard } from "../PowerBudgetCard.js";
import { createPowerAnalysisReport } from "../AccountingPowerBudgetCard.js";
import { TopBar } from "../TopBar.js";

const root = document.createElement("div"); document.body.append(root);
afterEach(() => act(() => render(null, root)));
const source = (id: string, extra: Partial<PowerSourceAccount> = {}): PowerSourceAccount => ({ id, boardId: id, boardName: `Supply ${id}`, pinId: "OUT", returnPinId: "GND", pinRef: `${id}.OUT`, returnRef: `${id}.GND`, voltageV: 5, kind: "source", primary: true, limitMa: 500,
  basis: "configured", typicalMa: 73.3333, peakMa: 146.6667, typicalMw: 366.6667, peakMw: 733.3333, complete: true, loadIds: [], ...extra });
const accounting = (extra: Partial<PowerAccountingReport> = {}): PowerAccountingReport => ({ sources: [source("usb"), source("buck", { primary: false, kind: "converter", voltageV: 3.3, typicalMa: 100, peakMa: 200, typicalMw: 330, peakMw: 660 })],
  loads: [], unknownLoads: [], issues: [], typicalInputMw: 366.6667, peakInputMw: 733.3333, complete: true, ...extra });
const budget = (value: PowerAccountingReport): PowerBudgetReport => ({ totalTypicalMa: 9999, totalPeakMa: 9999, rails: [], activeSources: [], accounting: value });
const simulation: SimulationResult = { powered: true, totalCurrentMa: 9999, totalInputPowerMw: 350, sourcePower: [], converged: true, profileValidity: { valid: true, issues: [] }, pinVoltages: {}, pinIslandIds: {}, wireStates: {}, boardStates: {}, shortCircuit: false, alerts: [] };
const draw = (value: PowerAccountingReport, sim = simulation, focus = vi.fn()) => act(() => render(<DynamicPowerBudgetCard budget={budget(value)} simPowered simulation={sim} onFocusBoard={focus} />, root));
const click = (e: HTMLElement) => act(() => e.click());
const findButton = (name: string) => [...root.querySelectorAll<HTMLButtonElement>("button")].find(b => b.textContent?.trim() === name)!;

it("uses primary input watts and never adds converter output power or mixed mA to the system total", () => {
  draw(accounting());
  expect(root.querySelector(".jb-power-estimate")?.textContent).toBe("Input plan: 0.367–0.733 W");
  expect(root.querySelector(".jb-power-live")?.textContent).toBe("0.35 W DC modeled");
  expect(root.textContent).not.toContain("9999");
  expect(root.querySelectorAll(".jb-insp-source-chip")).toHaveLength(1);
  expect(root.textContent).toContain("Converter output plan: 3.3 V relative to GND. 100–200 mA");
  expect(root.textContent).toContain("Do not add the rail rows together");
});

it("marks incomplete planning and keeps unknown reasons behind one compact disclosure", () => {
  const focus = vi.fn(); draw(accounting({ complete: false, unknownLoads: [{ boardId: "unknown", boardName: "Unrated module", reason: "Reference pinout has no consumption model" }] }), simulation, focus);
  expect(root.querySelector(".jb-power-estimate")?.textContent).toContain("Known input plan");
  expect(root.querySelector(".jb-power-estimate")?.textContent).toContain("incomplete");
  const unknown = root.querySelector<HTMLDetailsElement>(".jb-power-unknown")!;
  expect(unknown.open).toBe(false); expect(unknown.querySelector("summary")?.textContent).toBe("1 part has incomplete power data");
  expect(unknown.textContent).toContain("not treated as zero");
  expect(unknown.textContent).toContain("Reference pinout has no consumption model");
  expect(root.querySelector(".jb-power-live")?.className).not.toContain("jb-text-success");
  click(findButton("Unrated module")); expect(focus).toHaveBeenCalledWith("unknown");
});

it("always exposes overloaded source ports and expands the remaining rail rows", () => {
  const sources = Array.from({ length: 6 }, (_, i) => source(`s${i}`, i > 1 ? { limitMa: 50 } : {}));
  draw(accounting({ sources }));
  expect(root.querySelectorAll(".jb-power-rail")).toHaveLength(4);
  expect(root.querySelectorAll(".jb-power-flag")).toHaveLength(4);
  expect([...root.querySelectorAll(".jb-power-flag")].every(e => e.textContent === "Over limit")).toBe(true);
  click(findButton("Show 2 more rails")); expect(root.querySelectorAll(".jb-power-rail")).toHaveLength(6);
  click(findButton("Show fewer rails")); expect(root.querySelectorAll(".jb-power-rail")).toHaveLength(4);
});

it("retains profile provenance, operating conditions, disconnected loads and issue details", () => {
  const value = accounting({ sources: [source("usb", { loadIds: ["load"] })], loads: [
    { id: "load", boardId: "load", boardName: "Radio", pinId: "VCC", returnPinId: "GND", sourceId: "usb", status: "connected", typicalMw: 100, peakMw: 200, basis: "documented", modeId: "tx", modelType: "constant-current", evidence: { basis: "documented", source: "datasheet page 8", conditions: "3.3V, 25C, TX" } },
    { id: "open", boardId: "open", boardName: "Switched sensor", pinId: "VIN", returnPinId: "GND", status: "disconnected", basis: "configured" },
  ], issues: [{ boardId: "load", code: "ambiguous-supply", message: "Review source selection" }] });
  draw(value);
  expect(root.textContent).toContain("datasheet page 8"); expect(root.textContent).toContain("3.3V, 25C, TX");
  expect(root.textContent).toContain("mode tx"); expect(root.textContent).toContain("1 disconnected load");
  expect(root.textContent).toContain("Review source selection");
});

it("withholds authoritative zero watts outside a model's voltage range", () => {
  draw(accounting(), { ...simulation, totalInputPowerMw: 0, profileValidity: { valid: false, issues: [{ boardId: "load", severity: "warning", message: "Supply below minimum profile voltage" }] } });
  expect(root.querySelector(".jb-power-live")?.textContent).toBe("DC outside model");
  expect(root.textContent).toContain("DC result is provisional"); expect(root.textContent).toContain("Supply below minimum profile voltage");
  expect(root.querySelector(".jb-power-live")?.textContent).not.toContain("0 W");
});

it("shows nonconvergence and short circuits instead of a misleading numeric total", () => {
  draw(accounting(), { ...simulation, converged: false }); expect(root.querySelector(".jb-power-live")?.textContent).toBe("DC not converged");
  draw(accounting(), { ...simulation, shortCircuit: true }); expect(root.querySelector(".jb-power-live.jb-text-danger")?.textContent).toBe("SHORT!");
});

it("does not present raw near-zero source watts as valid for a legacy USB power boundary", () => {
  draw(accounting(), { ...simulation, totalInputPowerMw: 0.0001, powerValidity: { valid: false,
    issues: [{ severity: "warning", code: "power-legacy-boundary", message: "Legacy USB source-terminal power is not predicted." }] } });
  expect(root.querySelector(".jb-power-live")?.textContent).toBe("DC outside model");
  expect(root.textContent).toContain("Legacy USB source-terminal power is not predicted.");
  expect(root.textContent).toContain("DC result is provisional");
});

it("exports accounting, mode evidence, applicability and the operating-point data as software analysis", () => {
  const value = accounting(), context = { input: { ...DEFAULT_SIMULATION_INPUT, powered: true }, circuit: { title: "Export source conditions", boards: [{ id: "supply", kind: "psu", props: { sourceResistanceOhms: .5, outputVoltageV: 5 } }], wires: [{ from: "supply.V5", to: "load.VCC" }] } };
  const report = createPowerAnalysisReport(value, simulation, [{ boardId: "reference", profile: { version: 1, kind: "reference", reason: "No measured data" } }], context);
  expect(report.kind).toBe("jumperbench-power-analysis"); expect(report.accounting).toEqual(value);
  expect(report.operatingPoint).toMatchObject({ totalInputPowerMw: 350, converged: true, profileValidity: { valid: true } });
  expect(report.profiles[0]!.profile).toMatchObject({ kind: "reference", reason: "No measured data" });
  expect(report.interpretation).toContain("not a physical measurement");
  expect(report.assumptions.join(" ")).toContain("quiescent");
  expect(report.circuit?.boards[0]?.props).toEqual({ sourceResistanceOhms: .5, outputVoltageV: 5 });
  expect(report.simulationInput?.powered).toBe(true); expect(report.appBuild).toBeTruthy();
  draw(value); expect(findButton("Export power report")).toBeDefined();
});

it("uses DC watts and applicability warnings in the top bar without claiming measured hardware current", () => {
  const computed = computeDiagram(normalizeWiringSpec({ title: "Power display", boards: [] })), noop = () => {};
  const props: Parameters<typeof TopBar>[0] = { computed, theme: "dark", palette: "eda", lens: "workbench", simPowered: true, simulation, probeMode: false, traceMode: false,
    wiredCount: 0, checklistOpen: true, sidebarTab: "primary", allowUnsafeWiring: false, canUpdateContext: false, onChangeLens: noop, onToggleSimPower: noop, onToggleProbeMode: noop,
    onToggleTraceMode: noop, onEditTitle: noop, onChangePalette: noop, onToggleTheme: noop, onToggleAllowUnsafeWiring: noop, onSelectSidebarTab: noop, onToggleSafety: noop,
    onExportSvg: noop, onExportJson: noop, onExportFirmware: noop, onImportJson: noop, onSyncContext: noop };
  act(() => render(<TopBar {...props} />, root)); expect(root.querySelector(".jb-topbar-ma-chip")?.textContent).toBe("0.35 W DC modeled");
  act(() => render(<TopBar {...props} simulation={{ ...simulation, profileValidity: { valid: false, issues: [] } }} />, root));
  expect(root.querySelector(".jb-topbar-ma-chip")?.textContent).toBe("DC outside model");
});


it("updates source rows from the actual DC point while keeping the nominal input plan separate", () => {
  const live = { ...simulation, sourcePower: [{ boardId: "usb", pinRef: "usb.OUT", returnRef: "usb.GND", voltageV: 5, currentMa: 100, powerMw: 500 }] };
  draw(accounting(), live);
  expect(root.querySelector(".jb-power-estimate")?.textContent).toBe("Input plan: 0.367–0.733 W");
  expect(root.querySelector(".jb-power-usage")?.textContent).toBe("0.5 W DC");
  draw(accounting(), { ...live, sourcePower: [{ ...live.sourcePower[0]!, currentMa: 150, powerMw: 750 }] });
  expect(root.querySelector(".jb-power-usage")?.textContent).toBe("0.75 W DC");
  expect(root.textContent).toContain("Primary input plan: 5 V");
});

it("keeps a source with a live overload visible even when its planning demand is below the limit", () => {
  const sources = Array.from({ length: 6 }, (_, i) => source(`s${i}`));
  draw(accounting({ sources }), { ...simulation, sourcePower: [{ boardId: "s5", pinRef: "s5.OUT", returnRef: "s5.GND", voltageV: 5, currentMa: 1000, powerMw: 5000 }] });
  const first = root.querySelector(".jb-power-rail")!;
  expect(first.textContent).toContain("Supply s5"); expect(first.textContent).toContain("Over limit"); expect(first.textContent).toContain("5 W DC");
});
