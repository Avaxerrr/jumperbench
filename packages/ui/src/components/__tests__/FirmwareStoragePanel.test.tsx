// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import type { FirmwareReply, FirmwareRequest } from "@jumperbench/core";
import { FirmwareStoragePanel } from "../FirmwareStoragePanel.js";
let root: HTMLDivElement;
afterEach(() => { render(null, root); root.remove(); });
const settle = async () => { for (let n = 0; n < 4; n++) await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); }); };
const button = (text: string) => [...root.querySelectorAll("button")].find(el => el.textContent === text)!;
const backup = { id: "test-backup", path: "firmware/backups/test-backup/manifest.json", bytes: 16777500, board: "Fixture board", mac: "aa:bb:cc:dd:ee:ff", createdAt: "2026-12-05T00:00:00Z", status: "ready" as const, canDelete: true };
const operation = { id: "run", action: "flash", status: "succeeded" as const, phase: "Verified", startedAt: "2026-12-05T00:00:00Z" };
async function fixture() {
  let deleted = false;
  const request = vi.fn(async (req: Omit<FirmwareRequest, "diagramId">): Promise<FirmwareReply> => {
    if (req.action === "backups") return { storage: { backups: deleted ? [] : [backup], totalBytes: deleted ? 0 : backup.bytes, totalCount: deleted ? 0 : 1, offset: 0 } };
    if (req.action === "history" && req.historyAction === "get") return { record: { ...operation, logs: "Diagnostic tail", logsTruncated: true, logCharacters: 5000 } };
    if (req.action === "history") return { history: { items: [operation], totalCount: 1, offset: 0, skipped: 0 } };
    if (req.action === "prepare-delete-backup") return { deletePlan: { token: "review", backup, expiresAt: "later" } };
    if (req.action === "delete-backup") { deleted = true; return { deletedBackupId: backup.id }; }
    throw new Error("Unexpected storage request");
  });
  const onRemoved = vi.fn(async () => {});
  root = document.createElement("div"); document.body.append(root);
  render(<FirmwareStoragePanel request={request} disabled={false} revision="bench" onRemoved={onRemoved} />, root); await settle();
  return { request, onRemoved };
}
it("shows backup accumulation compactly and loads diagnostic details only when requested", async () => {
  const { request } = await fixture();
  expect(root.querySelector("details")?.open).toBe(false);
  expect(root.querySelector("summary")?.textContent).toContain("1 backup · 16.0 MiB");
  expect(request.mock.calls.map(([req]) => req.action)).toEqual(["backups", "history"]);
  expect(root.textContent).toContain("Firmware identity not recorded");
  button("View operation details").click(); await settle();
  expect(request.mock.calls.at(-1)?.[0]).toMatchObject({ action: "history", historyAction: "get", includeLogs: true, tailCharacters: 2000 });
  expect(root.textContent).toContain("Diagnostic tail"); expect(root.textContent).toContain("last 2,000 of 5000");
});
it("requires a fresh review and acknowledgement, supports cancel, and refreshes totals after removal", async () => {
  const { request, onRemoved } = await fixture();
  button("Remove backup…").click(); await settle();
  expect(button("Permanently delete backup").disabled).toBe(true);
  button("Cancel removal").click(); await settle();
  expect(request.mock.calls.some(([req]) => req.action === "delete-backup")).toBe(false);
  button("Remove backup…").click(); await settle();
  act(() => { const checkbox = root.querySelector<HTMLInputElement>('.jb-device-review input[type="checkbox"]')!; checkbox.checked = true; checkbox.dispatchEvent(new Event("change", { bubbles: true })); });
  button("Permanently delete backup").click(); await settle();
  expect(request.mock.calls.filter(([req]) => req.action === "delete-backup")).toHaveLength(1); expect(onRemoved).toHaveBeenCalledOnce();
  expect(root.querySelector("summary")?.textContent).toContain("0 backups · 0.0 KiB");
  expect(root.textContent).toContain("Backup removed. The connected board was not changed.");
});
