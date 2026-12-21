// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import type { SoftwareRequest, SoftwareStatus } from "@jumperbench/core";
import { SoftwareUpdates } from "../SoftwareUpdates.js";

const root = document.createElement("div");
document.body.appendChild(root);
afterEach(() => { act(() => render(null, root)); });
const click = async (name: string) => {
  const button = [...root.querySelectorAll("button")].find(b => b.textContent === name);
  expect(button, name).toBeDefined();
  await act(async () => { button!.click(); });
};
const version = "0.5.0";
const digest = "a".repeat(64);
const initial: SoftwareStatus = { managed: true, automatic: true, running: "0.4.0", next: "0.4.0",
  release: { version, digest, notes: "<img> Browser test" }, available: true, notify: true };

it("requires a second click bound to the reviewed artifact and shows the pending restart", async () => {
  const request = vi.fn(async (r: SoftwareRequest): Promise<SoftwareStatus> =>
    r.action === "install" ? { ...initial, previous: initial.running, next: version, notify: false } : initial);
  const onBadge = vi.fn();
  await act(async () => { render(<SoftwareUpdates request={request} onBadge={onBadge} />, root); });
  await act(async () => { /* flush the initial async status request */ });
  expect(onBadge).toHaveBeenCalledWith("v0.5.0 available");
  expect(root.querySelector("img")).toBeNull();
  await click("Install update"); await click("Cancel");
  expect(request).toHaveBeenCalledTimes(1);
  await click("Install update"); await click("Confirm install");
  expect(request).toHaveBeenCalledWith({ action: "install", version, digest });
  expect(root.textContent).toContain("Restart the MCP server");
  await click("Roll back to v0.4.0"); await click("Confirm rollback");
  expect(request).toHaveBeenCalledWith({ action: "rollback", version: "0.4.0" });
});

it("allows a manual retry after a failed check, with no installation control in a checkout", async () => {
  const request = vi.fn().mockRejectedValueOnce(Error("offline")).mockResolvedValue({ ...initial, managed: false });
  await act(async () => { render(<SoftwareUpdates request={request} onBadge={() => {}} />, root); });
  await act(async () => { /* flush the initial rejection and re-enable manual checks */ });
  expect(root.textContent).not.toContain("offline");
  await click("Check for updates");
  expect(root.textContent).toContain("Source installation");
  expect(root.textContent).not.toContain("Install update");
  await click("Skip this version");
  expect(request).toHaveBeenCalledWith({ action: "skip", version });
});
