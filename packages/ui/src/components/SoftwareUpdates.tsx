import { useEffect, useRef, useState } from "preact/hooks";
import type { SoftwareRequest, SoftwareStatus } from "@jumperbench/core";
import type { JumperBenchBridge } from "../bridge/types.js";

type Confirm = Extract<SoftwareRequest, { digest: string }> | { action: "rollback"; version: string };

// Keep scheduled checks and in-flight downloads alive when the sidebar closes.
export function useSoftwareUpdates(request: JumperBenchBridge["software"], sidebarOpen: boolean) {
  const [status, setStatus] = useState<SoftwareStatus>();
  const [confirm, setConfirm] = useState<Confirm>();
  const [busy, setBusy] = useState<SoftwareRequest>();
  const [error, setError] = useState("");
  const [show, setShow] = useState(false);
  const seq = useRef(0);
  const run = async (req: SoftwareRequest) => {
    if (!request) return;
    const id = ++seq.current;
    setBusy(req); setConfirm(undefined); setError("");
    try {
      const result = await request(req);
      if (seq.current !== id) return;
      setStatus(result);
      setShow(req.action === "check");
    } catch (e) {
      if (seq.current === id && req.action !== "status")
        setError(e instanceof Error ? e.message : "Unable to contact the update service.");
    } finally { if (seq.current === id) setBusy(undefined); }
  };
  useEffect(() => {
    if (!sidebarOpen) setConfirm(undefined);
  }, [sidebarOpen]);
  useEffect(() => {
    void run({ action: "status" });
    return () => { ++seq.current; };
  }, [request]);
  useEffect(() => {
    if (busy || confirm || !status?.automatic) return;
    const timer = setInterval(() => { if (!document.hidden) void run({ action: "status" }); }, 3600000);
    return () => clearInterval(timer);
  }, [request, busy, confirm, status?.automatic]);
  return request ? { status, confirm, setConfirm, busy, error, show, run } : undefined;
}

export function SoftwareUpdates({ status, confirm, setConfirm, busy, error, show, run }:
  NonNullable<ReturnType<typeof useSoftwareUpdates>>) {
  const release = status?.release;
  const pending = status && status.next !== status.running;
  const checked = status?.checkedAt ? "Last checked " + new Date(status.checkedAt).toLocaleString() : undefined;
  return <section class="jb-software" aria-label="Software updates">
    <div class="jb-software-controls">
      <button class="jb-btn" title={checked ?? "Check GitHub for a stable release"} disabled={!!busy || !!confirm}
        onClick={() => void run({ action: "check" })}>Check for updates</button>
      {status && <label title="Check GitHub daily for updates without installing them"><input type="checkbox"
        checked={busy?.action === "automatic" ? busy.enabled : status.automatic} disabled={!!busy || !!confirm}
        onChange={e => void run({ action: "automatic", enabled: e.currentTarget.checked })} /> Check daily</label>}
    </div>
    {pending && <p role="status">v{status.next} is ready. Restart the MCP server and reopen JumperBench to switch versions.</p>}
    {show && checked && <small>{checked}</small>}
    {status?.warning && show && <p role="status">{status.warning}</p>}
    {!pending && status?.available && release && (status.notify || show) && <>
      <p role="status"><b>v{release.version} available</b></p>
      {release.notes && <details><summary>Release notes</summary><div class="jb-release-notes">{release.notes}</div></details>}
      {!status.managed ? <p>Source installation. Update your checkout and rebuild, or use the packaged launcher.</p>
        : !release.digest && <p>No verified installer is available for this release.</p>}
      {!confirm && <div>
        {status.managed && release.digest && <button class="jb-btn" disabled={!!busy}
          onClick={() => setConfirm({ action: "install", version: release.version, digest: release.digest! })}>Install update</button>}
        <button class="jb-btn jb-btn-ghost" disabled={!!busy} onClick={() => void run({ action: "later", version: release.version })}>Remind tomorrow</button>
        <button class="jb-btn jb-btn-ghost" disabled={!!busy} onClick={() => void run({ action: "skip", version: release.version })}>Skip this version</button>
      </div>}
    </>}
    {show && !status?.warning && !pending && !status?.available && <p role="status">{release ? "No newer stable release." : "No published release found."}</p>}
    {confirm ? <>
      <p>{confirm.action === "install" ? "Download and verify" : "Return to"} v{confirm.version} for the next start? Your current session stays open.</p>
      <div><button class="jb-btn" onClick={() => void run(confirm)}>Confirm {confirm.action === "install" ? "install" : "rollback"}</button>
        <button class="jb-btn jb-btn-ghost" onClick={() => setConfirm(undefined)}>Cancel</button></div>
    </> : status?.managed && status.previous && <div>
      <button class="jb-btn jb-btn-ghost" disabled={!!busy}
        onClick={() => setConfirm({ action: "rollback", version: status.previous! })}>Roll back to v{status.previous}</button>
    </div>}
    {busy && busy.action !== "status" && <span role="status">{busy.action === "install" ? "Downloading and verifying…" : "Working…"}</span>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
