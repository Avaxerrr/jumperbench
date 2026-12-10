import { useLayoutEffect, useState } from "preact/hooks";
import { WireElectricalSchema, wireResistanceOhms, type WireElectricalInput } from "@jumperbench/core";

export function WireElectricalEditor({ value, onApply }: { value?: WireElectricalInput; onApply: (value: WireElectricalInput | null) => void }) {
  const [mode, setMode] = useState(value?.resistanceOhms !== undefined ? "resistance" : value?.awg !== undefined ? "awg" : value?.lengthM !== undefined ? "area" : "default");
  const [resistance, setResistance] = useState(value?.resistanceOhms ?? Number.NaN);
  const [length, setLength] = useState(value?.lengthM ?? Number.NaN), [area, setArea] = useState(value?.crossSectionMm2 ?? Number.NaN);
  const [awg, setAwg] = useState(value?.awg ?? Number.NaN), [temperature, setTemperature] = useState(value?.temperatureC ?? 20);
  const [contact, setContact] = useState(value?.contactResistanceOhms ?? 0), [saved, setSaved] = useState(false);
  const valueKey = JSON.stringify(value);
  useLayoutEffect(() => {
    setMode(value?.resistanceOhms !== undefined ? "resistance" : value?.awg !== undefined ? "awg" : value?.lengthM !== undefined ? "area" : "default");
    setResistance(value?.resistanceOhms ?? Number.NaN); setLength(value?.lengthM ?? Number.NaN); setArea(value?.crossSectionMm2 ?? Number.NaN);
    setAwg(value?.awg ?? Number.NaN); setTemperature(value?.temperatureC ?? 20); setContact(value?.contactResistanceOhms ?? 0); setSaved(false);
  }, [valueKey]);
  const draft = mode === "default" ? undefined : { ...(mode === "resistance" ? { resistanceOhms: resistance } : { lengthM: length, ...(mode === "awg" ? { awg } : { crossSectionMm2: area }) }), temperatureC: temperature, contactResistanceOhms: contact };
  const parsed = draft ? WireElectricalSchema.safeParse(draft) : undefined;
  const error = parsed && !parsed.success ? parsed.error.issues.map(issue => issue.message).join("; ") : "";
  const field = (label: string, value: number, change: (n: number) => void, min?: number) => <label class="jb-field"><span class="jb-label">{label}</span><input class="jb-input" type="number" aria-label={label} min={min} step="any" value={Number.isFinite(value) ? value : ""} onInput={event => { setSaved(false); change(event.currentTarget.value.trim() ? Number(event.currentTarget.value) : Number.NaN); }} /></label>;
  return <details class="jb-power-profile-editor"><summary>Wire electrical model</summary><div class="jb-power-profile-content">
    <p class="jb-field-hint">Set resistance per conductor. Copper geometry predicts DC resistance, not current capacity or cable temperature rise.</p>
    <label class="jb-field"><span class="jb-label">Resistance model</span><select class="jb-input" aria-label="Wire resistance model" value={mode} onChange={event => { setMode(event.currentTarget.value); setSaved(false); }}>
      <option value="default">Historical approximation (0.1 Ω)</option><option value="resistance">Specified resistance</option><option value="area">Copper length and cross-section</option><option value="awg">Copper length and AWG</option>
    </select></label>
    <div class="jb-power-profile-grid">
      {mode === "resistance" && field("Conductor resistance (Ω)", resistance, setResistance, .0001)}
      {(mode === "area" || mode === "awg") && <>{field("Conductor length (m)", length, setLength, .000001)}{mode === "area" ? field("Copper cross-section (mm²)", area, setArea, .000001) : field("Copper AWG", awg, setAwg, 0)}{field("Copper temperature (°C)", temperature, setTemperature, -50)}</>}
      {mode !== "default" && field("Contact resistance (Ω)", contact, setContact, 0)}
    </div>
    {!error && <p class="jb-field-hint">Modeled resistance: {wireResistanceOhms({ electrical: parsed?.success ? parsed.data : undefined }).toPrecision(4)} Ω per conductor.</p>}
    {error && <p class="jb-power-profile-error" role="alert">{error}</p>}
    <button type="button" class="jb-btn jb-btn-sm" disabled={Boolean(error)} onClick={() => { onApply(parsed?.success ? parsed.data : null); setSaved(true); }}>Apply wire model</button>
    {saved && <span class="jb-field-hint" role="status">Wire model applied</span>}
  </div></details>;
}
