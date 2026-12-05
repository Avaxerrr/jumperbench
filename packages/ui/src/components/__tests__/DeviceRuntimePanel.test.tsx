// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import type { FirmwareReply, FirmwareRequest } from "@jumperbench/core";
import { DeviceRuntimePanel } from "../DeviceRuntimePanel.js";
let root: HTMLDivElement;
afterEach(() => { render(null, root); root.remove(); });
const settle = async () => { for (let n = 0; n < 4; n++) await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); }); };
const button = (text: string) => [...root.querySelectorAll("button")].find(el => el.textContent === text)!;
it("never connects or starts automatically and requires wiring review before saving and starting a project", async () => {
  let project = { version: 1, autostart: false, pins: [{ pin: 4, mode: "input", pull: "up" }, { pin: 5, mode: "output", value: 0 }], rules: [] };
  const request = vi.fn(async (args: Omit<FirmwareRequest, "diagramId">): Promise<FirmwareReply> => {
    if (args.command?.command === "configure") project = args.command.project as typeof project;
    return { runtime: { firmware: "jb-stock", version: "0.1.0", running: args.command?.command === "start", project, values: [] } };
  });
  root = document.createElement("div"); document.body.append(root);
  render(<DeviceRuntimePanel request={request} port="COM9" disabled={false} diagramId="bench" />, root); await settle();
  expect(request).not.toHaveBeenCalled(); expect(root.querySelector('select[aria-label="Installed firmware"]')).toBeNull();
  button("Connect board").click(); await settle();
  expect(request.mock.calls[0]?.[0].runtimeKind).toBe("auto");
  expect(request).toHaveBeenCalledTimes(1); expect(button("Start project").disabled).toBe(true);
  button("Add pin").click(); await settle();
  const review = [...root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find(el => el.parentElement?.textContent?.includes("I checked the GPIO"))!;
  act(() => { review.checked = true; review.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(button("Save project to board").disabled).toBe(false);
  expect(button("Start project").disabled).toBe(true);
  button("Save project to board").click(); await settle();
  expect(request.mock.calls.at(-1)?.[0].command?.command).toBe("configure");
  expect(request.mock.calls.some(([args]) => args.command?.command === "start")).toBe(false);
  expect(button("Start project").disabled).toBe(false);
  button("Start project").click(); await settle();
  expect(request.mock.calls.at(-1)?.[0].command?.command).toBe("start");
  expect(root.textContent).toContain("Project is running on the board");
});
it("keeps Python execution explicit and separate from connecting to the REPL", async () => {
  const request = vi.fn(async (): Promise<FirmwareReply> => ({ runtime: { firmware: "micropython", version: "test", output: "hello" } }));
  root = document.createElement("div"); document.body.append(root);
  render(<DeviceRuntimePanel request={request} port="COM9" disabled={false} diagramId="bench" />, root); await settle();
  expect(request).not.toHaveBeenCalled();
  button("Check MicroPython REPL").click(); await settle();
  expect(button("Run Python in RAM").disabled).toBe(true);
  expect(request).toHaveBeenCalledTimes(1);
  expect(root.textContent).toContain("interrupts the running Python program");
});
