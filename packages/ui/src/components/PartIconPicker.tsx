import { PART_ICON_OPTIONS, type PartIconSource } from "@jumperbench/core";
import { PartKindIcon } from "./Icons.js";
import { ThemedSelect } from "./FormControls.js";

export function PartIconPicker({ part, onChange }: { part: PartIconSource; onChange: (iconId: string | undefined) => void }) {
  const known = PART_ICON_OPTIONS.some(option => option.value === part.iconId);
  const options = [{ value: "", label: "Automatic (component type)" }, ...PART_ICON_OPTIONS];
  if (part.iconId && !known) options.push({ value: part.iconId, label: `Saved icon: ${part.iconId} (type fallback)` });
  return <div class="jb-field">
    <label class="jb-label">Component icon</label>
    <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
      <PartKindIcon part={part} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <ThemedSelect value={part.iconId ?? ""} options={options} ariaLabel="Component icon"
          onChange={value => onChange(value || undefined)} />
      </div>
    </div>
  </div>;
}
