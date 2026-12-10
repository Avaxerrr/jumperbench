import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { PowerProfileInput, PowerProfile, PowerLoadModel, NormalizedPin } from "@jumperbench/core";
import { PowerProfileSchema, validatePowerProfileForPins } from "@jumperbench/core";

interface PinChoice { id: string; label?: string; role?: NormalizedPin["role"]; unused?: boolean }
interface Props {
  value?: PowerProfileInput | null;
  pins: readonly PinChoice[];
  defaultVoltageV?: number;
  stock?: boolean;
  onApply?: (profile: PowerProfile | undefined) => void;
  onDraftChange?: (profile: PowerProfile | undefined, valid: boolean) => void;
}

function NumberField({ label, value, min = 0, onChange }: { label: string; value: number | undefined; min?: number; onChange: (value: number) => void }) {
  return <label class="jb-field"><span class="jb-label">{label}</span><input type="number" class="jb-input" aria-label={label}
    required min={min} step="any" value={Number.isFinite(value) ? String(value) : ""}
    onInput={e => onChange(e.currentTarget.value.trim() ? Number(e.currentTarget.value) : Number.NaN)} /></label>;
}
interface AdvancedDraft { text: string; valueKey: string | undefined; error: string }
function OptionalNumberField({label,value,onChange}:{label:string;value?:number;onChange:(value:number|undefined)=>void}) {
  return <label class="jb-field"><span class="jb-label">{label}</span><input class="jb-input" type="number" min="0.000001" step="any" aria-label={label} placeholder="Unspecified" value={value??""} onInput={event=>onChange(event.currentTarget.value.trim()?Number(event.currentTarget.value):undefined)} /></label>;
}
function AdvancedJsonField({ label, value, hint, required = false, array = false, draftId, cache, errorContext, onChange, onValidity }: { label: string; value: unknown; hint: string; required?: boolean; array?: boolean; draftId: string; cache: Map<string, AdvancedDraft>; errorContext?: string; onChange: (value: unknown) => void; onValidity: (message: string) => void }) {
  const key = JSON.stringify(value);
  const currentDraft = () => { const prior = cache.get(draftId); if (prior && prior.valueKey === key) return prior;
    const next = { text: value === undefined ? "" : JSON.stringify(value, null, 2), valueKey: key, error: "" }; cache.set(draftId, next); return next; };
  const [text, setText] = useState(() => currentDraft().text);
  useLayoutEffect(() => { const draft = currentDraft(); setText(draft.text); onValidity(draft.error); }, [key, draftId]);
  const storeDraft = (text: string, error: string, valueKey = key) => { cache.set(draftId, { text, valueKey, error }); setText(text); onValidity(error); };
  const description = errorContext ? `${errorContext} · ${label}` : label;
  return <details class="jb-power-profile-evidence"><summary>{label}</summary><div class="jb-power-profile-content">
    <p class="jb-field-hint">{hint}{!required && " Leave blank to omit this model."}</p>
    <textarea class="jb-input jb-power-model-json" aria-label={label} rows={5} value={text} spellcheck={false} onInput={event => {
      const next = event.currentTarget.value;
      if (!next.trim()) { if (required) { storeDraft(next, `${description} is required.`); return; } storeDraft(next, "", undefined); onChange(undefined); return; }
      try { const parsed: unknown = JSON.parse(next); if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)!==array) { storeDraft(next, `${description}: enter a model ${array?"array":"object"}.`); return; } storeDraft(next, "", JSON.stringify(parsed)); onChange(parsed); }
      catch { storeDraft(next, `${description}: enter valid JSON before applying the profile.`); }
    }} />
  </div></details>;
}
const nextId = (prefix: string, ids: string[]) => { let n = 1; while (ids.includes(`${prefix}${n}`)) n++; return `${prefix}${n}`; };
const initialProfile = (value: PowerProfileInput | null | undefined): PowerProfileInput | undefined => value === null
  ? { version: 1, kind: "reference", reason: "No electrical power model is assigned" } : value;
const linearCharacteristics = (value?: Extract<PowerProfileInput, { kind: "converter" }>["characteristics"]) => value?.thermal ? { thermal: value.thermal } : undefined;

