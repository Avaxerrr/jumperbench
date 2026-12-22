import { useMemo, useState } from "preact/hooks";
import {
  getAllComponentTemplates, groupCatalogTemplates, getCatalogOptions, getCatalogVariantDetails,
  getCatalogVariantLabel, inferLedForwardVoltage, resolveLedColorPalette,
  type ComponentTemplate,
} from "@jumperbench/core";
import { ThemedSelect } from "./FormControls.js";

export type CatalogValues = Record<string, string | number>;
type Option = ReturnType<typeof getCatalogOptions>[number];

interface ChoicesProps {
  variants: ComponentTemplate[];
  selected: ComponentTemplate;
  values: CatalogValues;
  onSelect: (tpl: ComponentTemplate) => void;
  onChange: (values: CatalogValues) => void;
}

/** Lock variant-specific pins, model numbers and package dimensions to the selected template. */
export function CatalogChoices({ variants, selected, values, onSelect, onChange }: ChoicesProps) {
  const options = getCatalogOptions(selected);
  const color = options.find(option => option.type === "color");
  const custom = variants.some(t => getCatalogOptions(t).some((option, i) =>
    option.value !== options[i]?.value && values[option.key] !== undefined && values[option.key] !== options[i]?.value));
  const selectedColor = color && String(values[color.key] ?? color.value);
  const pickColor = (value: string) => {
    if (!color) return;
    const preset = variants.find(t => getCatalogVariantLabel(t) === value);
    if (preset) return onSelect(preset);
    onChange({ ...values, [color.key]: value, forwardVoltageV: inferLedForwardVoltage(value) });
  };
  return <div class="jb-catalog-choices">
    {color && selectedColor ?
      <div class="jb-preset-grid" role="group" aria-label="LED Color">
        {color.options?.map(name => <button type="button" key={name} class="jb-catalog-swatch"
          aria-label={name} title={name} aria-pressed={selectedColor === name}
          onClick={() => pickColor(name)}>
          <span style={{ backgroundColor: resolveLedColorPalette(name).main }} />
        </button>)}
        <label class="jb-preset-chip">
          <input type="color" aria-label="Custom LED color"
            value={resolveLedColorPalette(selectedColor).main}
            onInput={e => pickColor(e.currentTarget.value.toUpperCase())} />
          {selectedColor}
        </label>
      </div> :
      <div class="jb-preset-grid" role="group" aria-label="Presets">
        {variants.map(t => {
          const active = !custom && t.templateId === selected.templateId;
          return <button type="button" key={t.templateId} data-template={t.templateId}
            class={`jb-preset-chip ${active ? "jb-preset-chip-active" : ""}`}
            aria-pressed={active} title={getCatalogVariantDetails(t)} onClick={() => onSelect(t)}>
            {getCatalogVariantLabel(t)}
          </button>;
        })}
      </div>}
    {!options.length && <span class="jb-field-hint">{getCatalogVariantDetails(selected)}</span>}
  </div>;
}

export function CatalogOptionField({ option, value, onChange }: {
  option: Option;
  value: string | number;
  onChange: (value: string | number) => void;
}) {
  const label = option.label + (option.unit ? ` (${option.unit})` : "");
  return <div class="jb-field">
    <span class="jb-label">{label}</span>
    {option.type === "select" && option.options ?
      <ThemedSelect ariaLabel={label} value={String(value)}
        options={option.options.map(item => ({ value: String(item), label: String(item) }))}
        onChange={onChange} /> :
      option.type === "number" ?
        <input aria-label={label} class="jb-input" type="number" value={value}
          min={option.min} max={option.max} step="any"
          onInput={event => {
            const raw = event.currentTarget.value;
            onChange(raw ? Number(raw) : "");
          }} /> :
        <input aria-label={label} class="jb-input" type="text" value={String(value)}
          onInput={event => onChange(event.currentTarget.value)} />}
  </div>;
}

/** Preview the replacement first. The shared edit checks actual wire endpoints before committing. */
export function InspectorPreset({ catalogId, onApply }: { catalogId: string; onApply: (id: string) => void }) {
  const card = useMemo(() => {
    const template = getAllComponentTemplates().find(t => t.templateId === catalogId);
    return template ? groupCatalogTemplates([template])[0] : undefined;
  }, [catalogId]);
  const [target, setTarget] = useState(catalogId);
  if (!card?.family) return null;
  const replacement = card.variants.find(t => t.templateId === target && target !== catalogId);
  return <div class="jb-insp-section">
    <span class="jb-label">Catalog preset</span>
    <ThemedSelect ariaLabel="Catalog preset" value={target} onChange={setTarget}
      options={card.variants.map(t => ({ value: t.templateId, label: getCatalogVariantLabel(t) }))} />
    {replacement && <>
      <div class="jb-field-hint">{getCatalogVariantDetails(replacement)}</div>
      <div class="jb-field-hint">Applies stock settings and pin layout. Changes that disconnect wires are blocked.</div>
      <div class="jb-preset-grid">
        <button type="button" class="jb-btn jb-btn-primary jb-btn-sm" onClick={() => {
          // If the edit is rejected, keep showing the original preset.
          setTarget(catalogId);
          onApply(target);
        }}>Apply preset</button>
        <button type="button" class="jb-btn jb-btn-ghost jb-btn-sm" onClick={() => setTarget(catalogId)}>Cancel</button>
      </div>
    </>}
  </div>;
}
