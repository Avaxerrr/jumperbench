import type { ComponentPropertyDef, ComponentPropsMap, ComponentPropValue } from "@jumperbench/core";
import { ThemedNumberInput, ThemedSelect } from "./FormControls.js";

interface Props {
  properties: readonly ComponentPropertyDef[];
  values: ComponentPropsMap;
  onChange: (key: string, value: ComponentPropValue) => void;
}

/** Controlled fields shared by all registered part families. */
export function ComponentPropertyFields({ properties, values, onChange }: Props) {
  return <div style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
    {properties.map(property => {
      const value = values[property.key] ?? property.defaultValue;
      const label = property.label + (property.unit ? ` (${property.unit})` : "");
      return <div key={property.key} class="jb-field">
        <span class="jb-label">{label}</span>
        {property.presets && <div class="jb-insp-preset-row">
          {property.presets.map(preset => <button key={String(preset.value)} type="button"
            class={`jb-insp-preset-btn ${value === preset.value ? "jb-insp-preset-active" : ""}`}
            aria-label={`${property.label}: ${preset.label}`}
            onClick={() => onChange(property.key, preset.value)}>{preset.label}</button>)}
        </div>}
        {property.type === "number" ? <ThemedNumberInput value={String(value)}
          min={property.min ?? 0} max={property.max ?? 10_000_000} step={property.step ?? 1}
          unit={property.unit ?? ""} ariaLabel={label} onChange={raw => {
            if (!raw.trim()) return;
            const number = Number(raw);
            if (Number.isFinite(number)) onChange(property.key, number);
          }} /> : property.type === "select" && property.options ?
          <ThemedSelect value={String(value)} options={[...property.options]} ariaLabel={label}
            onChange={next => onChange(property.key, next)} /> :
          <input type="text" class="jb-input" aria-label={label} value={String(value)} placeholder={property.placeholder}
            onInput={event => onChange(property.key, event.currentTarget.value)} />}
        {property.hint && <span class="jb-field-hint">{property.hint}</span>}
      </div>;
    })}
  </div>;
}
