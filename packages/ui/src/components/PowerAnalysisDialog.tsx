import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  comparePowerMeasurements, getPartDefinition, isPartGpioPin, normalizeWiringSpec, PowerMeasurementsSchema, PowerMeasurementTolerancesSchema,
  PowerTimelineOptionsSchema, runPowerTimelineAsync, simulateDiagram,
  type SimulationInputState, type WiringSpecInput,
} from "@jumperbench/core";
import { useDialogKeyboard } from "./useDialogKeyboard.js";
import { IconX } from "./Icons.js";
import { APP_VERSION, UI_BUILD } from "../version.js";
import { formatPowerWatts } from "./powerPresentation.js";

type Context = { circuit: WiringSpecInput; input: SimulationInputState };
type Timeline = Awaited<ReturnType<typeof runPowerTimelineAsync>>;
type Measurements = ReturnType<typeof PowerMeasurementsSchema.parse>;
type Comparison = ReturnType<typeof comparePowerMeasurements>;
type EventDraft = { id: number; timeSeconds: number; kind: "mode" | "switch" | "gpio" | "power"; target: string; value: string };

function downloadJson(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json;charset=utf-8" }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
function numberInput(label: string, value: number, change: (next: number) => void, min = 0) {
  return <label class="jb-field"><span class="jb-label">{label}</span><input class="jb-input" type="number" aria-label={label} min={min} step="any" value={Number.isFinite(value) ? value : ""}
    onInput={event => change(event.currentTarget.value.trim() ? Number(event.currentTarget.value) : Number.NaN)} /></label>;
}

/** Runs a frozen circuit scenario; opening analysis never edits the working circuit. */
export function PowerAnalysisDialog({ context, onClose }: { context: Context; onClose: () => void }) {
  const dialog = useDialogKeyboard(onClose, '[aria-label="Scenario duration (s)"]');
  const normalized = useMemo(() => normalizeWiringSpec(context.circuit), [context]);
  const [duration, setDuration] = useState(60), [step, setStep] = useState(1), [powered, setPowered] = useState(context.input.powered);
  const [events, setEvents] = useState<EventDraft[]>([]), [timeline, setTimeline] = useState<Timeline | null>(null);
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState(0), [error, setError] = useState("");
  const [measurements, setMeasurements] = useState<Measurements>([]), [measurementError, setMeasurementError] = useState("");
  const [comparison, setComparison] = useState<Comparison | null>(null), [measurementText, setMeasurementText] = useState("");
  const [comparisonError, setComparisonError] = useState("");
  const [voltagePct, setVoltagePct] = useState(5), [currentPct, setCurrentPct] = useState(5), [powerPct, setPowerPct] = useState(5);
  const [voltageAbsV, setVoltageAbsV] = useState(.01), [currentAbsMa, setCurrentAbsMa] = useState(.1), [powerAbsMw, setPowerAbsMw] = useState(1);
  const [advancedText, setAdvancedText] = useState("");
  const [allSamples, setAllSamples] = useState(false);
  const controller = useRef<AbortController | null>(null), fileInput = useRef<HTMLInputElement | null>(null), nextEventId = useRef(1);
  const alive = useRef(true);
  useLayoutEffect(() => { alive.current = true; return () => { alive.current = false; controller.current?.abort(); }; }, []);
  const input = { ...context.input, powered };
  const modeBoards = normalized.boards.filter(board => board.powerProfile?.kind === "load" || board.powerProfile?.kind === "system");
  const switchBoards = normalized.boards.filter(board => getPartDefinition(board)?.controls?.switch);
  const gpioPins = normalized.boards.flatMap(board => board.pins.filter(pin => isPartGpioPin(board, pin)).map(pin => ({ id: pin.ref, label: `${board.name} · ${pin.label}` })));
  const targets = (kind: EventDraft["kind"]) => kind === "mode" ? modeBoards.map(board => ({ id: board.id, label: board.name }))
    : kind === "switch" ? switchBoards.map(board => ({ id: board.id, label: board.name })) : kind === "gpio" ? gpioPins : [];
  const modeOptions = (target: string) => {
    const profile = normalized.boardMap.get(target)?.powerProfile;
    return profile?.kind === "load" || profile?.kind === "system" ? profile.modes.map(mode => ({ id: mode.id, label: mode.label ?? mode.id })) : [];
  };
  const values = (event: EventDraft) => event.kind === "mode" ? modeOptions(event.target) : event.kind === "gpio" ? [{ id: "high", label: "HIGH" }, { id: "low", label: "LOW" }]
    : [{ id: "on", label: event.kind === "power" ? "Power ON" : "Closed" }, { id: "off", label: event.kind === "power" ? "Power OFF" : "Open" }];
  const eventData = events.map(event => ({ timeSeconds: event.timeSeconds, ...(event.kind === "mode" ? { selectedModes: { [event.target]: event.value } }
    : event.kind === "switch" ? { switchClosed: { [event.target]: event.value === "on" } }
      : event.kind === "gpio" ? { gpioDrive: { [event.target]: event.value } } : { powered: event.value === "on" }) }));
  let advancedEvents: unknown[] = [], advancedError = "";
  try { if (advancedText.trim()) { const parsed: unknown = JSON.parse(advancedText); if (!Array.isArray(parsed)) throw new Error("Advanced events must be a JSON array."); advancedEvents = parsed; } } catch (failure) { advancedError = failure instanceof Error ? failure.message : "Invalid advanced events JSON."; }
  const options = PowerTimelineOptionsSchema.safeParse({ durationSeconds: duration, stepSeconds: step, events: [...eventData, ...advancedEvents] });
  const optionsError = advancedError || (options.success ? events.some(event => event.kind !== "power" && (!event.target || !event.value)) ? "Choose a target and value for each event." : ""
    : options.error.issues.slice(0, 3).map(issue => issue.message).join("; "));
  const tolerances = { voltagePct, currentPct, powerPct, voltageAbsV, currentAbsMa, powerAbsMw };
  const toleranceCheck = PowerMeasurementTolerancesSchema.safeParse(tolerances);
  const toleranceError = toleranceCheck.success ? "" : toleranceCheck.error.issues.slice(0, 3).map(issue => issue.message).join("; ");
  useLayoutEffect(() => { setTimeline(null); setError(""); }, [duration, step, powered, JSON.stringify(events), advancedText]);
  useLayoutEffect(() => { setComparison(null); setComparisonError(""); }, [powered, voltagePct, currentPct, powerPct, voltageAbsV, currentAbsMa, powerAbsMw]);
  const updateEvent = (id: number, patch: Partial<EventDraft>) => setEvents(current => current.map(event => event.id === id ? { ...event, ...patch } : event));
  const run = async () => {
    if (!options.success || optionsError) return;
    const abort = new AbortController(); controller.current = abort; setBusy(true); setError(""); setProgress(0);
    try { const result = await runPowerTimelineAsync(context.circuit, input, options.data, { signal: abort.signal, onProgress: completed => { if (alive.current) setProgress(completed); } }); if (alive.current) setTimeline(result); }
    catch (failure) { if (alive.current) setError(failure instanceof Error && failure.name === "AbortError" ? "Scenario cancelled after the current operating point." : failure instanceof Error ? failure.message : "Scenario analysis failed."); }
    finally { if (alive.current) setBusy(false); controller.current = null; }
  };
  const importMeasurements = (text: string) => {
    setMeasurementText(text); setComparison(null);
    try { const parsed = PowerMeasurementsSchema.safeParse(JSON.parse(text)); if (!parsed.success) throw new Error(parsed.error.issues.slice(0, 3).map(issue => `${issue.path.join(".")}: ${issue.message}`).join("; "));
      setMeasurements(parsed.data); setMeasurementError(""); }
    catch (failure) { setMeasurementError(failure instanceof Error ? failure.message : "Invalid measurement JSON."); }
  };
  const compare = () => {
    if (!toleranceCheck.success) return;
    try { setComparison(comparePowerMeasurements(context.circuit, input, measurements, toleranceCheck.data)); setComparisonError(""); }
    catch (failure) { setComparisonError(failure instanceof Error ? failure.message : "Comparison failed."); }
  };
  const example = () => {
    const simulation = simulateDiagram(normalized, input);
    if (!simulation.sourcePower?.length) { setMeasurementError("No modeled primary source is available for a synthetic example."); return; }
    downloadJson("synthetic-power-measurement-example.json", simulation.sourcePower.map(source => ({ sourcePinRef: source.pinRef, voltageV: source.voltageV, currentMa: source.currentMa, powerMw: source.powerMw,
      basis: "synthetic", conditions: "Generated from the current software model; not a bench measurement", equipment: "JumperBench synthetic example" })));
  };
  const exportSession = () => downloadJson("jumperbench-power-validation.json", { version: 1, kind: "jumperbench-power-validation", generatedAt: new Date().toISOString(), appVersion: APP_VERSION, appBuild: UI_BUILD,
    circuit: context.circuit, simulationInput: input, timelineOptions: options.success ? options.data : null, timeline, measurements, tolerances, comparison,
    scope: "Quasi-static DC scenarios and recorded-measurement comparison. Executable behavior programs only; no compiled firmware emulation, switching-waveform simulation or automatic hardware certification." });
  const samples = timeline?.samples ?? [], shownSamples = allSamples || samples.length <= 20 ? samples : [...samples.slice(0, 10), ...samples.slice(-10)];
  const maxPower = Math.max(1, ...samples.map(sample => Number.isFinite(sample.inputPowerMw) ? sample.inputPowerMw : 0));
  const plot = samples.filter(sample => Number.isFinite(sample.inputPowerMw)).map(sample => `${40 + sample.timeSeconds / Math.max(duration, .001) * 520},${170 - sample.inputPowerMw / maxPower * 145}`).join(" ");
  return <div class="jb-popover-backdrop" onClick={event => { if (event.currentTarget === event.target) onClose(); }}><div ref={dialog} class="jb-modal jb-modal-lg jb-power-analysis" role="dialog" aria-modal="true" aria-label="Power scenarios and validation" tabIndex={-1}>
    <div class="jb-modal-header"><div><strong>Power scenarios &amp; validation</strong><p class="jb-field-hint">A frozen copy of {context.circuit.title}. Working circuit controls stay unchanged.</p></div><button type="button" class="jb-btn jb-btn-ghost jb-btn-icon-sm" aria-label="Close" onClick={onClose}><IconX size={15} /></button></div>
    <div class="jb-modal-body jb-power-analysis-body">
      <p class="jb-field-hint">Runs successive DC operating points with configured startup, battery and first-order thermal models. Ripple values are analytical estimates. Saved behavior programs run against these operating points. Compiled firmware binaries, switching waveforms and uncharacterized hardware behavior are outside this calculation.</p>
      <fieldset class="jb-power-analysis-scenario" disabled={busy}>
      <label class="jb-power-profile-check"><input type="checkbox" checked={powered} onChange={event => setPowered(event.currentTarget.checked)} />Scenario starts with power ON</label>
      <div class="jb-power-profile-grid">{numberInput("Scenario duration (s)", duration, setDuration, .000001)}{numberInput("Sample interval (s)", step, setStep, .000001)}</div>
      <details class="jb-power-profile-evidence"><summary>Scenario events ({events.length})</summary><div class="jb-power-profile-content"><p class="jb-field-hint">Schedule explicit operating-mode, switch, GPIO or supply changes. A mode change is a scenario, not executed firmware.</p>
        {events.map((event, index) => <fieldset key={event.id} class="jb-power-profile-load"><legend>Event {index + 1}</legend><div class="jb-power-profile-grid">
          {numberInput(`Event ${index + 1} time (s)`, event.timeSeconds, timeSeconds => updateEvent(event.id, { timeSeconds }))}
          <label class="jb-field"><span class="jb-label">Action</span><select class="jb-input" aria-label={`Event ${index + 1} action`} value={event.kind} onChange={e => { const kind = e.currentTarget.value as EventDraft["kind"], target = targets(kind)[0]?.id ?? ""; updateEvent(event.id, { kind, target, value: kind === "mode" ? modeOptions(target)[0]?.id ?? "" : kind === "gpio" ? "high" : "on" }); }}>
            <option value="mode">Board operating mode</option><option value="switch">Switch/contact</option><option value="gpio">Manual GPIO</option><option value="power">Circuit power</option></select></label>
          {event.kind !== "power" && <label class="jb-field"><span class="jb-label">Target</span><select class="jb-input" aria-label={`Event ${index + 1} target`} value={event.target} onChange={e => updateEvent(event.id, { target: e.currentTarget.value, ...(event.kind === "mode" ? { value: modeOptions(e.currentTarget.value)[0]?.id ?? "" } : {}) })}>
            {!targets(event.kind).length && <option value="">No supported targets</option>}{targets(event.kind).map(target => <option value={target.id} key={target.id}>{target.label}</option>)}</select></label>}
          <label class="jb-field"><span class="jb-label">Value</span><select class="jb-input" aria-label={`Event ${index + 1} value`} value={event.value} onChange={e => updateEvent(event.id, { value: e.currentTarget.value })}>{values(event).map(value => <option key={value.id} value={value.id}>{value.label}</option>)}</select></label>
        </div><button type="button" class="jb-btn jb-btn-sm" onClick={() => setEvents(current => current.filter(item => item.id !== event.id))}>Remove event {index + 1}</button></fieldset>)}
        <button type="button" class="jb-btn jb-btn-sm" disabled={busy || events.length >= 100} onClick={() => { const target = modeBoards[0]?.id ?? ""; setEvents(current => [...current, { id: nextEventId.current++, timeSeconds: Math.min(5, duration), kind: "mode", target, value: modeOptions(target)[0]?.id ?? "" }]); }}>Add scenario event</button>
      </div></details>
      <details class="jb-power-profile-evidence"><summary>Device and power commands</summary><div class="jb-power-profile-content"><p class="jb-field-hint">Schedule runtimeCommands or componentProps as an array of events with timeSeconds. Charger, protection and negotiation commands apply once at the event time. Saved behavior programs also run automatically.</p><textarea class="jb-input jb-power-model-json" aria-label="Advanced scenario events (JSON)" rows={6} value={advancedText} spellcheck={false} placeholder='[{"timeSeconds":1,"runtimeCommands":{"charger1":{"charger":{"enabled":false}}}}]' onInput={event => setAdvancedText(event.currentTarget.value)} /></div></details>
      </fieldset>
      {optionsError && <p class="jb-power-profile-error" role="alert">{optionsError}</p>}
      <div class="jb-power-profile-actions"><button type="button" class="jb-btn jb-btn-primary jb-btn-sm" disabled={busy || Boolean(optionsError)} onClick={() => void run()}>Run scenario</button>{busy && <><button type="button" class="jb-btn jb-btn-sm" onClick={() => controller.current?.abort()}>Cancel scenario</button><span role="status">Computed {progress} operating points. Cancellation takes effect after the current point.</span></>}</div>
      {error && <p class="jb-power-profile-error" role="alert">{error}</p>}
      {timeline && <section class="jb-power-analysis-result" aria-label="Scenario results"><strong>{timeline.complete ? "Supported scenario complete" : "Scenario has incomplete or unsupported results"}</strong><p class="jb-field-hint">Source energy: {timeline.energyWh.toPrecision(4)} Wh · {samples.length} operating points.</p>
        <svg class="jb-power-analysis-plot" viewBox="0 0 600 210" role="img" aria-label="Gross primary source input power over scenario time"><title>Primary source input power (W) over time (s)</title><path d="M40 20V170H560" fill="none" stroke="currentColor" opacity=".4" /><polyline points={plot} fill="none" stroke="var(--jb-accent)" stroke-width="2" /><text x="40" y="195">0 s</text><text x="510" y="195">{duration} s</text><text x="45" y="15">{formatPowerWatts(maxPower)} max</text></svg>
        {timeline.issues.length > 0 && <details class="jb-power-profile-evidence"><summary>{timeline.issues.length} scenario checks</summary><ul class="jb-power-analysis-issues">{timeline.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul></details>}
        <div class="jb-power-analysis-table"><table><thead><tr><th>Time (s)</th><th>Input (W)</th><th>Battery SOC</th><th>Temperature (°C)</th><th>Model status</th></tr></thead><tbody>{shownSamples.map(sample => <tr key={sample.timeSeconds}><td>{sample.timeSeconds}</td><td>{(sample.inputPowerMw / 1000).toPrecision(4)}</td><td>{Object.entries(sample.batterySoc).map(([id, soc]) => `${id}: ${(soc * 100).toFixed(2)}%`).join(" · ") || "—"}</td><td>{Object.entries(sample.temperaturesC).map(([id, temperature]) => `${id}: ${temperature.toFixed(2)}`).join(" · ") || "—"}</td><td title={sample.issues.join("; ")}>{sample.valid ? "Supported" : "Review"}</td></tr>)}</tbody></table></div>
        {samples.some(sample => sample.runtimeStates || sample.programStates || sample.signalDomains) && <details class="jb-power-profile-evidence"><summary>Device and program states</summary><pre class="jb-power-model-json">{JSON.stringify(shownSamples.map(sample => ({ timeSeconds: sample.timeSeconds, runtimeStates: sample.runtimeStates, programStates: sample.programStates, signalDomains: sample.signalDomains })), null, 2)}</pre></details>}
        {samples.length > 20 && <button type="button" class="jb-btn jb-btn-sm" aria-expanded={allSamples} onClick={() => setAllSamples(current => !current)}>{allSamples ? "Show fewer samples" : `Show all ${samples.length} samples`}</button>}
      </section>}
      <details class="jb-power-profile-evidence"><summary>Compare recorded measurements</summary><div class="jb-power-profile-content"><p class="jb-field-hint">Import source-terminal readings with sourcePinRef, voltageV, currentMa, basis, conditions and equipment. Only records explicitly marked measured represent bench data. Comparison is against the selected initial operating point.</p>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={event => { const file = event.currentTarget.files?.[0]; if (file) void file.text().then(text => { if (alive.current) importMeasurements(text); }).catch(failure => { if (alive.current) setMeasurementError(String(failure)); }); event.currentTarget.value = ""; }} />
        <div class="jb-power-profile-actions"><button type="button" class="jb-btn jb-btn-sm" onClick={() => fileInput.current?.click()}>Import measurement JSON</button><button type="button" class="jb-btn jb-btn-sm" onClick={example}>Download synthetic example</button></div>
        <label class="jb-field"><span class="jb-label">Measurement records (JSON)</span><textarea class="jb-input jb-power-model-json" rows={5} aria-label="Measurement records (JSON)" value={measurementText} onInput={event => importMeasurements(event.currentTarget.value)} /></label>
        {measurements.length > 0 && <p class="jb-field-hint">Loaded {measurements.length} records: {measurements.filter(record => record.basis === "measured").length} measured, {measurements.filter(record => record.basis === "synthetic").length} synthetic.</p>}
        <details class="jb-power-profile-evidence"><summary>Comparison tolerances</summary><div class="jb-power-profile-grid">{numberInput("Voltage tolerance (%)", voltagePct, setVoltagePct)}{numberInput("Current tolerance (%)", currentPct, setCurrentPct)}{numberInput("Power tolerance (%)", powerPct, setPowerPct)}{numberInput("Absolute voltage tolerance (V)", voltageAbsV, setVoltageAbsV)}{numberInput("Absolute current tolerance (mA)", currentAbsMa, setCurrentAbsMa)}{numberInput("Absolute power tolerance (mW)", powerAbsMw, setPowerAbsMw)}</div></details>
        {(measurementError || toleranceError || comparisonError) && <p class="jb-power-profile-error" role="alert">{measurementError || toleranceError || comparisonError}</p>}
        <button type="button" class="jb-btn jb-btn-sm" disabled={!measurements.length || Boolean(measurementError || toleranceError)} onClick={compare}>Compare measurements</button>
        {comparison && <section aria-label="Measurement comparison"><strong>{comparison.passed ? "Within selected tolerances" : "Comparison needs review"}</strong><p class="jb-field-hint">{comparison.simulationValid ? "Supported source operating point." : "The model is incomplete or outside supported conditions."}</p>
          <div class="jb-power-analysis-table"><table><thead><tr><th>Source</th><th>Recorded V / mA / mW</th><th>Predicted V / mA / mW</th><th>Result</th></tr></thead><tbody>{comparison.comparisons.map((row, index) => <tr key={`${row.sourcePinRef}:${index}`}><td>{row.sourcePinRef}</td><td>{row.measured.voltageV.toPrecision(4)} / {row.measured.currentMa.toPrecision(4)} / {row.measured.powerMw.toPrecision(4)}</td><td>{row.predicted ? `${row.predicted.voltageV.toPrecision(4)} / ${row.predicted.currentMa.toPrecision(4)} / ${row.predicted.powerMw.toPrecision(4)}` : "Unsupported"}</td><td title={row.reasons.join("; ")}>{row.passed ? "Within tolerance" : "Review"}</td></tr>)}</tbody></table></div>
          <ul class="jb-power-analysis-issues">{comparison.notes.map((note, index) => <li key={index}>{note}</li>)}</ul>
        </section>}
      </div></details>
    </div>
    <div class="jb-modal-footer"><button type="button" class="jb-btn jb-btn-sm" onClick={exportSession}>Export validation report</button><button type="button" class="jb-btn jb-btn-sm" onClick={onClose}>Close</button></div>
  </div></div>;
}
