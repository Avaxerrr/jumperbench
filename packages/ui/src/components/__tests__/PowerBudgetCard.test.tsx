// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import type { PowerBudgetReport, RailBudgetSummary, SimulationResult } from "@jumperbench/core";
import { DynamicPowerBudgetCard } from "../PowerBudgetCard.js";

const root = document.createElement("div");
document.body.append(root);
afterEach(() => act(() => render(null, root)));

it("names unknown current excluded from totals and labels assumed rail limits", () => {
  const unknownLoads = [{ boardId: "mcu", boardName: "Unrated controller" }];
  const budget: PowerBudgetReport = {
    totalTypicalMa: 0, totalPeakMa: 0, unknownLoads,
    activeSources: [{ boardId: "usb", name: "USB board", kind: "usb", voltageLabel: "USB 5V", maxMa: 500, limitBasis: "estimate" }],
    rails: [{ sourceBoardId: "usb", sourceName: "USB board", railLabel: "5V", railId: "5v", limitMa: 500,
      limitBasis: "estimate", loadTypicalMa: 0, loadPeakMa: 0, loads: [], unknownLoads, wireIds: [], overloadedTypical: false, overloadedPeak: false }],
  };
  render(<DynamicPowerBudgetCard budget={budget} simPowered={false} simulation={null} />, root);
  expect(root.textContent).toContain("Current unspecified");
  expect(root.textContent).toContain("1 part has unspecified current");
  expect(root.querySelector<HTMLDetailsElement>(".jb-power-unknown")?.open).toBe(false);
  expect(root.querySelector(".jb-power-unknown")?.textContent).toContain("Unrated controller");
  expect(root.textContent).toContain("Excluded from estimates");
  expect(root.textContent).toContain("? / 500 mA est.");
  expect(root.querySelector<HTMLDetailsElement>(".jb-power-rail")?.open).toBe(false);
  expect(root.querySelector(".jb-power-rail summary")?.textContent).toContain("Incomplete");
  expect(root.textContent).toContain("rail total is incomplete");
  expect(root.querySelector("button")?.title).toContain("model estimate; verify hardware limits");
  expect(root.textContent).not.toContain("Est. 0 mA");
});

const rail = (id: string, extra: Partial<RailBudgetSummary> = {}): RailBudgetSummary => ({
  sourceBoardId: id, sourceName: `Supply ${id}`, railLabel: "5V", railId: id,
  limitMa: 500, limitBasis: "documented", loadTypicalMa: 10, loadPeakMa: 20,
  loads: [], wireIds: [], overloadedTypical: false, overloadedPeak: false, ...extra,
});
const budget = (extra: Partial<PowerBudgetReport> = {}): PowerBudgetReport => ({
  totalTypicalMa: 10, totalPeakMa: 20, activeSources: [], rails: [], ...extra,
});
const click = (button: HTMLElement) => act(() => button.click());
const findButton = (text: string) => [...root.querySelectorAll("button")].find(b => b.textContent === text)!;

it("collapses large unknown lists into one count and retains component location actions", () => {
  const focus = vi.fn(), unknownLoads = Array.from({ length: 60 }, (_, i) => ({ boardId: `part${i}`, boardName: `Long manufacturer module ${i}` }));
  render(<DynamicPowerBudgetCard budget={budget({ unknownLoads })} simPowered={false} simulation={null} onFocusBoard={focus} />, root);
  const details = root.querySelector<HTMLDetailsElement>(".jb-power-unknown")!;
  expect(details.open).toBe(false);
  expect(details.querySelector("summary")?.textContent).toBe("60 parts have unspecified current");
  expect(details.querySelectorAll(".jb-power-load")).toHaveLength(60);
  click(findButton("Long manufacturer module 59"));
  expect(focus).toHaveBeenCalledWith("part59");
});

it("prioritizes overloaded rails and expands or collapses the other rails", () => {
  const rails = Array.from({ length: 6 }, (_, i) => rail(`r${i}`, i === 5 ? { overloadedTypical: true, overloadedPeak: true, loadTypicalMa: 600, loadPeakMa: 700 } : {}));
  render(<DynamicPowerBudgetCard budget={budget({ rails })} simPowered={false} simulation={null} />, root);
  expect(root.querySelectorAll(".jb-power-rail")).toHaveLength(3);
  expect(root.querySelector(".jb-power-rail summary")?.textContent).toContain("Supply r5");
  expect(root.querySelector(".jb-power-flag")?.textContent).toBe("Over limit");
  expect(findButton("Show 3 more rails").getAttribute("aria-expanded")).toBe("false");
  click(findButton("Show 3 more rails"));
  expect(root.querySelectorAll(".jb-power-rail")).toHaveLength(6);
  expect(findButton("Show fewer rails").getAttribute("aria-expanded")).toBe("true");
  click(findButton("Show fewer rails"));
  expect(root.querySelectorAll(".jb-power-rail")).toHaveLength(3);
});

