// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import type { SoftwareRequest, SoftwareStatus } from "@jumperbench/core";
import { SoftwareUpdates, useSoftwareUpdates } from "../SoftwareUpdates.js";

function Sidebar({ request, open = true }: { request?: Parameters<typeof useSoftwareUpdates>[0]; open?: boolean }) {
  const updates = useSoftwareUpdates(request, open);
  return open && updates ? <SoftwareUpdates {...updates} /> : null;
}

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
  await act(async () => { render(<Sidebar request={request} />, root); });
  await act(async () => { /* flush the initial async status request */ });
  expect(root.textContent).toContain("v0.5.0 available");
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
  await act(async () => { render(<Sidebar request={request} />, root); });
  await act(async () => { /* flush the initial rejection and re-enable manual checks */ });
  expect(root.textContent).not.toContain("offline");
  await click("Check for updates");
  expect(root.textContent).toContain("Source installation");
  expect(root.textContent).not.toContain("Install update");
  await click("Skip this version");
  expect(request).toHaveBeenCalledWith({ action: "skip", version });
});

it("keeps update status while the sidebar is closed and clears unconfirmed installs", async () => {
  const request = vi.fn().mockResolvedValue(initial);
  const toggle = (open: boolean) => act(async () => { render(<Sidebar request={request} open={open} />, root); });
  await toggle(false);
  expect(request).toHaveBeenCalledWith({ action: "status" });
  expect(root.textContent).toBe("");
  await toggle(true);
  await click("Install update");
  await toggle(false);
  await toggle(true);
  expect(root.textContent).not.toContain("Confirm install");
  expect(root.textContent).toContain("v0.5.0 available");
  expect(request).toHaveBeenCalledTimes(1);
  await act(async () => { root.querySelector("input")!.click(); });
  expect(request).toHaveBeenCalledWith({ action: "automatic", enabled: false });
});

it("omits update controls in standalone HTML", () => {
  act(() => render(<Sidebar />, root));
  expect(root.querySelector(".jb-software")).toBeNull();
});

it("shows the chosen daily setting while saving and restores it if saving fails", async () => {
  let reject!: (reason: Error) => void;
  const request = vi.fn().mockResolvedValueOnce(initial)
    .mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
  await act(async () => { render(<Sidebar request={request} />, root); });
  await act(async () => { /* flush initial status */ });
  const checkbox = root.querySelector("input")!;
  act(() => checkbox.click());
  expect(checkbox.checked).toBe(false);
  expect(checkbox.disabled).toBe(true);
  await act(async () => { reject(Error("Could not save")); });
  expect(checkbox.checked).toBe(true);
  expect(checkbox.disabled).toBe(false);
  expect(root.querySelector('[role="alert"]')?.textContent).toBe("Could not save");
});
