// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import type { SoftwareRequest, SoftwareStatus } from "@jumperbench/core";
import { useSoftwareUpdates } from "../SoftwareUpdates.js";

function Sidebar({ request, open = true }: { request?: Parameters<typeof useSoftwareUpdates>[0]; open?: boolean }) {
  const updates = useSoftwareUpdates(request, open);
  return open && updates ? <><footer>{updates.button}</footer>{updates.dialog}</> : null;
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
const openUpdates = async () => {
  const button = root.querySelector<HTMLButtonElement>('footer button[aria-haspopup="dialog"]')!;
  button.focus();
  await act(async () => { button.click(); });
  return button;
};
const digest = "a".repeat(64);
const initial: SoftwareStatus = { managed: true, automatic: true, running: "0.4.0", next: "0.4.0",
  release: { version, digest, notes: "<img> Browser test" }, available: true, notify: true };

it("requires a second click bound to the reviewed artifact and shows the pending restart", async () => {
  const request = vi.fn(async (r: SoftwareRequest): Promise<SoftwareStatus> =>
    r.action === "install" ? { ...initial, previous: initial.running, next: version, notify: false } : initial);
  await act(async () => { render(<Sidebar request={request} />, root); });
  await act(async () => { /* flush the initial async status request */ });
  expect(root.querySelector('[role="dialog"]')).toBeNull();
  expect(root.textContent).not.toContain("Check for updates");
  expect(root.querySelector(".jb-update-dot")).not.toBeNull();
  await openUpdates();
  expect(root.textContent).toContain("v0.5.0 available");
  expect(root.querySelector("img")).toBeNull();
  await click("Install update"); await click("Cancel");
  expect(request).toHaveBeenCalledTimes(1);
  await click("Install update"); await click("Confirm install");
  expect(request).toHaveBeenCalledWith({ action: "install", version, digest });
  expect(root.textContent).toContain("Restart the MCP server");
  expect(root.textContent).toContain("Running v0.4.0 · Next start v0.5.0");
  expect(root.textContent).toContain("fully quit and reopen Codex");
  await click("Roll back to v0.4.0"); await click("Confirm rollback");
  expect(request).toHaveBeenCalledWith({ action: "rollback", version: "0.4.0" });
});

it("allows a manual retry after a failed check, with no installation control in a checkout", async () => {
  const request = vi.fn().mockRejectedValueOnce(Error("offline")).mockResolvedValue({ ...initial, managed: false });
  await act(async () => { render(<Sidebar request={request} />, root); });
  await act(async () => { /* flush the initial rejection and re-enable manual checks */ });
  await openUpdates();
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
  await openUpdates();
  await click("Install update");
  await toggle(false);
  await toggle(true);
  await openUpdates();
  expect(root.textContent).not.toContain("Confirm install");
  expect(root.textContent).toContain("v0.5.0 available");
  expect(request).toHaveBeenCalledTimes(1);
  await act(async () => { root.querySelector("input")!.click(); });
  expect(request).toHaveBeenCalledWith({ action: "automatic", enabled: false });
});

it("formats release notes without loading remote images or rendering raw HTML", async () => {
  const notes = "### Updates\n\n- **New** [guide](https://example.org/docs)\n- ![Image](https://example.org/p.png) <img>";
  const request = vi.fn().mockResolvedValue({ ...initial, release: { ...initial.release, notes } });
  await act(async () => { render(<Sidebar request={request} />, root); });
  await openUpdates();
  expect(root.querySelector("details h3")?.textContent).toBe("Updates");
  expect(root.querySelector("details strong")?.textContent).toBe("New");
  expect(root.querySelector("details a")?.getAttribute("href")).toBe("https://example.org/docs");
  expect(root.querySelector("details img")).toBeNull();
});

it("omits update controls in standalone HTML", () => {
  act(() => render(<Sidebar />, root));
  expect(root.querySelector("button")).toBeNull();
});

it("opens from the version button without checking, and Escape discards unconfirmed installs", async () => {
  const request = vi.fn().mockResolvedValue(initial);
  await act(async () => { render(<Sidebar request={request} />, root); });
  const button = await openUpdates();
  expect(button.textContent).toContain("JumperBench v0.4.0");
  expect(document.activeElement?.textContent).toBe("Check for updates");
  expect(root.querySelector('footer [role="dialog"]')).toBeNull();
  await click("Install update");
  act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
  expect(root.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe(button);
  await openUpdates();
  expect(root.textContent).not.toContain("Confirm install");
  expect(request).toHaveBeenCalledTimes(1);
});

it("shows the chosen daily setting while saving and restores it if saving fails", async () => {
  let reject!: (reason: Error) => void;
  const request = vi.fn().mockResolvedValueOnce(initial)
    .mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
  await act(async () => { render(<Sidebar request={request} />, root); });
  await act(async () => { /* flush initial status */ });
  await openUpdates();
  const checkbox = root.querySelector("input")!;
  act(() => checkbox.click());
  expect(checkbox.checked).toBe(false);
  expect(checkbox.disabled).toBe(true);
  await act(async () => { reject(Error("Could not save")); });
  expect(checkbox.checked).toBe(true);
  expect(checkbox.disabled).toBe(false);
  expect(root.querySelector('[role="alert"]')?.textContent).toBe("Could not save");
});
