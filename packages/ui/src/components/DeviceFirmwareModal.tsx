import { useDialogKeyboard } from "./useDialogKeyboard.js";
import { useEffect, useRef, useState } from "preact/hooks";
import type { FirmwareDevice, FirmwareJob, FirmwarePlan, FirmwareReply, FirmwareRequest } from "@jumperbench/core";
import type { JumperBenchBridge } from "../bridge/types.js";
import { IconX } from "./Icons.js";
import { DeviceRuntimePanel } from "./DeviceRuntimePanel.js";
import { FirmwareStoragePanel } from "./FirmwareStoragePanel.js";

export function DeviceFirmwareModal({ bridge, diagramId, onClose }: { bridge: JumperBenchBridge; diagramId: string; onClose(): void }) {
  const dialog = useDialogKeyboard<HTMLElement>(onClose);
  const [status, setStatus] = useState<FirmwareReply>({});
  const [ports, setPorts] = useState<NonNullable<FirmwareReply["ports"]>>([]);
  const [packages, setPackages] = useState<NonNullable<FirmwareReply["packages"]>>([]);
  const [port, setPort] = useState("");
  const [device, setDevice] = useState<FirmwareDevice | null>(null);
  const [packagePath, setPackagePath] = useState("");
  const [environment, setEnvironment] = useState("jb-stock");
  const [releases, setReleases] = useState<NonNullable<FirmwareReply["releases"]>>([]);
  const [message, setMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const [backupFirst, setBackupFirst] = useState(true);
  const [eraseAll, setEraseAll] = useState(false);
  const [plan, setPlan] = useState<FirmwarePlan | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [job, setJob] = useState<FirmwareJob | null>(null);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [view, setView] = useState<"board" | "settings">("board");
  const [bootMode, setBootMode] = useState<"auto" | "manual">("auto");
  const [baud, setBaud] = useState<115200 | 460800>(460800);
  const [runtimeReset, setRuntimeReset] = useState("");
  const active = useRef(true);
  const requestPending = useRef(false);
  const busy = working || job?.status === "running";
  const api = bridge.deviceFirmware;
  const jobKey = `jumperbench-firmware-job:${diagramId}`;
  const apiCall = (args: Omit<FirmwareRequest, "diagramId">) => {
    if (!api) throw new Error("Open the local app or MCP app to use device firmware tools");
    return api({ diagramId, ...args });
  };
  const refresh = async () => {
    const next = await apiCall({ action: "status" });
    if (!active.current) return;
    setStatus(next);
    if (next.ready) {
      const available = await apiCall({ action: "ports" });
      if (active.current) {
        setPorts(available.ports ?? []);
        if (port && !(available.ports ?? []).some(item => item.path === port)) { setPort(""); setDevice(null); setPlan(null); }
      }
    }
    if (next.workspace) {
      const found = await apiCall({ action: "packages" });
      if (active.current) setPackages(found.packages ?? []);
      const catalog = await apiCall({ action: "catalog" });
      if (active.current) setReleases(catalog.releases ?? []);
    }
  };
  const acceptJob = (next: FirmwareJob) => {
    setJob(next);
    try { if (next.status === "running") localStorage.setItem(jobKey, next.id); else localStorage.removeItem(jobKey); } catch { /* The server also keeps an operation record. */ }
    if (next.status === "succeeded" && next.device) {
      setDevice(next.device);
      if (next.action === "flash") {
        setView("board"); setRuntimeReset(next.id); setDevice(null); setBootMode("auto");
        setMessage("Firmware installed and verified. Refresh USB ports and connect to the board to use it. Its COM number may have changed; if it stays in download mode, tap RESET/EN first.");
      }
    }
  };
  const run = async (action: () => Promise<void>) => {
    if (busy || requestPending.current) return;
    requestPending.current = true;
    setWorking(true); setError("");
    try { await action(); } catch (cause) { if (active.current) setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { requestPending.current = false; if (active.current) setWorking(false); }
  };
  useEffect(() => {
    active.current = true;
    void run(async () => {
      await refresh();
      const retained = localStorage.getItem(jobKey);
      if (retained) {
        try { const result = await apiCall({ action: "job", jobId: retained }); if (active.current && result.job) acceptJob(result.job); }
        catch { localStorage.removeItem(jobKey); setError("The previous operation could not be recovered. Inspect the board before starting another flash."); }
      }
    });
    return () => { active.current = false; };
  }, [diagramId]);
  useEffect(() => {
    if (!job || job.status !== "running") return;
    let stopped = false, checking = false;
    const poll = async () => {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const reply = await apiCall({ action: "job", jobId: job.id });
        if (stopped || !reply.job) return;
        acceptJob(reply.job);
        if (reply.job.status !== "running") { setPlan(null); await refresh(); }
        setError("");
      } catch { if (!stopped) setError("Connection lost. The operation may still be running; do not start another flash. Reopen this panel after reconnecting."); }
      finally { checking = false; }
    };
    const timer = setInterval(() => void poll(), 1000); void poll();
    return () => { stopped = true; clearInterval(timer); };
  }, [job?.id, job?.status]);
  const review = (operation: "backup" | "flash") => run(async () => {
    let selected = packagePath;
    if (operation === "flash" && ["jb-stock", "micropython", "micropython-octal"].includes(environment)) {
      const staged = await apiCall({ action: "stage", port, releaseId: environment });
      selected = staged.stagedPath ?? "";
    }
    const reply = await apiCall({ action: "prepare", operation, port, packagePath: selected, backupFirst, eraseAll, bootMode, baud });
    setPlan(reply.plan ?? null); setAcknowledged(false);
  });
  const builtin = releases.find(release => release.id === environment);
  const visiblePackages = packages.filter(item => environment === "restore" ? item.backup : !item.backup && !item.path.startsWith("firmware/releases/"));
  const prompt = `Help me choose or build firmware for my ESP32-S3 project in ${status.workspace ?? "the linked project"}. JB stock provides configurable GPIO, PWM and saved input-to-output rules; MicroPython runs Python interactively; custom firmware supports dedicated programs. Ask what I want the physical project to do, then recommend an option. If building custom firmware, produce a compatible merged ESP32-S3 .bin with bootloader at offset zero. Do not flash or drive outputs without my instruction.`;
  return <div class="jb-popover-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section class="jb-modal jb-device-firmware" role="dialog" ref={dialog} tabIndex={-1} aria-modal="true" aria-label="Board">
      <header class="jb-modal-header"><div><h2>{view === "board" ? "Board" : "Device settings"}</h2><p>{view === "board" ? "Connect your hardware and work on your project" : "Firmware, backups and connection recovery · ESP32-S3"}</p></div>
        <button type="button" class="jb-btn jb-btn-ghost" aria-label="Close board" onClick={onClose}><IconX size={16} /></button></header>
      <div class="jb-modal-body">
        <div class="jb-device-row jb-device-navigation">{view === "board" ? <button class="jb-btn jb-btn-ghost" onClick={() => setView("settings")}>Device settings…</button> : <button class="jb-btn jb-btn-ghost" onClick={() => { setView("board"); setPlan(null); if (bootMode === "manual" && device) setMessage("The board may still be in download mode. Tap RESET/EN, Refresh USB ports, then Connect board to use its program."); }}>← Board controls</button>}</div>
        {!api ? <p>Open this circuit in the local server or MCP app to use firmware tools.</p> : <>
          {view === "settings" && <div class="jb-device-project"><strong>Project folder</strong><code>{status.workspace ?? (status.ready === undefined ? "Checking linked project…" : "No project folder linked")}</code></div>}
          {status.ready !== undefined && !status.workspace && <p>Link this circuit to its project folder before backing up or flashing. Ask your agent to open it with the project's workspacePath.</p>}
          {status.ready === false && <div class="jb-device-step"><h3>Set up local board tools</h3><p>Installs the USB serial and firmware helpers privately. This needs Python and a one-time internet download. Setting up tools does not change your board's firmware.</p>
            {status.pythonAvailable === false && <p>Install Python 3.10 or newer, then reopen this panel. No compiler or Arduino IDE is required.</p>}
            <button class="jb-btn" disabled={busy || !status.pythonAvailable} onClick={() => void run(async () => { const reply = await apiCall({ action: "setup" }); if (reply.job) acceptJob(reply.job); })}>Set up board tools</button></div>}
          <div class="jb-device-step"><h3>USB connection</h3><div class="jb-device-row">
            <select aria-label="Device port" value={port} disabled={busy || !status.ready || !status.workspace} onChange={event => { setPort(event.currentTarget.value); setDevice(null); setPlan(null); }}>
              <option value="">Select a USB serial port</option>{ports.map(item => <option key={item.path} value={item.path}>{item.path} · {item.description}</option>)}
            </select><button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => void run(refresh)}>Refresh</button>
            {view === "settings" && <button class="jb-btn" disabled={busy || !port} onClick={() => void run(async () => { setDevice(null); setPlan(null); const reply = await apiCall({ action: "probe", port, bootMode, baud }); if (reply.job) acceptJob(reply.job); })}>Identify for firmware operations</button>}
          </div>{status.ready && !ports.length && <p>No serial ports found. Connect a USB data cable, then Refresh. If identification fails, hold BOOT, tap RESET and try again.</p>}
            {device && <p class="jb-device-identified">{device.description} · {device.flashBytes / 1048576} MB flash · {device.mac}</p>}
          </div>
          <div hidden={view !== "board"}>
            {message && <p role="status">{message}</p>}
            <DeviceRuntimePanel request={apiCall} port={port} disabled={busy || view !== "board" || !status.ready || !status.workspace} diagramId={diagramId} resetKey={runtimeReset} onOpenSettings={() => setView("settings")} onRecognized={() => { setMessage(""); if (job?.status !== "running") setJob(null); }} />
          </div>
          {view === "settings" && <>
          {status.workspace && <FirmwareStoragePanel key={diagramId} request={apiCall} disabled={busy} revision={`${diagramId}:${job?.id ?? ""}:${job?.status ?? ""}`} onRemoved={refresh} />}
          <div class="jb-device-step"><h3>Connection recovery</h3>
            <p>Firmware operations need the ROM download mode, not just a working serial console. Identify may reset the board. If automatic entry fails: hold BOOT, tap RESET/EN, release BOOT, Refresh, and select the new bootloader port.</p>
            <label class="jb-device-checkbox"><input type="checkbox" checked={bootMode === "manual"} disabled={busy} onChange={event => { setBootMode(event.currentTarget.checked ? "manual" : "auto"); setPlan(null); setDevice(null); }} />Already in download mode · connect without another reset</label>
            <label>Transfer speed<select aria-label="Firmware transfer speed" value={baud} disabled={busy} onChange={event => { setBaud(Number(event.currentTarget.value) as typeof baud); setPlan(null); setDevice(null); }}><option value={460800}>Normal · 460800</option><option value={115200}>Conservative · 115200</option></select></label>
            <p class="jb-muted">Initial bootloader sync always uses 115200. A slower transfer helps errors during read/write; entering download mode is the first step for a sync failure. No erase or flash occurs during identification.</p>
          </div>
          <div class="jb-device-step"><h3>Install or restore firmware</h3>
            <p>Change firmware only when you want a different environment. Backup is optional and does not select firmware. Installation returns you to Board controls afterward.</p>
            <label>What would you like to install?<select aria-label="Firmware environment" value={environment} disabled={busy} onChange={event => { setEnvironment(event.currentTarget.value); setPackagePath(""); setPlan(null); setMessage(""); }}>
              <option value="jb-stock">JB stock · configurable electronics projects</option><option value="micropython">MicroPython · standard ESP32-S3</option><option value="micropython-octal">MicroPython · ESP32-S3 with Octal PSRAM</option><option value="custom">Custom firmware · choose a file</option><option value="restore">Restore a saved backup</option>
            </select></label>
            {environment === "jb-stock" && <p>Configure GPIO inputs, digital/PWM outputs and when → then rules. Save the project to run on the board without the app. No compiler is needed to install this bundled image. First release: ESP32-S3 with at least 8 MB flash; PSRAM is not used.</p>}
            {environment.startsWith("micropython") && <p>Official MicroPython 1.29.0. Run Python scripts through the REPL after installation. Choose the Octal version only for boards with Octal PSRAM, such as N16R8. The chip probe cannot determine this module variant for you.</p>}
            {builtin && <p class="jb-muted">Ready to install: {builtin.name} · {builtin.board} · minimum {builtin.minFlashBytes / 1048576} MB. Switching to this environment uses a full erase after backup, if selected, to start with clean storage.</p>}
            {["jb-stock", "micropython", "micropython-octal"].includes(environment) && !builtin && <p>{status.ready === undefined || working ? "Loading bundled releases…" : "This release is not bundled in the running server. Update/restart it before installing."}</p>}
            {environment === "custom" && <>
              <p>Choose a merged ESP32-S3 .bin from your computer. It will be copied into this project's firmware/imports folder. Standalone application images are not supported.</p>
              <input ref={fileInput} hidden type="file" accept=".bin" aria-label="Import merged firmware file" onChange={event => {
                const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (!file) return;
                void run(async () => {
                  if (file.size > 32 * 1048576) throw new Error("Firmware files must be 32 MB or smaller");
                  const bytes = new Uint8Array(await file.arrayBuffer()); let binary = "";
                  for (let offset = 0; offset < bytes.length; offset += 16384) binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
                  const reply = await apiCall({ action: "import", filename: file.name, fileBase64: btoa(binary) });
                  await refresh(); setPackagePath(reply.stagedPath ?? ""); setPlan(null); setMessage(`Imported ${file.name}. Review installation to continue.`);
                });
              }} />
              <button class="jb-btn" disabled={busy || !status.workspace} onClick={() => fileInput.current?.click()}>Choose firmware file…</button>
            </>}
            {["custom", "restore"].includes(environment) && <>
              <label>{environment === "restore" ? "Saved backup" : "Firmware already in this project"}<select aria-label="Firmware package" value={packagePath} disabled={busy || !status.workspace} onChange={event => { setPackagePath(event.currentTarget.value); setPlan(null); }}>
                <option value="">{environment === "restore" ? "Select a backup" : "Select an imported image or project package"}</option>{visiblePackages.map(item => <option key={item.path} value={item.path}>{item.name} · {item.path}</option>)}
              </select></label>
              {!visiblePackages.length && <p>{environment === "restore" ? "No saved backups in this project yet. Create one below." : "No custom firmware files in this project yet. Use Choose firmware file… above."}</p>}
            </>}
            <details><summary>Ask AI to help choose or build firmware</summary><p>{prompt}</p>
              <button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => void run(async () => { if (bridge.canSendMessage && await bridge.askAi(prompt)) setMessage("Sent to your AI conversation."); else { await navigator.clipboard.writeText(prompt); setMessage("Prompt copied. Paste it into your AI conversation."); } })}>{bridge.canSendMessage ? "Ask AI" : "Copy prompt for AI"}</button>
            </details>
            {message && <p role="status">{message}</p>}
            <p>Backups include the application, saved settings and flash data. They do not include eFuses and are intended for restoration to the same board.</p>
            <button class="jb-btn" disabled={busy || !device} onClick={() => void review("backup")}>Back up current firmware…</button>
            <label class="jb-device-checkbox"><input type="checkbox" checked={backupFirst} disabled={busy} onChange={event => { setBackupFirst(event.currentTarget.checked); setPlan(null); }} />Back up current firmware before flashing</label>
            <label class="jb-device-checkbox"><input type="checkbox" checked={builtin?.eraseAll || eraseAll} disabled={busy || !!builtin?.eraseAll} onChange={event => { setEraseAll(event.currentTarget.checked); setPlan(null); }} />Erase all flash data before installing (also removes saved settings){builtin?.eraseAll ? " · required for this environment" : ""}</label>
            <button class="jb-btn jb-btn-primary" disabled={busy || !device || (builtin ? device.flashBytes < builtin.minFlashBytes : !packagePath)} onClick={() => void review("flash")}>Review installation…</button>
          </div>
          {plan && <div class="jb-device-review" role="group" aria-label="Review firmware operation"><h3>3. Review {plan.action === "backup" ? "backup" : "installation"}</h3>
            <p><strong>{plan.device.description}</strong><br />{plan.port} · {plan.device.mac} · {plan.device.flashBytes / 1048576} MB</p>
            <p>{plan.bootMode === "manual" ? "Already in download mode; no connection reset" : "Automatic bootloader entry"} · transfer {plan.baud ?? 460800}</p>
            {plan.packageName && <p>Firmware: <strong>{plan.packageName}</strong><br />Intended board: {plan.board}{plan.sameBoardRestore ? " · Restore to original board" : ""}</p>}
            <p>{plan.backupFirst ? <>Backup destination: <code>{plan.backupFolder}</code></> : "No backup will be created."}</p>
            {plan.action === "flash" && <p>{plan.eraseAll ? "All flash contents will be erased after a successful backup, if selected." : "The firmware's target sectors will be replaced; a full erase is not selected."}</p>}
            <label class="jb-device-checkbox"><input type="checkbox" checked={acknowledged} disabled={busy} onChange={event => setAcknowledged(event.currentTarget.checked)} />{plan.action === "backup" ? "This is the board I want to back up." : "This firmware is intended for my board. I understand the selected flash contents will be replaced."}</label>
            <button class="jb-btn jb-btn-primary" disabled={busy || !acknowledged} onClick={() => void run(async () => { const reply = await apiCall({ action: "start", token: plan.token }); if (reply.job) acceptJob(reply.job); })}>{plan.action === "backup" ? "Create backup" : plan.sameBoardRestore ? "Restore firmware" : "Flash firmware"}</button>
            <button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => setPlan(null)}>Cancel</button>
          </div>}
          </>}
        </>}
        {job && <div class="jb-device-job" aria-live="polite"><strong>{job.phase}</strong>
          {job.status === "running" && <><progress max={100} value={job.percent} aria-label="Firmware operation progress" /><p>Keep the USB cable connected. You may close this panel; the local operation continues.</p></>}
          {job.backup && <p>Verified backup saved: <code>{job.backup.path}</code><br />SHA-256: <code>{job.backup.sha256}</code></p>}
          {job.error && <p role="alert">{job.error}</p>}
          {job.status === "succeeded" && job.action === "flash" && <p>Flash contents verified. The board was restarted; this does not yet verify that your application runs correctly.</p>}
          {job.logs && <details><summary>Operation log</summary><pre>{job.logs}</pre></details>}
        </div>}
        {error && <p role="alert" class="jb-device-error">{error}</p>}
      </div>
    </section>
  </div>;
}