it("never hides overloads and distinguishes assumed limits from confirmed overloads", () => {
  const rails = Array.from({ length: 5 }, (_, i) => rail(`r${i}`, { overloadedTypical: true, overloadedPeak: true,
    limitBasis: i === 4 ? "estimate" : "documented" }));
  render(<DynamicPowerBudgetCard budget={budget({ rails })} simPowered={false} simulation={null} />, root);
  expect(root.querySelectorAll(".jb-power-rail")).toHaveLength(5);
  expect([...root.querySelectorAll(".jb-power-flag")].map(e => e.textContent)).toEqual(["Over limit", "Over limit", "Over limit", "Over limit", "Above estimate"]);
  expect(root.querySelectorAll(".jb-power-rail summary")[4]?.getAttribute("aria-label")).toContain("above estimate");
  expect(root.textContent).not.toContain("more rails");
});

it("limits source chips while keeping all source location actions available", () => {
  const focus = vi.fn(), activeSources: PowerBudgetReport["activeSources"] = Array.from({ length: 5 }, (_, i) => ({ boardId: `s${i}`, name: `Supply ${i}`, kind: "psu", voltageLabel: "5V", maxMa: 1000 }));
  render(<DynamicPowerBudgetCard budget={budget({ activeSources })} simPowered={false} simulation={null} onFocusBoard={focus} />, root);
  expect(root.querySelectorAll(".jb-insp-source-chip")).toHaveLength(2);
  click(findButton("Show 3 more sources"));
  expect(root.querySelectorAll(".jb-insp-source-chip")).toHaveLength(5);
  click(root.querySelectorAll<HTMLButtonElement>(".jb-insp-source-chip")[4]!);
  expect(focus).toHaveBeenCalledWith("s4");
  click(findButton("Show fewer sources"));
  expect(root.querySelectorAll(".jb-insp-source-chip")).toHaveLength(2);
});

it("retains per-rail known/unknown details and focus actions", () => {
  const focus = vi.fn();
  const rails = [rail("usb", { unknownLoads: [{ boardId: "mcu", boardName: "Unknown controller" }],
    loads: [{ boardId: "led", boardName: "Status LED", typicalMa: 10, peakMa: 20, ratingBasis: "estimate" }] })];
  render(<DynamicPowerBudgetCard budget={budget({ rails })} simPowered={false} simulation={null} onFocusBoard={focus} />, root);
  expect(root.querySelector("summary")?.textContent).toContain("20 + ? / 500 mA");
  expect(root.querySelector("summary")?.getAttribute("aria-label")).toContain("incomplete");
  click(findButton("Status LED20 mA est."));
  expect(focus).toHaveBeenLastCalledWith("led");
  click(findButton("Unknown controllerUnspecified"));
  expect(focus).toHaveBeenLastCalledWith("mcu");
});

it("keeps simulated current and short-circuit status prominent", () => {
  const simulation: SimulationResult = { powered: true, pinVoltages: {}, pinIslandIds: {}, wireStates: {}, boardStates: {}, totalCurrentMa: 135, shortCircuit: false, alerts: [] };
  render(<DynamicPowerBudgetCard budget={budget()} simPowered simulation={simulation} />, root);
  expect(root.querySelector(".jb-power-live")?.textContent).toBe("135.0 mA simulated");
  render(<DynamicPowerBudgetCard budget={budget()} simPowered simulation={{ ...simulation, shortCircuit: true }} />, root);
  expect(root.querySelector(".jb-power-live.jb-text-danger")?.textContent).toBe("SHORT!");
});

it("marks mixed known and unknown totals as partial", () => {
  render(<DynamicPowerBudgetCard budget={{ totalTypicalMa: 20, totalPeakMa: 30, hasEstimatedDraw: true,
    unknownLoads: [{ boardId: "mcu", boardName: "Unrated controller" }], rails: [], activeSources: [] }}
    simPowered={false} simulation={null} />, root);
  expect(root.textContent).toContain("Est. 20–30 mA + unknown");
  expect(root.querySelector('[title*="planning draw"]')?.getAttribute("title")).toContain("model estimates");
});
