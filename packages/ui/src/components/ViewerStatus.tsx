import { useEffect, useRef, useState } from "preact/hooks";
import type { JumperBenchBridge, ViewerRelease, SyncStatus } from "../bridge/types.js";
import { APP_VERSION, UI_BUILD } from "../version.js";
import { SoftwareUpdates } from "./SoftwareUpdates.js";

export const loadedViewer = {
  build: UI_BUILD,
  version: APP_VERSION,
};

export function ViewerStatus({ bridge, syncStatus }: { bridge: JumperBenchBridge; syncStatus: SyncStatus }) {
  const [release, setRelease] = useState<ViewerRelease | null>(null);
  const [message, setMessage] = useState("");
  const [badge, setBadge] = useState("");
  const [busy, setBusy] = useState(false);
  const checking = useRef(false);
  const alive = useRef(true);
  const check = async (manual = false) => {
    if (!bridge.viewerRelease || checking.current || document.hidden) return;
    checking.current = true;
    try {
      const latest = await bridge.viewerRelease();
      if (alive.current) { setRelease(latest); setMessage(manual ? (latest.build === loadedViewer.build ? "UI is up to date." : "A newer UI is ready.") : ""); }
    } catch { if (alive.current && manual) setMessage("Could not check the UI build. Reconnect or restart the local server, then try again."); }
    finally { checking.current = false; }
  };
  useEffect(() => {
    alive.current = true; void check();
    const visible = () => { if (!document.hidden) void check(); };
    const timer = setInterval(() => void check(), 60000);
    document.addEventListener("visibilitychange", visible);
    return () => { alive.current = false; clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, [bridge]);
  const updated = release && release.build !== loadedViewer.build;
  const action = async (run: () => Promise<void>) => {
    setBusy(true); setMessage("");
    try { await run(); }
    catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { if (alive.current) setBusy(false); }
  };
  return <details class="jb-viewer-status">
    <summary title={`Loaded UI build ${loadedViewer.build}`}>UI {loadedViewer.version} · {loadedViewer.build.slice(0, 7)}{badge ? " · " + badge : updated ? " · Refresh available" : ""}</summary>
    <div class="jb-viewer-status-popover">
      {bridge.software && <SoftwareUpdates request={bridge.software} onBadge={setBadge} />}
      <strong>Viewer</strong>
      <p>Loaded: {loadedViewer.version} · <code>{loadedViewer.build}</code></p>
      {release && <p>Server UI: {release.version} · <code>{release.build}</code></p>}
      <p>{bridge.mode === "standalone" ? "Offline HTML copy. Open the local app for updates." : "Checks run locally without AI calls. Refresh keeps this view and its saved circuits."}</p>
      <div>
        {bridge.viewerRelease && <button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => void check(true)}>Check local viewer</button>}
        {bridge.reconnect && <button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => void action(async () => { await bridge.reconnect!(); await check(true); })}>Reconnect</button>}
        {bridge.refreshViewer && <button class="jb-btn" disabled={busy || syncStatus.state !== "saved"} onClick={() => void action(bridge.refreshViewer!)}>{updated ? "Apply update in this view" : "Refresh this view"}</button>}
      </div>
      {syncStatus.state !== "saved" && <p>Refresh is available after circuit sync completes and drafts are resolved.</p>}
      {message && <p role="status">{message}</p>}
    </div>
  </details>;
}
