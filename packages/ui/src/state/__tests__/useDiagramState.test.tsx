// @vitest-environment happy-dom
import { render } from "preact";
import { flushSync } from "preact/compat";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { WiringSpecInput } from "@jumperbench/core";
import type { JumperBenchBridge } from "../../bridge/types.js";

const host = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("../../bridge/createBridge.js", () => ({ createJumperBenchBridge: () => host.create() }));
import { useDiagramState } from "../useDiagramState.js";

const root = document.createElement("div"); document.body.append(root);
let current: ReturnType<typeof useDiagramState>;
const circuit = (id: string): WiringSpecInput => ({ id, title: `Circuit ${id}`, boards: [
  { id: "battery", kind: "battery", voltage: "5V" }, { id: "r", kind: "resistor", value: "1kΩ" },
], wires: [{ from: "battery.POS", to: "r.A" }, { from: "r.B", to: "battery.NEG" }] });
function Harness() {
  current = useDiagramState();
  return <>
    <output>{current.spec?.title}</output>
    {current.sheetTabs.map(tab => <button type="button" data-circuit={tab.sourceDiagramId}
      onClick={() => current.selectSheetTab(tab.id)}>{tab.spec.title}</button>)}
    <button type="button" data-build onClick={() => current.setLens("build")}>Build</button>
  </>;
}
const build = () => root.querySelector<HTMLButtonElement>("[data-build]")!.click();
const switchTo = (id: string) => root.querySelector<HTMLButtonElement>(`[data-circuit="${id}"]`)!.click();

beforeEach(() => {
  window.localStorage.clear();
  const bridge: JumperBenchBridge = {
    mode: "mcp-app", canSendMessage: false, canUpdateContext: false,
    start: vi.fn(async callbacks => {
      callbacks.onDiagram({ spec: circuit("a"), revision: 1 });
      callbacks.onDiagram({ spec: circuit("b"), revision: 1, activate: false });
    }),
    saveState: vi.fn(async () => {}), loadLocalState: () => null,
    saveUserLibrary: vi.fn(async () => {}), loadLocalLibrary: () => [],
    askAi: vi.fn(async () => false), syncContextToAi: vi.fn(async () => false), stop: vi.fn(),
  };
  host.create.mockReturnValue(bridge);
  act(() => render(<Harness />, root));
  expect(current.spec?.id).toBe("a");
});
afterEach(() => { act(() => render(null, root)); window.localStorage.clear(); vi.clearAllMocks(); });

it("keeps a fast Build click on a freshly committed circuit instead of a delayed sheet reset undoing it", () => {
  act(build);
  expect(current.lens).toBe("build");
  act(() => {
    // Commit the title/tab change while after-paint effects are still queued,
    // then accept the next user event before those passive effects run.
    flushSync(() => switchTo("b"));
    expect(root.querySelector("output")?.textContent).toBe("Circuit b");
    flushSync(build);
  });
  expect(current.spec?.id).toBe("b");
  expect(current.lens).toBe("build");
  expect(current.buildOrderedWires).toHaveLength(2);
});

it("resets an existing Build mode before the newly selected circuit can accept interactions", () => {
  act(build);
  expect(current.lens).toBe("build");
  act(() => {
    flushSync(() => switchTo("b"));
    expect(current.spec?.id).toBe("b");
    expect(current.lens).toBe("workbench");
    flushSync(build);
  });
  expect(current.lens).toBe("build");
});

it("clears the previous circuit's trace before the new circuit is presented", () => {
  act(() => { current.toggleTraceMode(); current.setTracedPinRef("battery.POS"); });
  expect(current.traceMode).toBe(true);
  expect(current.tracedPinRef).toBe("battery.POS");
  act(() => {
    flushSync(() => switchTo("b"));
    expect(current.spec?.id).toBe("b");
    expect(current.traceMode).toBe(false);
    expect(current.tracedPinRef).toBeNull();
  });
});
