// @vitest-environment happy-dom
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { PowerBudgetReport } from "@jumperbench/core";
import { DynamicPowerBudgetCard } from "../PowerBudgetCard.js";

const root = document.createElement("div");
document.body.append(root);
afterEach(() => render(null, root));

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
  expect(root.textContent).toContain("Current not specified: Unrated controller. Excluded from totals.");
  expect(root.textContent).toContain("? / 500 mA est.");
  expect(root.textContent).toContain("Rail total is incomplete");
  expect(root.querySelector("button")?.title).toContain("model estimate; verify hardware limits");
  expect(root.textContent).not.toContain("Est. 0 mA");
});

it("marks mixed known and unknown totals as partial", () => {
  render(<DynamicPowerBudgetCard budget={{ totalTypicalMa: 20, totalPeakMa: 30, hasEstimatedDraw: true,
    unknownLoads: [{ boardId: "mcu", boardName: "Unrated controller" }], rails: [], activeSources: [] }}
    simPowered={false} simulation={null} />, root);
  expect(root.textContent).toContain("Est. 20–30 mA + unknown");
  expect(root.querySelector('[title*="planning draw"]')?.getAttribute("title")).toContain("model estimates");
});