/** Data shared by stock instances, custom boards and My Library. Applying a profile never changes terminals. */
export function PowerProfileEditor({ value, pins, defaultVoltageV = 3.3, stock, onApply, onDraftChange }: Props) {
  const [draft, setDraft] = useState<PowerProfileInput | undefined>(() => initialProfile(value));
  const [saved, setSaved] = useState(false);
  const [advancedErrors, setAdvancedErrors] = useState<Record<string, string>>({});
  const advancedDrafts = useRef(new Map<string, AdvancedDraft>());
  const discardAdvanced = (matches: (key: string) => boolean) => { for (const key of advancedDrafts.current.keys()) if (matches(key)) advancedDrafts.current.delete(key);
    setAdvancedErrors(errors => Object.fromEntries(Object.entries(errors).filter(([key]) => !matches(key)))); };
  const valueKey = JSON.stringify(value), pinKey = pins.map(p => `${p.id}:${Boolean(p.unused)}`).join("\0");
  useLayoutEffect(() => { setDraft(initialProfile(value)); setSaved(false); setAdvancedErrors({}); advancedDrafts.current.clear(); }, [valueKey]);
  const parsed = draft === undefined ? undefined : PowerProfileSchema.safeParse(draft);
  const pinErrors = parsed?.success ? validatePowerProfileForPins(parsed.data, pins.map(p => ({ id: p.id, unused: Boolean(p.unused) }))) : [];
  const error = [parsed && !parsed.success ? parsed.error.issues.slice(0, 3).map(issue => `${issue.path.join(".")}: ${issue.message}`).join("; ") : pinErrors.join("; "), ...Object.values(advancedErrors)].filter(Boolean).join("; ");
  const validProfile = parsed?.success && !pinErrors.length ? parsed.data : undefined;
  const draftKey = JSON.stringify(draft);
  useLayoutEffect(() => { onDraftChange?.(validProfile, !error); }, [draftKey, pinKey, error]);
  const update = (profile: PowerProfileInput | undefined) => { setDraft(profile); setSaved(false); };
  const supply = pins.find(p => p.role?.startsWith("power_") || /^(VCC|VIN|VDD|3V3|5V|VBAT)$/i.test(p.id))?.id ?? pins[0]?.id ?? "";
  const ground = pins.find(p => p.role === "gnd" || /^(GND|VSS|NEG)$/i.test(p.id))?.id ?? pins.find(p => p.id !== supply)?.id ?? "";
  const nominal = Number.isFinite(defaultVoltageV) && defaultVoltageV > 0 ? defaultVoltageV : 3.3;
  const initialLoad = (id: string) => ({ id, pinId: supply, returnPinId: ground, nominalVoltageV: nominal, minVoltageV: Number.NaN, maxVoltageV: Number.NaN,
    model: { type: "constant-current" as const, typicalMa: Number.NaN, peakMa: Number.NaN } });
  const selectKind = (kind: string) => {
    setAdvancedErrors({});
    advancedDrafts.current.clear();
    if (kind === "default") { update(undefined); return; }
    if (kind === "reference") { update({ version: 1, kind: "reference", reason: "Current draw is unspecified" }); return; }
    if (kind === "load") { update({ version: 1, kind: "load", evidence: { basis: "configured" }, selectedMode: "mode1", modes: [{ id: "mode1", label: "Operating", loads: [initialLoad("load1")] }] }); return; }
    if (kind === "system") {
      const modes = draft?.kind === "load" ? draft.modes : [{ id: "mode1", label: "Operating", loads: [{ ...initialLoad("load1"), model: { type: "unknown" as const, reason: "Own consumption has not been characterized" } }] }];
      update({ version: 1, kind: "system", evidence: draft?.evidence ?? { basis: "configured" }, selectedMode: draft?.kind === "load" ? draft.selectedMode : "mode1", modes, converters: [], connections: [] }); return;
    }
    if (kind === "battery") { update({ version: 1, kind: "battery", evidence: { basis: "configured" }, positivePinId: supply, negativePinId: ground,
      model: { capacityMah: Number.NaN, initialSoc: 1, internalResistanceOhms: Number.NaN, ocvCurve: [{ soc: 0, voltageV: Number.NaN }, { soc: 1, voltageV: Number.NaN }] } }); return; }
    update({ version: 1, kind: "converter", evidence: { basis: "configured" }, input: { pinId: supply, returnPinId: ground, minVoltageV: Number.NaN, maxVoltageV: Number.NaN },
      output: { pinId: pins.find(p => /OUT/i.test(p.id))?.id ?? pins.find(p => p.id !== supply && p.id !== ground)?.id ?? "", returnPinId: ground, voltageV: Number.NaN },
      efficiency: Number.NaN, quiescentMa: 0, dropoutV: 0, outputResistanceOhms: .05, enabled: true });
  };
  const pinField = (label: string, selected: string, change: (id: string) => void) => <label class="jb-field"><span class="jb-label">{label}</span>
    <select class="jb-input" aria-label={label} value={selected} onChange={e => change(e.currentTarget.value)}>
      {!pins.some(p => p.id === selected) && <option value={selected}>{selected || "Choose a terminal"}{selected ? " (missing)" : ""}</option>}
      {pins.map(p => <option key={p.id} value={p.id} disabled={p.unused}>{p.label && p.label !== p.id ? `${p.label} (${p.id})` : p.id}{p.unused ? " (unused)" : ""}</option>)}
    </select></label>;

  return <details class="jb-power-profile-editor">
    <summary>Electrical power profile</summary>
    <div class="jb-power-profile-content">
      <p class="jb-field-hint">Supply data describes this part's own demand. External loads are accounted for separately. Missing consumption stays unknown.</p>
      {draft && draft.kind !== "reference" && draft.kind !== "system" && <p class="jb-field-hint">This aggregate profile replaces the part's internal DC model. Connect the declared supply and return pins explicitly; firmware, GPIO and implicit USB behavior are not executed.</p>}
      {draft?.kind === "system" && <p class="jb-field-hint">A board power system combines its own demand, internal copper paths, regulated outputs and an explicitly supplied manual GPIO driver. Optional behavior programs execute in timed scenarios. Compiled firmware binaries are not emulated.</p>}
      {stock && <p class="jb-field-hint">Changes apply to this circuit instance. Saved profiles retain their stated evidence; they do not alter the manufacturer catalog.</p>}
      <label class="jb-field"><span class="jb-label">Profile behavior</span><select class="jb-input" aria-label="Power profile behavior" value={draft?.kind ?? "default"} onChange={e => selectKind(e.currentTarget.value)}>
        <option value="default">Use component default</option><option value="reference">Reference only / unknown consumption</option>
        <option value="load">Supply load / operating modes</option><option value="converter">DC converter</option><option value="system">Board power system / GPIO</option><option value="battery">Battery discharge / charge scenario</option>
      </select></label>

      {draft?.kind === "reference" && <label class="jb-field"><span class="jb-label">Reason / limits</span><input class="jb-input" aria-label="Power profile reference reason" value={draft.reason ?? ""} onInput={e => update({ ...draft, reason: e.currentTarget.value.trim() ? e.currentTarget.value : undefined })} /></label>}

      {(draft?.kind === "load" || draft?.kind === "system") && (() => {
        const mode = draft.modes.find(m => m.id === draft.selectedMode) ?? draft.modes[0];
        if (!mode) return null;
        const changeMode = (next: typeof mode) => update({ ...draft, modes: draft.modes.map(m => m.id === mode.id ? next : m) });
        return <>
          <label class="jb-field"><span class="jb-label">Operating mode</span><select class="jb-input" aria-label="Power profile operating mode" value={mode.id} onChange={e => update({ ...draft, selectedMode: e.currentTarget.value })}>
            {draft.modes.map(m => <option key={m.id} value={m.id}>{m.label || m.id}</option>)}
          </select></label>
          <label class="jb-field"><span class="jb-label">Mode name</span><input class="jb-input" aria-label="Power mode name" value={mode.label ?? mode.id} onInput={e => changeMode({ ...mode, label: e.currentTarget.value })} /></label>
          <div class="jb-power-profile-actions"><button type="button" class="jb-btn jb-btn-sm" onClick={() => { const id = nextId("mode", draft.modes.map(m => m.id)); update({ ...draft, selectedMode: id, modes: [...draft.modes, { ...mode, id, label: `Mode ${draft.modes.length + 1}`, loads: mode.loads.map(l => ({ ...l, model: { ...l.model } })) }] }); }}>Add operating mode</button>
            {draft.modes.length > 1 && <button type="button" class="jb-btn jb-btn-sm" onClick={() => { discardAdvanced(key => key.startsWith(`startup:${mode.id}:`)); const modes = draft.modes.filter(m => m.id !== mode.id); update({ ...draft, modes, selectedMode: modes[0]!.id }); }}>Remove operating mode</button>}</div>
          {mode.loads.map((load, index) => {
            const prefix = `Load ${index + 1}`;
            const change = (next: typeof load) => update({ ...draft, modes: draft.modes.map(m => ({ ...m, loads: m.loads.map(l => l.id !== load.id ? l : m.id === mode.id ? next : { ...l, pinId: next.pinId, returnPinId: next.returnPinId }) })) });
            const changeModel = (model: PowerLoadModel) => change({ ...load, model });
            return <fieldset key={`${mode.id}:${load.id}`} class="jb-power-profile-load"><legend>{prefix} · {load.id}</legend>
              <div class="jb-power-profile-grid">{pinField(`${prefix} supply pin`, load.pinId, id => change({ ...load, pinId: id }))}{pinField(`${prefix} return pin`, load.returnPinId, id => change({ ...load, returnPinId: id }))}</div>
              <div class="jb-power-profile-grid"><NumberField label={`${prefix} nominal voltage (V)`} value={load.nominalVoltageV} min={.000001} onChange={n => change({ ...load, nominalVoltageV: n })} />
                <NumberField label={`${prefix} minimum voltage (V)`} value={load.minVoltageV} min={0} onChange={n => change({ ...load, minVoltageV: n })} />
                <NumberField label={`${prefix} maximum voltage (V)`} value={load.maxVoltageV} min={.000001} onChange={n => change({ ...load, maxVoltageV: n })} /></div>
              <p class="jb-field-hint">Enter the supported supply range from the component data. A nominal voltage alone does not specify operating limits.</p>
              <label class="jb-field"><span class="jb-label">Load model</span><select class="jb-input" aria-label={`${prefix} model`} value={load.model.type} onChange={e => changeModel(e.currentTarget.value === "unknown" ? { type: "unknown", reason: "Consumption has not been characterized" } : e.currentTarget.value === "resistance" ? { type: "resistance", resistanceOhms: Number.NaN } : e.currentTarget.value === "constant-power" ? { type: "constant-power", typicalMw: Number.NaN, peakMw: Number.NaN } : { type: "constant-current", typicalMa: Number.NaN, peakMa: Number.NaN })}>
                <option value="constant-current">Constant current</option><option value="resistance">Resistance</option><option value="constant-power">Constant power</option><option value="unknown">Unknown consumption</option>
              </select></label>
              {load.model.type === "unknown" && <label class="jb-field"><span class="jb-label">Unknown consumption reason</span><textarea class="jb-input" aria-label={`${prefix} unknown reason`} rows={2} value={load.model.reason} onInput={e => changeModel({ type: "unknown", reason: e.currentTarget.value })} /></label>}
              {load.model.type === "constant-current" && <div class="jb-power-profile-grid"><NumberField label={`${prefix} typical current (mA)`} value={load.model.typicalMa} onChange={n => changeModel({ ...load.model, type: "constant-current", typicalMa: n, peakMa: load.model.type === "constant-current" ? load.model.peakMa : 0 })} />
                <NumberField label={`${prefix} peak current (mA)`} value={load.model.peakMa} onChange={n => changeModel({ type: "constant-current", typicalMa: load.model.type === "constant-current" ? load.model.typicalMa : 0, peakMa: n })} /></div>}
              {load.model.type === "constant-power" && <div class="jb-power-profile-grid"><NumberField label={`${prefix} typical power (mW)`} value={load.model.typicalMw} onChange={n => changeModel({ type: "constant-power", typicalMw: n, peakMw: load.model.type === "constant-power" ? load.model.peakMw : 0 })} />
                <NumberField label={`${prefix} peak power (mW)`} value={load.model.peakMw} onChange={n => changeModel({ type: "constant-power", typicalMw: load.model.type === "constant-power" ? load.model.typicalMw : 0, peakMw: n })} /></div>}
              {load.model.type === "resistance" && <NumberField label={`${prefix} resistance (Ω)`} value={load.model.resistanceOhms} min={.0001} onChange={n => changeModel({ type: "resistance", resistanceOhms: n })} />}
              <AdvancedJsonField label={`${prefix} startup model`} value={load.startup} hint="Optional startup scenario: durationMs and currentMultiplier. This scales the declared load during the configured startup window."
                draftId={`startup:${mode.id}:${load.id}`} cache={advancedDrafts.current} errorContext={`Mode ${mode.label ?? mode.id}`}
                onChange={startup => change({ ...load, startup: startup as typeof load.startup })} onValidity={message => setAdvancedErrors(errors => ({ ...errors, [`startup:${mode.id}:${load.id}`]: message }))} />
              {mode.loads.length > 1 && <button type="button" class="jb-btn jb-btn-sm" onClick={() => { discardAdvanced(key => draft.modes.some(m => key === `startup:${m.id}:${load.id}`)); update({ ...draft, modes: draft.modes.map(m => ({ ...m, loads: m.loads.filter(l => l.id !== load.id) })) }); }}>Remove {prefix.toLowerCase()}</button>}
            </fieldset>;
          })}
          <button type="button" class="jb-btn jb-btn-sm" onClick={() => { const id = nextId("load", draft.modes.flatMap(m => m.loads.map(l => l.id))); update({ ...draft, modes: draft.modes.map(m => ({ ...m, loads: [...m.loads, initialLoad(id)] })) }); }}>Add supply input</button>
          <p class="jb-field-hint">Supply and return mappings are shared by every mode. Enter each mode's demand separately; an off rail needs an explicit zero-current or zero-power load.</p>
          <p class="jb-field-hint">The selected mode is a scenario, not firmware execution. Voltage outside the declared range is unsupported.</p>
        </>;
      })()}

      {draft?.kind === "converter" && <>
        <label class="jb-field"><span class="jb-label">Conversion topology</span><select class="jb-input" aria-label="Converter topology" value={draft.topology ?? "switching"} onChange={e => update({ ...draft, topology: e.currentTarget.value as "switching" | "linear", dropoutBehavior:e.currentTarget.value === "linear" ? draft.dropoutBehavior : undefined, efficiency: e.currentTarget.value === "linear" ? 1 : Number.NaN, characteristics: e.currentTarget.value === "linear" ? linearCharacteristics(draft.characteristics) : draft.characteristics })}>
          <option value="switching">Switching DC converter</option><option value="linear">Linear regulator</option>
        </select></label>
        <div class="jb-power-profile-grid">{pinField("Converter input pin", draft.input.pinId, id => update({ ...draft, input: { ...draft.input, pinId: id } }))}{pinField("Converter input return", draft.input.returnPinId, id => update({ ...draft, input: { ...draft.input, returnPinId: id } }))}
          {pinField("Converter output pin", draft.output.pinId, id => update({ ...draft, output: { ...draft.output, pinId: id } }))}{pinField("Converter output return", draft.output.returnPinId, id => update({ ...draft, output: { ...draft.output, returnPinId: id } }))}
          <NumberField label="Converter minimum input (V)" value={draft.input.minVoltageV} onChange={n => update({ ...draft, input: { ...draft.input, minVoltageV: n } })} />
          <NumberField label="Converter maximum input (V)" value={draft.input.maxVoltageV} min={.000001} onChange={n => update({ ...draft, input: { ...draft.input, maxVoltageV: n } })} />
          <NumberField label="Converter output voltage (V)" value={draft.output.voltageV} min={.000001} onChange={n => update({ ...draft, output: { ...draft.output, voltageV: n } })} />
          <OptionalNumberField label="Converter output limit (mA)" value={draft.output.maxCurrentMa} onChange={n => update({ ...draft, output: { ...draft.output, maxCurrentMa: n } })} />
          {draft.topology !== "linear" && <NumberField label="Conversion efficiency (0–1)" value={draft.efficiency} min={.000001} onChange={n => update({ ...draft, efficiency: n })} />}
          <NumberField label="Additional quiescent current (mA)" value={draft.quiescentMa ?? 0} onChange={n => update({ ...draft, quiescentMa: n })} />
          <NumberField label="Dropout voltage (V)" value={draft.dropoutV ?? 0} onChange={n => update({ ...draft, dropoutV: n })} />
          {draft.topology === "linear" && <label class="jb-field"><span class="jb-label">Below regulation</span><select class="jb-input" aria-label="Converter dropout behavior" value={draft.dropoutBehavior??"disable"} onChange={e=>update({...draft,dropoutBehavior:e.currentTarget.value as 'disable'|'track-input'})}><option value="disable">Outside model range</option><option value="track-input">Track input minus configured dropout</option></select></label>}
          <NumberField label="Output resistance (Ω)" value={draft.outputResistanceOhms ?? .05} min={.001} onChange={n => update({ ...draft, outputResistanceOhms: n })} /></div>
        <label class="jb-power-profile-check"><input type="checkbox" checked={draft.enabled ?? true} onChange={e => update({ ...draft, enabled: e.currentTarget.checked })} />Converter enabled</label>
        <p class="jb-field-hint">{draft.topology === "linear" ? "Linear regulation uses input current = output current + quiescent current. Voltage drop contributes heat. Choosing linear clears switching-only efficiency curves and ripple parameters; thermal data remains." : "Efficiency excludes the separate quiescent term. If measured overall efficiency already includes it, use zero additional quiescent current."}</p>
        <AdvancedJsonField label="Converter characteristics" value={draft.characteristics} hint="Optional efficiency curve, first-order thermal and buck-ripple parameters. Use characterized data and retain its operating conditions."
          draftId="converter" cache={advancedDrafts.current} onChange={characteristics => update({ ...draft, characteristics: characteristics as typeof draft.characteristics })} onValidity={message => setAdvancedErrors(errors => ({ ...errors, converter: message }))} />
      </>}

      {draft?.kind === "system" && <>
        <AdvancedJsonField label="Charger model" value={draft.charger} hint="Configure the exact charging controller, canonical supply/battery contacts, limits and charge thresholds." draftId="charger" cache={advancedDrafts.current} onChange={charger=>update({...draft,charger:charger as typeof draft.charger})} onValidity={message=>setAdvancedErrors(errors=>({...errors,'charger':message}))} />
        <AdvancedJsonField label="Battery protection model" value={draft.protection} hint="Configure voltage/current fault thresholds, delays and external gate contacts." draftId="protection" cache={advancedDrafts.current} onChange={protection=>update({...draft,protection:protection as typeof draft.protection})} onValidity={message=>setAdvancedErrors(errors=>({...errors,'protection':message}))} />
        <AdvancedJsonField label="Power management model" value={draft.management} hint="Configure USB-PD, PoE or ordered power rails. Negotiation commands run in timed scenarios." draftId="management" cache={advancedDrafts.current} onChange={management=>update({...draft,management:management as typeof draft.management})} onValidity={message=>setAdvancedErrors(errors=>({...errors,'management':message}))} />
        <AdvancedJsonField label="Supply-following signal domains" array value={draft.signalDomains} hint="Map signal contacts to their actual pullup or driver supply and return contacts." draftId="signalDomains" cache={advancedDrafts.current} onChange={signalDomains=>update({...draft,signalDomains:signalDomains as typeof draft.signalDomains})} onValidity={message=>setAdvancedErrors(errors=>({...errors,'signalDomains':message}))} />
        <AdvancedJsonField label="Directional input paths" array value={draft.inputPaths} hint="Optional one-way diode/mux paths: [{id,fromPinId,toPinId,forwardVoltageV,resistanceOhms,enableBelow?:{pinId,returnPinId,voltageV}}]. Use exact schematics; voltage drop and resistance are configured approximations."
          draftId="input-paths" cache={advancedDrafts.current} onChange={inputPaths=>update({...draft,inputPaths:inputPaths as typeof draft.inputPaths})} onValidity={message=>setAdvancedErrors(errors=>({...errors,'input-paths':message}))} />
        <AdvancedJsonField label="USB supply fixture" value={draft.usbSource} hint="Optional host USB fixture: {pinId,returnPinId,voltageV,resistanceOhms,maxCurrentMa?}. Existing USB controls select it. A wired USB cable replaces this fixture; it is not a physical board source."
          draftId="usb-source" cache={advancedDrafts.current} onChange={usbSource=>update({...draft,usbSource:usbSource as typeof draft.usbSource})} onValidity={message=>setAdvancedErrors(errors=>({...errors,'usb-source':message}))} />
        <AdvancedJsonField label="Exclusive input groups" array value={draft.exclusiveInputs} hint="Optional groups of equivalent power-input contacts, such as [[USB],[5V],[3V3]]. Declared mutually exclusive methods produce a diagnostic when multiple groups receive external feeds."
          draftId="exclusive-inputs" cache={advancedDrafts.current} onChange={exclusiveInputs=>update({...draft,exclusiveInputs:exclusiveInputs as typeof draft.exclusiveInputs})} onValidity={message=>setAdvancedErrors(errors=>({...errors,'exclusive-inputs':message}))} />
        <details class="jb-power-profile-evidence"><summary>Internal copper paths ({draft.connections?.length ?? 0})</summary><div class="jb-power-profile-content">
          <p class="jb-field-hint">Declare actual internal connections such as USB-to-5V or repeated ground headers. These paths carry current; they are not aliases.</p>
          {(draft.connections ?? []).map((connection, index) => <fieldset class="jb-power-profile-load" key={index}><legend>Internal path {index + 1}</legend>
            <div class="jb-power-profile-grid">{pinField(`Path ${index + 1} from pin`, connection.fromPinId, fromPinId => update({ ...draft, connections: draft.connections!.map((c, i) => i === index ? { ...c, fromPinId } : c) }))}
              {pinField(`Path ${index + 1} to pin`, connection.toPinId, toPinId => update({ ...draft, connections: draft.connections!.map((c, i) => i === index ? { ...c, toPinId } : c) }))}
              <NumberField label={`Path ${index + 1} resistance (Ω)`} value={connection.resistanceOhms ?? .1} min={.0001} onChange={resistanceOhms => update({ ...draft, connections: draft.connections!.map((c, i) => i === index ? { ...c, resistanceOhms } : c) })} /></div>
            <button type="button" class="jb-btn jb-btn-sm" onClick={() => update({ ...draft, connections: draft.connections!.filter((_, i) => i !== index) })}>Remove internal path {index + 1}</button>
          </fieldset>)}
          <button type="button" class="jb-btn jb-btn-sm" onClick={() => update({ ...draft, connections: [...(draft.connections ?? []), { fromPinId: supply, toPinId: "", resistanceOhms: .1 }] })}>Add internal copper path</button>
        </div></details>
        <details class="jb-power-profile-evidence"><summary>Regulated outputs ({draft.converters?.length ?? 0})</summary><div class="jb-power-profile-content">
          <p class="jb-field-hint">Each output draws its demand from the declared input. Output power is counted upstream once.</p>
          {(draft.converters ?? []).map((converter, index) => {
            const prefix = `Stage ${index + 1}`;
            const change = (next: typeof converter) => update({ ...draft, converters: (draft.converters ?? []).map(c => c.id === converter.id ? next : c) });
            return <fieldset key={converter.id} class="jb-power-profile-load"><legend>{prefix} · {converter.id}</legend>
              <label class="jb-field"><span class="jb-label">Conversion topology</span><select class="jb-input" aria-label={`${prefix} topology`} value={converter.topology ?? "switching"} onChange={e => change({ ...converter, topology: e.currentTarget.value as "switching" | "linear", dropoutBehavior:e.currentTarget.value === "linear" ? converter.dropoutBehavior : undefined, efficiency: e.currentTarget.value === "linear" ? 1 : Number.NaN, characteristics: e.currentTarget.value === "linear" ? linearCharacteristics(converter.characteristics) : converter.characteristics })}><option value="switching">Switching DC converter</option><option value="linear">Linear regulator</option></select></label>
              <div class="jb-power-profile-grid">{pinField(`${prefix} input pin`, converter.input.pinId, pinId => change({ ...converter, input: { ...converter.input, pinId } }))}{pinField(`${prefix} input return`, converter.input.returnPinId, returnPinId => change({ ...converter, input: { ...converter.input, returnPinId } }))}
                {pinField(`${prefix} output pin`, converter.output.pinId, pinId => change({ ...converter, output: { ...converter.output, pinId } }))}{pinField(`${prefix} output return`, converter.output.returnPinId, returnPinId => change({ ...converter, output: { ...converter.output, returnPinId } }))}
                <NumberField label={`${prefix} minimum input (V)`} value={converter.input.minVoltageV} onChange={minVoltageV => change({ ...converter, input: { ...converter.input, minVoltageV } })} />
                <NumberField label={`${prefix} maximum input (V)`} value={converter.input.maxVoltageV} onChange={maxVoltageV => change({ ...converter, input: { ...converter.input, maxVoltageV } })} />
                <NumberField label={`${prefix} output voltage (V)`} value={converter.output.voltageV} onChange={voltageV => change({ ...converter, output: { ...converter.output, voltageV } })} />
                <OptionalNumberField label={`${prefix} output limit (mA)`} value={converter.output.maxCurrentMa} onChange={maxCurrentMa => change({ ...converter, output: { ...converter.output, maxCurrentMa } })} />
                {converter.topology !== "linear" && <NumberField label={`${prefix} efficiency (0–1)`} value={converter.efficiency} onChange={efficiency => change({ ...converter, efficiency })} />}
                <NumberField label={`${prefix} quiescent current (mA)`} value={converter.quiescentMa ?? 0} onChange={quiescentMa => change({ ...converter, quiescentMa })} />
                <NumberField label={`${prefix} dropout (V)`} value={converter.dropoutV ?? 0} onChange={dropoutV => change({ ...converter, dropoutV })} />
                {converter.topology === "linear" && <label class="jb-field"><span class="jb-label">Below regulation</span><select class="jb-input" aria-label={`${prefix} dropout behavior`} value={converter.dropoutBehavior??"disable"} onChange={e=>change({...converter,dropoutBehavior:e.currentTarget.value as 'disable'|'track-input'})}><option value="disable">Outside model range</option><option value="track-input">Track input minus configured dropout</option></select></label>}
                <NumberField label={`${prefix} output resistance (Ω)`} value={converter.outputResistanceOhms ?? .05} min={.001} onChange={outputResistanceOhms => change({ ...converter, outputResistanceOhms })} /></div>
              <label class="jb-power-profile-check"><input type="checkbox" checked={converter.enabled ?? true} onChange={e => change({ ...converter, enabled: e.currentTarget.checked })} />{prefix} enabled</label>
              {converter.topology === "linear" && <p class="jb-field-hint">Linear input current equals output current plus quiescent current; the voltage drop contributes heat. Choosing linear clears switching-only curves and ripple parameters; thermal data remains.</p>}
              <AdvancedJsonField label={`${prefix} characteristics`} value={converter.characteristics} hint="Optional characterized efficiency, thermal and ripple parameters."
                draftId={`stage:${converter.id}`} cache={advancedDrafts.current} onChange={characteristics => change({ ...converter, characteristics: characteristics as typeof converter.characteristics })} onValidity={message => setAdvancedErrors(errors => ({ ...errors, [`stage:${converter.id}`]: message }))} />
              <button type="button" class="jb-btn jb-btn-sm" onClick={() => { discardAdvanced(key => key === `stage:${converter.id}`); update({ ...draft, converters: (draft.converters ?? []).filter(c => c.id !== converter.id) }); }}>Remove {prefix.toLowerCase()}</button>
            </fieldset>;
          })}
          <button type="button" class="jb-btn jb-btn-sm" onClick={() => update({ ...draft, converters: [...(draft.converters ?? []), { id: nextId("converter", (draft.converters ?? []).map(c => c.id)),
            input: { pinId: supply, returnPinId: ground, minVoltageV: Number.NaN, maxVoltageV: Number.NaN }, output: { pinId: "", returnPinId: ground, voltageV: Number.NaN },
            efficiency: Number.NaN, quiescentMa: 0, dropoutV: 0, outputResistanceOhms: .05, enabled: true }] })}>Add regulated output</button>
        </div></details>
        <details class="jb-power-profile-evidence"><summary>Manual GPIO supply</summary><div class="jb-power-profile-content">
          <label class="jb-power-profile-check"><input type="checkbox" aria-label="Enable supplied GPIO model" checked={Boolean(draft.logic)} onChange={e => update({ ...draft, logic: e.currentTarget.checked ? { supplyPinId: supply, returnPinId: ground, minVoltageV: Number.NaN, maxVoltageV: Number.NaN, outputResistanceOhms: 25 } : undefined })} />Enable supplied manual GPIO</label>
          {draft.logic && <div class="jb-power-profile-grid">{pinField("GPIO supply pin", draft.logic.supplyPinId, supplyPinId => update({ ...draft, logic: { ...draft.logic!, supplyPinId } }))}{pinField("GPIO return pin", draft.logic.returnPinId, returnPinId => update({ ...draft, logic: { ...draft.logic!, returnPinId } }))}
            <NumberField label="GPIO minimum supply (V)" value={draft.logic.minVoltageV} onChange={minVoltageV => update({ ...draft, logic: { ...draft.logic!, minVoltageV } })} />
            <NumberField label="GPIO maximum supply (V)" value={draft.logic.maxVoltageV} onChange={maxVoltageV => update({ ...draft, logic: { ...draft.logic!, maxVoltageV } })} />
            <NumberField label="GPIO output resistance (Ω)" value={draft.logic.outputResistanceOhms ?? 25} min={.001} onChange={outputResistanceOhms => update({ ...draft, logic: { ...draft.logic!, outputResistanceOhms } })} /></div>}
          <p class="jb-field-hint">GPIO draws energy from this supplied rail. Output resistance is a configured approximation, not an output-current rating.</p>
        </div></details>
      </>}

      {draft?.kind === "battery" && <>
        <div class="jb-power-profile-grid">{pinField("Battery positive pin", draft.positivePinId, positivePinId => update({ ...draft, positivePinId }))}{pinField("Battery negative pin", draft.negativePinId, negativePinId => update({ ...draft, negativePinId }))}
          <NumberField label="Battery capacity (mAh)" value={draft.model.capacityMah} onChange={capacityMah => update({ ...draft, model: { ...draft.model, capacityMah } })} />
          <NumberField label="Initial state of charge (0–1)" value={draft.model.initialSoc ?? 1} onChange={initialSoc => update({ ...draft, model: { ...draft.model, initialSoc } })} />
          <NumberField label="Battery internal resistance (Ω)" value={draft.model.internalResistanceOhms} min={.001} onChange={internalResistanceOhms => update({ ...draft, model: { ...draft.model, internalResistanceOhms } })} /></div>
        <p class="jb-field-hint">The open-circuit curve and resistance describe a configured state-of-charge scenario. They do not establish chemistry, protection or cell safety.</p>
        <AdvancedJsonField label="Battery model and open-circuit curve" value={draft.model} required hint="Required: capacityMah, initialSoc, internalResistanceOhms and ocvCurve [{soc,voltageV}]. Optional discharge/charge limits and efficiencies must come from the selected pack data."
          draftId="battery" cache={advancedDrafts.current} onChange={model => update({ ...draft, model: model as typeof draft.model })} onValidity={message => setAdvancedErrors(errors => ({ ...errors, battery: message }))} />
      </>}

      {draft && <details class="jb-power-profile-evidence"><summary>Evidence and conditions</summary><div class="jb-power-profile-content">
        <label class="jb-field"><span class="jb-label">Evidence basis</span><select class="jb-input" aria-label="Power profile evidence basis" value={draft.evidence?.basis ?? "configured"} onChange={e => update({ ...draft, evidence: { ...draft.evidence, basis: e.currentTarget.value as NonNullable<PowerProfileInput["evidence"]>["basis"] } })}>
          <option value="configured">User configured</option><option value="estimate">Estimate</option><option value="documented">Documented source</option><option value="measured">Measured data</option>
        </select></label>
        <label class="jb-field"><span class="jb-label">Source / measurement record</span><input class="jb-input" aria-label="Power profile source" value={draft.evidence?.source ?? ""} onInput={e => update({ ...draft, evidence: { basis: draft.evidence?.basis ?? "configured", ...draft.evidence, source: e.currentTarget.value.trim() ? e.currentTarget.value : undefined } })} /></label>
        <label class="jb-field"><span class="jb-label">Operating conditions</span><textarea class="jb-input" aria-label="Power profile conditions" rows={2} value={draft.evidence?.conditions ?? ""} onInput={e => update({ ...draft, evidence: { basis: draft.evidence?.basis ?? "configured", ...draft.evidence, conditions: e.currentTarget.value.trim() ? e.currentTarget.value : undefined } })} /></label>
        <p class="jb-field-hint">A source label records provenance; it does not certify physical accuracy or transient behavior.</p>
      </div></details>}

      {error && <p class="jb-power-profile-error" role="alert">{error}</p>}
      {onApply && <div class="jb-power-profile-actions"><button type="button" class="jb-btn jb-btn-sm jb-btn-primary" disabled={Boolean(error)} onClick={() => { onApply(validProfile); setSaved(true); }}>Apply power profile</button>
        {saved && <span role="status" class="jb-field-hint">Power profile applied</span>}</div>}
    </div>
  </details>;
}
