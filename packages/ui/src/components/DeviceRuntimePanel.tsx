import { useEffect, useRef, useState } from "preact/hooks";
import type { FirmwareReply, FirmwareRequest } from "@jumperbench/core";

type Pin = { pin: number; mode: "input" | "analog" | "output" | "pwm"; pull?: "none" | "up" | "down"; value?: number };
type Rule = { input: number; output: number; operator: "eq" | "gt" | "lt"; threshold: number; on: number; off: number };
type Project = { version: 1; autostart: boolean; pins: Pin[]; rules: Rule[] };
const empty: Project = { version: 1, autostart: false, pins: [], rules: [] };
const gpio = [...Array.from({ length: 15 }, (_, n) => n + 4), 21, 38, 39, 40, 41, 42, 47];
const pinOptions = (values = gpio) => values.map(pin => <option key={pin} value={pin}>GPIO{pin}</option>);
export function DeviceRuntimePanel({ request, port, disabled, diagramId, onOpenSettings, onRecognized, resetKey }: {
  request: (args: Omit<FirmwareRequest, "diagramId">) => Promise<FirmwareReply>; port: string; disabled: boolean; diagramId: string;
  onOpenSettings?: () => void; onRecognized?: () => void; resetKey?: string;
}) {
  const [kind, setKind] = useState<"jb-stock" | "micropython" | "serial">("serial");
  const [runtime, setRuntime] = useState<Record<string, unknown> | null>(null);
  const [project, setProject] = useState<Project>(empty);
  const [dirty, setDirty] = useState(false);
  const [code, setCode] = useState("import sys\nprint(sys.implementation)\n");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [polling, setPolling] = useState(false);
  const [ack, setAck] = useState(false);
  const [observed, setObserved] = useState("");
  const [sda, setSda] = useState(8), [scl, setScl] = useState(9);
  const [addresses, setAddresses] = useState<number[] | null>(null);
  const pending = useRef(false), active = useRef(true), current = useRef(0);
  useEffect(() => { active.current = true; return () => { active.current = false; current.current++; }; }, []);
  useEffect(() => { current.current++; setRuntime(null); setPolling(false); setAck(false); setError(""); setObserved(""); setProject(empty); setDirty(false); setAddresses(null); setKind("serial"); }, [port, diagramId, resetKey]);
  const call = async (command?: Record<string, unknown>, automatic = false, connectionKind: FirmwareRequest["runtimeKind"] = kind) => {
    if (pending.current || disabled || !port) return;
    pending.current = true; setBusy(true); if (!automatic) setError("");
    const version = current.current;
    try {
      const reply = await request({ action: "runtime", port, runtimeKind: connectionKind, command });
      if (active.current && current.current === version && reply.runtime) {
        setKind(reply.runtime.firmware === "jb-stock" ? "jb-stock" : reply.runtime.firmware === "micropython" ? "micropython" : "serial");
        setRuntime(reply.runtime); setObserved(new Date().toLocaleTimeString());
        if (!automatic && ["jb-stock", "micropython"].includes(String(reply.runtime.firmware))) onRecognized?.();
        if (Array.isArray(reply.runtime.addresses)) setAddresses(reply.runtime.addresses as number[]);
        if (reply.runtime.project && !automatic && (!dirty || command?.command === "configure")) {
          setProject(reply.runtime.project as Project); setDirty(false);
        }
      }
    } catch (cause) { if (active.current && current.current === version) { setError(String(cause instanceof Error ? cause.message : cause)); setPolling(false); setRuntime(null); } }
    finally { pending.current = false; if (active.current) setBusy(false); }
  };
  useEffect(() => {
    if (!polling || kind !== "jb-stock" || disabled) return;
    const timer = setInterval(() => { if (!document.hidden) void call({ command: "status" }, true); }, 1500);
    return () => clearInterval(timer);
  }, [polling, port, kind, disabled]);
  const edit = (next: Project) => { setProject(next); setDirty(true); setAck(false); };
  const updatePin = (index: number, value: Pin) => edit({ ...project, pins: project.pins.map((p, i) => i === index ? value : p) });
  const updateRule = (index: number, value: Rule) => edit({ ...project, rules: project.rules.map((r, i) => i === index ? value : r) });
  const values = (runtime?.values ?? []) as Array<{ pin: number; mode: string; value: number }>;
  const connected = runtime?.firmware === kind;
  const controlsDisabled = disabled || busy || !port;
  return <div class="jb-device-step jb-runtime"><h3>{runtime ? "Board controls" : "Connect your board"}</h3>
    {!runtime && <p>Select its USB port, then connect to see the controls available on this board. Work with a JB project, run Python, or inspect serial output, depending on the program already on the board.</p>}
    <div class="jb-device-row"><button class="jb-btn jb-btn-primary" disabled={controlsDisabled} onClick={() => { setPolling(false); void call(undefined, false, "auto"); }}>{busy ? runtime ? "Working…" : "Connecting…" : runtime ? "Reconnect board" : "Connect board"}</button>
      {runtime && <button class="jb-btn jb-btn-ghost" disabled={controlsDisabled} onClick={() => { current.current++; setRuntime(null); setPolling(false); setAck(false); setError(""); }}>Disconnect</button>}</div>
    {runtime && <p class="jb-device-identified">Connected on {port} · {kind === "serial" ? "Firmware: Unknown" : `${String(runtime.firmware)} ${String(runtime.version ?? "")}`} · Last response {observed}{runtime.uptimeMs !== undefined ? ` · Uptime ${Math.floor(Number(runtime.uptimeMs) / 1000)}s` : ""}</p>}
    {runtime && kind === "serial" && <><p>The serial port is available. This firmware has not exposed supported project controls. You can inspect serial output, check for a MicroPython REPL, or change firmware in device settings.</p>
      {runtime.pythonHint === true && <p>A Python prompt was observed. Use Check MicroPython REPL below to confirm it.</p>}
      {onOpenSettings && <button class="jb-btn jb-btn-ghost" disabled={controlsDisabled} onClick={onOpenSettings}>Open device settings</button>}</>}
    <details class="jb-connection-troubleshooting"><summary>Serial console & connection checks</summary>
      <p>Read serial output without sending commands, or explicitly check MicroPython. The MicroPython check interrupts the running Python program; it does not install MicroPython.</p>
      <div class="jb-device-row"><button class="jb-btn jb-btn-ghost" disabled={controlsDisabled} onClick={() => { setPolling(false); void call(undefined, false, "serial"); }}>Read serial output (2 seconds)</button>
        <button class="jb-btn jb-btn-ghost" disabled={controlsDisabled} onClick={() => { setPolling(false); void call(undefined, false, "micropython"); }}>Check MicroPython REPL</button></div>
    </details>
    {kind === "micropython" && <p>Scripts run in RAM, can change hardware or files, and must finish within 8 seconds. Running a script interrupts any current Python program.</p>}
    {kind === "jb-stock" && connected && <>
      <p>{runtime?.running ? "Project is running on the board" : "Project is stopped"}. Stopping releases configured pins to input mode. Disconnecting the app does not stop a running project.</p>
      <label class="jb-device-checkbox"><input type="checkbox" checked={polling} disabled={disabled} onChange={event => setPolling(event.currentTarget.checked)} />Read live values every 1.5 seconds while this panel is open</label>
      {!!values.length && <div class="jb-runtime-values">{values.map(value => <span key={value.pin}>GPIO{value.pin} · {value.mode}: <strong>{value.value}</strong></span>)}</div>}
      <h4>Project pins</h4>
      {project.pins.map((pin, index) => <div class="jb-device-row jb-runtime-row" key={index}>
        <select aria-label={`Pin ${index + 1}`} value={pin.pin} disabled={controlsDisabled} onChange={event => updatePin(index, { ...pin, pin: Number(event.currentTarget.value) })}>{pinOptions(pin.mode === "analog" ? gpio.filter(n => n <= 10) : gpio)}</select>
        <select aria-label={`Pin ${index + 1} mode`} value={pin.mode} disabled={controlsDisabled} onChange={event => { const mode = event.currentTarget.value as Pin["mode"]; updatePin(index, mode === "input" ? { pin: pin.pin, mode, pull: "none" } : mode === "analog" ? { pin: pin.pin <= 10 ? pin.pin : 4, mode } : { pin: pin.pin, mode, value: 0 }); }}>
          <option value="input">Digital input</option><option value="analog">Analog input · raw 0–4095</option><option value="output">Digital output · 0/1</option><option value="pwm">PWM output · 0–255</option></select>
        {pin.mode === "input" ? <select aria-label={`Pin ${index + 1} pull`} value={pin.pull} disabled={controlsDisabled} onChange={event => updatePin(index, { ...pin, pull: event.currentTarget.value as Pin["pull"] })}><option value="none">No pull</option><option value="up">Pull up</option><option value="down">Pull down</option></select>
          : pin.mode !== "analog" && <input type="number" aria-label={`Pin ${index + 1} initial value`} min={0} max={pin.mode === "pwm" ? 255 : 1} value={pin.value} disabled={controlsDisabled} onInput={event => updatePin(index, { ...pin, value: Number(event.currentTarget.value) })} />}
        <button class="jb-btn jb-btn-ghost" disabled={controlsDisabled} aria-label={`Remove pin ${index + 1}`} onClick={() => edit({ ...project, pins: project.pins.filter((_, i) => i !== index), rules: project.rules.filter(r => r.input !== pin.pin && r.output !== pin.pin) })}>Remove</button>
      </div>)}
      <button class="jb-btn jb-btn-ghost" disabled={controlsDisabled || project.pins.length >= 12} onClick={() => edit({ ...project, pins: [...project.pins, { pin: gpio.find(n => !project.pins.some(p => p.pin === n))!, mode: "input", pull: "none" }] })}>Add pin</button>
      <h4>When → then rules</h4>
      {project.rules.map((rule, index) => <div class="jb-device-row jb-runtime-row" key={index}>
        <select aria-label={`Rule ${index + 1} input`} value={rule.input} disabled={controlsDisabled} onChange={event => updateRule(index, { ...rule, input: Number(event.currentTarget.value) })}>{pinOptions(project.pins.filter(p => ["input", "analog"].includes(p.mode)).map(p => p.pin))}</select>
        <select aria-label={`Rule ${index + 1} comparison`} value={rule.operator} disabled={controlsDisabled} onChange={event => updateRule(index, { ...rule, operator: event.currentTarget.value as Rule["operator"] })}><option value="eq">equals</option><option value="gt">above</option><option value="lt">below</option></select>
        <input aria-label={`Rule ${index + 1} threshold`} type="number" min={0} max={4095} value={rule.threshold} disabled={controlsDisabled} onInput={event => updateRule(index, { ...rule, threshold: Number(event.currentTarget.value) })} />
        <span>→</span><select aria-label={`Rule ${index + 1} output`} value={rule.output} disabled={controlsDisabled} onChange={event => updateRule(index, { ...rule, output: Number(event.currentTarget.value) })}>{pinOptions(project.pins.filter(p => ["output", "pwm"].includes(p.mode)).map(p => p.pin))}</select>
        <label>Then<input aria-label={`Rule ${index + 1} on value`} type="number" min={0} max={255} value={rule.on} disabled={controlsDisabled} onInput={event => updateRule(index, { ...rule, on: Number(event.currentTarget.value) })} /></label>
        <label>Else<input aria-label={`Rule ${index + 1} off value`} type="number" min={0} max={255} value={rule.off} disabled={controlsDisabled} onInput={event => updateRule(index, { ...rule, off: Number(event.currentTarget.value) })} /></label>
        <button class="jb-btn jb-btn-ghost" disabled={controlsDisabled} aria-label={`Remove rule ${index + 1}`} onClick={() => edit({ ...project, rules: project.rules.filter((_, i) => i !== index) })}>Remove</button>
      </div>)}
      <button class="jb-btn jb-btn-ghost" disabled={controlsDisabled || project.rules.length >= 12 || !project.pins.some(p => ["input", "analog"].includes(p.mode)) || !project.pins.some(p => ["output", "pwm"].includes(p.mode) && !project.rules.some(r => r.output === p.pin))} onClick={() => edit({ ...project, rules: [...project.rules, { input: project.pins.find(p => ["input", "analog"].includes(p.mode))!.pin, output: project.pins.find(p => ["output", "pwm"].includes(p.mode) && !project.rules.some(r => r.output === p.pin))!.pin, operator: "eq", threshold: 1, on: 1, off: 0 }] })}>Add rule</button>
      <label class="jb-device-checkbox"><input type="checkbox" disabled={controlsDisabled} checked={project.autostart} onChange={event => edit({ ...project, autostart: event.currentTarget.checked })} />Start this saved project automatically when the board powers on</label>
      <label class="jb-device-checkbox"><input type="checkbox" checked={ack} disabled={controlsDisabled} onChange={event => setAck(event.currentTarget.checked)} />I checked the GPIO assignments, wiring and initial output values. Starting may drive connected hardware.</label>
      <div class="jb-device-row"><button class="jb-btn" disabled={controlsDisabled || !ack || !dirty} onClick={() => void call({ command: "configure", project })}>Save project to board</button>
        <button class="jb-btn jb-btn-primary" disabled={controlsDisabled || !ack || dirty || runtime?.running === true} onClick={() => void call({ command: "start" })}>Start project</button>
        <button class="jb-btn" disabled={controlsDisabled} onClick={() => void call({ command: "stop" })}>Stop project</button></div>
      {dirty && <p>Unsaved project changes. Saving stops the current project; use Start to run the new configuration.</p>}
      {runtime?.running === true && !dirty && project.pins.filter(p => ["output", "pwm"].includes(p.mode) && !project.rules.some(r => r.output === p.pin)).map(pin => <div class="jb-device-row" key={pin.pin}><label>GPIO{pin.pin} output<input aria-label={`GPIO${pin.pin} live output`} type="range" min={0} max={pin.mode === "pwm" ? 255 : 1} value={values.find(v => v.pin === pin.pin)?.value ?? pin.value} disabled={controlsDisabled || !ack} onChange={event => void call({ command: "write", pin: pin.pin, value: Number(event.currentTarget.value) })} /></label></div>)}
      <details><summary>Project JSON · for inspection or AI</summary><pre>{JSON.stringify(project, null, 2)}</pre></details>
      <details><summary>Find I2C devices</summary><p>Stop the project, check the two chosen pins and wiring, then scan for responding bus addresses. An address response does not identify or validate a sensor.</p>
        <div class="jb-device-row"><label>SDA<select aria-label="I2C SDA" disabled={controlsDisabled} value={sda} onChange={event => { setSda(Number(event.currentTarget.value)); setAck(false); }}>{pinOptions()}</select></label>
          <label>SCL<select aria-label="I2C SCL" disabled={controlsDisabled} value={scl} onChange={event => { setScl(Number(event.currentTarget.value)); setAck(false); }}>{pinOptions()}</select></label>
          <button class="jb-btn" disabled={controlsDisabled || !ack || runtime?.running === true || sda === scl} onClick={() => void call({ command: "i2c-scan", sda, scl })}>Scan I2C addresses</button></div>
        {addresses && <p>{addresses.length ? `Responding addresses: ${addresses.map(n => `0x${n.toString(16).padStart(2, "0")}`).join(", ")}` : "No addresses responded on these pins."}</p>}
      </details>
      <p class="jb-muted">First release: GPIO rules and raw analog readings. Servo, calibrated sensor drivers and canvas pin mapping are not included yet. GPIO19/20, memory, boot and console pins are excluded.</p>
    </>}
    {kind === "micropython" && connected && <><label>Python script<textarea aria-label="MicroPython script" rows={7} value={code} disabled={controlsDisabled} spellcheck={false} onInput={event => { setCode(event.currentTarget.value); setAck(false); }} /></label>
      <label class="jb-device-checkbox"><input type="checkbox" checked={ack} disabled={controlsDisabled} onChange={event => setAck(event.currentTarget.checked)} />Run this code on the board; it may control connected hardware.</label>
      <button class="jb-btn" disabled={controlsDisabled || !ack || !code.trim()} onClick={() => void call({ code })}>Run Python in RAM</button></>}
    {(runtime?.output !== undefined) && <pre aria-label="Device output">{String(runtime.output) || "No serial output received in this observation."}</pre>}
    {error && <p role="alert" class="jb-device-error">{error}</p>}
  </div>;
}
