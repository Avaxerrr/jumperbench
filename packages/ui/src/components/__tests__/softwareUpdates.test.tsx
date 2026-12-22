// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import type { SoftwareRequest, SoftwareStatus } from "@jumperbench/core";
import { useSoftwareUpdates } from "../SoftwareUpdates.js";

function Sidebar({ request, open = true, openLink }: {
  request?: Parameters<typeof useSoftwareUpdates>[0]; open?: boolean; openLink?: Parameters<typeof useSoftwareUpdates>[3];
}) {
  const updates = useSoftwareUpdates(request, open, openLink ? "mcp-app" : "live-server", openLink);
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
const releases = "https://github.com/Avaxerrr/jumperbench/releases";
const tag = releases + "/tag/v" + version;
const releaseLink = () => root.querySelector<HTMLAnchorElement>(".jb-software-controls a")!;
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
  await act(async () => { render(<Sidebar request={request} openLink={vi.fn()} />, root); });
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
  expect(releaseLink().href).toBe(tag);
  expect(root.querySelector(".jb-release-notes")).not.toBeNull();
  await click("Roll back to v0.4.0"); await click("Confirm rollback");
  expect(request).toHaveBeenCalledWith({ action: "rollback", version: "0.4.0" });
});

it("allows a manual retry after a failed check, with no installation control in a checkout", async () => {
  const request = vi.fn().mockRejectedValueOnce(Error("offline")).mockResolvedValue({ ...initial, managed: false });
  await act(async () => { render(<Sidebar request={request} />, root); });
  await act(async () => { /* flush the initial rejection and re-enable manual checks */ });
  await openUpdates();
  expect(root.textContent).not.toContain("offline");
  expect(releaseLink().href).toBe(releases);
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
  expect(releaseLink().href).toBe(tag);
  expect(releaseLink().target).toBe("_blank");
  expect(releaseLink().rel).toBe("noopener noreferrer");
});

it("keeps the current release and formatted commands accessible after restarting", async () => {
  const notes = "### Open the workbench yourself\n\n- Run `jumperbench open`";
  const request = vi.fn().mockResolvedValue({ ...initial, running: version, next: version, available: false,
    notify: false, release: { version, notes } });
  await act(async () => { render(<Sidebar request={request} />, root); });
  await openUpdates();
  expect(releaseLink().href).toBe(tag);
  expect(root.querySelector("details h3")?.textContent).toBe("Open the workbench yourself");
  expect(root.querySelector("details li code")?.textContent).toBe("jumperbench open");
  expect(root.textContent).not.toContain("###");
  expect(root.textContent).not.toContain("Install update");
  expect(request).toHaveBeenCalledTimes(1);
});

it("leaves native link navigation enabled when the host has no link handler", async () => {
  const request = vi.fn().mockResolvedValue(initial);
  await act(async () => { render(<Sidebar request={request} openLink={() => undefined} />, root); });
  await openUpdates();
  const click = new MouseEvent("click", { bubbles: true, cancelable: true });
  releaseLink().dispatchEvent(click);
  expect(click.defaultPrevented).toBe(false);
  expect(releaseLink().href).toBe(tag);
  expect(request).toHaveBeenCalledTimes(1);
});

it("keeps a single release link after a host refusal and leaves installation separate", async () => {
  const request = vi.fn().mockResolvedValue(initial);
  const openLink = vi.fn().mockRejectedValueOnce(Error("blocked")).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await act(async () => { render(<Sidebar request={request} openLink={openLink} />, root); });
  await openUpdates();
  await click("Install update");
  const visit = () => act(async () => {
    releaseLink().click();
    await openLink.mock.results.at(-1)!.value.catch(() => {});
  });
  for (let i = 0; i < 2; ++i) {
    await visit();
    expect(openLink).toHaveBeenCalledWith(tag);
    expect(root.textContent).toContain("Your host could not open GitHub.");
    expect(releaseLink().href).toBe(tag);
    expect(root.querySelector("input[readonly]")).toBeNull();
  }
  await visit();
  expect(root.textContent).not.toContain("Your host could not open GitHub.");
  expect(root.textContent).toContain("Confirm install");
  expect(request).toHaveBeenCalledTimes(1);
});

it("respects dismissed releases until a manual check, even without notes or an installer", async () => {
  const request = vi.fn().mockResolvedValue({ ...initial, notify: false, release: { version, notes: "" } });
  await act(async () => { render(<Sidebar request={request} />, root); });
  await openUpdates();
  expect(releaseLink().href).toBe(releases);
  await click("Check for updates");
  expect(releaseLink().href).toBe(tag);
  expect(root.querySelector("details")).toBeNull();
  expect(root.textContent).not.toContain("Install update");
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
