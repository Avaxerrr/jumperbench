import { useEffect, useRef, useState } from "preact/hooks";
import type { SoftwareRequest, SoftwareStatus } from "@jumperbench/core";
import type { JumperBenchBridge } from "../bridge/types.js";
import { APP_VERSION } from "../version.js";
import { MarkdownPreview } from "./MarkdownPreview.js";
import { IconChevronRight, IconGithub, IconX } from "./Icons.js";
import { useDialogKeyboard } from "./useDialogKeyboard.js";

type Confirm = Extract<SoftwareRequest, { digest: string }> | { action: "rollback"; version: string };
const releasesUrl = "https://github.com/Avaxerrr/jumperbench/releases";

// Keep scheduled checks and in-flight downloads alive when the sidebar closes.
export function useSoftwareUpdates(request: JumperBenchBridge["software"], sidebarOpen: boolean,
  mode: JumperBenchBridge["mode"] = "mcp-app", openLink?: JumperBenchBridge["openLink"]) {
  const [status, setStatus] = useState<SoftwareStatus>();
  const [open, setOpen] = useState(false);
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
  const close = () => { setOpen(false); setConfirm(undefined); };
  useEffect(() => {
    if (!sidebarOpen) close();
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
  if (!request) return;
  const version = status?.running ?? APP_VERSION;
  const notice = status && status.next !== status.running ? "Restart for v" + status.next
    : status?.notify && status.release ? "v" + status.release.version + " available" : "";
  return {
    button: <button type="button" data-guide="updates" class="jb-btn jb-btn-sm jb-version-button" aria-haspopup="dialog"
      title={notice || "Software updates"} aria-label={`JumperBench v${version}, software updates${notice ? ", " + notice : ""}`}
      onClick={() => setOpen(true)}>
      JumperBench v{version}
      {notice && <span class="jb-update-dot" aria-hidden="true" />}
      <IconChevronRight size={13} />
    </button>,
    dialog: open && sidebarOpen && <SoftwareUpdatesDialog {...{ mode, openLink, status, confirm, setConfirm, busy, error, show, run, close, version }} />,
  };
}

function SoftwareUpdatesDialog({ mode, openLink, status, confirm, setConfirm, busy, error, show, run, close, version }: {
  mode: JumperBenchBridge["mode"];
  openLink?: JumperBenchBridge["openLink"];
  status?: SoftwareStatus;
  confirm?: Confirm;
  setConfirm: (next?: Confirm) => void;
  busy?: SoftwareRequest;
  error: string;
  show: boolean;
  run: (req: SoftwareRequest) => Promise<void>;
  close: () => void;
  version: string;
}) {
  const dialog = useDialogKeyboard(close, ".jb-check-updates");
  const release = status?.release;
  const pending = status && status.next !== status.running;
  const offer = !pending && status?.available && (status.notify || show);
  const visibleRelease = offer || release?.version === status?.next ? release : undefined;
  const url = visibleRelease && /^\d+\.\d+\.\d+$/.test(visibleRelease.version)
    ? releasesUrl + "/tag/v" + visibleRelease.version : releasesUrl;
  const [failedUrl, setFailedUrl] = useState<string>();
  const checked = status?.checkedAt ? "Last checked " + new Date(status.checkedAt).toLocaleString() : undefined;
  return <div class="jb-popover-backdrop" onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div class="jb-modal jb-software" ref={dialog} role="dialog" tabIndex={-1} aria-modal="true" aria-label="Software updates">
      <div class="jb-modal-header">
        <strong>Software updates</strong>
        <button type="button" class="jb-btn jb-btn-ghost" aria-label="Close software updates" onClick={close}><IconX size={16} /></button>
      </div>
      <div class="jb-modal-body">
        <div class="jb-software-controls">
          <div>
            <strong>JumperBench v{version}</strong>
            {checked && <small>{checked}</small>}
          </div>
          <button class="jb-btn jb-btn-primary jb-check-updates" disabled={!!busy || !!confirm}
            onClick={() => void run({ action: "check" })}>Check for updates</button>
        </div>
        {pending && <section class="jb-update-ready" role="status">
          <strong>Running v{status.running} · Next start v{status.next}</strong>
          <p>Save your work first. Refreshing the viewer keeps the current version.</p>
          {mode === "mcp-app"
            ? <p>Restart the MCP server in your host. In Codex Desktop, fully quit and reopen Codex, then open JumperBench.</p>
            : <p>Stop the server with Ctrl+C in its terminal, then run your launch command or open the shortcut again.
              If your AI host started this server, restart JumperBench in the host.</p>}
        </section>}
        {status?.warning && show && <p role="status">{status.warning}</p>}
        <div class="jb-software-controls">
          {visibleRelease && <b role="status">v{visibleRelease.version} {offer ? "available" : "release"}</b>}
          <a href={url} target="_blank" rel="noopener noreferrer"
            onClick={async e => {
              const opening = openLink?.(url);
              if (!opening) return;
              e.preventDefault();
              const opened = await opening.catch(() => false);
              setFailedUrl(opened ? undefined : url);
            }}>
            <IconGithub size={15} />{url === releasesUrl ? "GitHub releases" : "View on GitHub"}
          </a>
        </div>
        {failedUrl === url && <small role="status">Your host could not open GitHub.</small>}
        {visibleRelease?.notes && <details key={visibleRelease.version}><summary>Release notes</summary>
          <div class="jb-release-notes"><MarkdownPreview text={visibleRelease.notes} /></div>
        </details>}
        {offer && status && release && <>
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
      </div>
      {status && <div class="jb-modal-footer">
        <label><input type="checkbox"
          checked={busy?.action === "automatic" ? busy.enabled : status.automatic} disabled={!!busy || !!confirm}
          onChange={e => void run({ action: "automatic", enabled: e.currentTarget.checked })} /> Check for updates daily</label>
      </div>}
    </div>
  </div>;
}
