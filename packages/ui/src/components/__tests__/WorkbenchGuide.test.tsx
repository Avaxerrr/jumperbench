// @vitest-environment happy-dom
import { render } from "preact";
import { useState } from "preact/hooks";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { JumperBenchBridge } from "../../bridge/types.js";
import { WorkbenchGuide, type GuideMode } from "../WorkbenchGuide.js";

const root = document.createElement("div");
document.body.append(root);
function Fixture({ bridge }: { bridge: JumperBenchBridge }) {
  const [mode, setMode] = useState<GuideMode>();
  return <>
    <button data-guide="help" onClick={() => setMode("tour")}>Help</button>
    <div data-guide="canvas" />
    <button data-guide="add">Add Part</button>
    <WorkbenchGuide mode={mode} setMode={setMode} paused={false} bridge={bridge} />
  </>;
}
const mount = async (viewerGuide?: JumperBenchBridge["viewerGuide"]) => {
  await act(async () => {
    render(<Fixture bridge={{viewerGuide} as JumperBenchBridge} />, root);
  });
  await act(async () => { await Promise.resolve(); });
};
const unmount = () => act(() => render(null, root));
const click = (name: string) => act(() => {
  const button = [...root.querySelectorAll("button")].find(b => b.textContent === name || b.getAttribute("aria-label") === name);
  expect(button, name).toBeDefined();
  button!.click();
});
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => new DOMRect(20, 20, 110, 36));
});
afterEach(() => {
  unmount();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

it("leaves the canvas interactive, supports postponement and remembers explicit dismissal", async () => {
  await mount();
  expect(root.querySelector('[role="dialog"]')).toBeNull();
  expect(root.textContent).toContain("Start tour");
  click("Maybe later");
  unmount(); await mount();
  expect(root.textContent).not.toContain("Start tour");
  sessionStorage.clear();
  unmount(); await mount();
  click("Dismiss invitation");
  unmount(); await mount();
  expect(root.textContent).not.toContain("Start tour");
  click("Help");
  expect(root.textContent).toContain("Choose a part");
  act(() => { window.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape"})); });
  expect(root.querySelector('[role="dialog"]')).toBeNull();
});

it("skips unavailable targets and visits only the visible steps without activating them", async () => {
  const remote = vi.fn(async () => "welcome" as const);
  await mount(remote);
  const add = vi.fn();
  root.querySelector('[data-guide="add"]')!.addEventListener("click", add);
  click("Start tour");
  expect(remote).toHaveBeenCalledWith(true);
  expect(root.textContent).toContain("1 / 2");
  click("Next");
  expect(root.textContent).toContain("Connect and trace pins");
  click("Back");
  click("Next");
  click("Done");
  expect(root.querySelector('[role="dialog"]')).toBeNull();
  expect(add).not.toHaveBeenCalled();
});

it("offers release highlights independently of the first tour", async () => {
  await mount(async () => "news");
  expect(root.textContent).not.toContain("Start tour");
  click("What's new");
  expect(root.textContent).toContain("One card, more choices");
  click("Skip");
  expect(root.querySelector('[role="dialog"]')).toBeNull();
});
