import { useState } from "preact/hooks";
import { useDialogKeyboard } from "./useDialogKeyboard.js";
import type { NormalizedWire, ThemeMode, WireElectricalInput } from "@jumperbench/core";
import { WireElectricalEditor } from "./WireElectricalEditor.js";
import {
  DUPONT_PRESETS,
  SEMANTIC_PRESETS,
  resolveWireColor,
} from "@jumperbench/core";
import { IconCheck, IconScissors, IconX } from "./Icons.js";

interface ColorPopoverProps {
  wire: NormalizedWire;
  wireTitle?: string;
  wireIndex: number;
  isWired: boolean;
  currentOverride: string | undefined;
  theme: ThemeMode;
  onToggleWired: () => void;
  onSelectColor: (colorKey: string | null) => void;
  onUpdateNote: (note: string) => void;
  onUpdateElectrical?: (electrical: WireElectricalInput | null) => void;
  onBreakWire: () => void;
  onClose: () => void;
  allowDisconnect?: boolean;
}

export function ColorPopover({
  wire,
  wireTitle,
  wireIndex,
  isWired,
  currentOverride,
  theme,
  onToggleWired,
  onSelectColor,
  onUpdateNote,
  onUpdateElectrical,
  onBreakWire,
  onClose,
  allowDisconnect = true,
}: ColorPopoverProps) {
  const resolved = resolveWireColor(
    currentOverride ?? wire.color,
    [wire.inferredPresetId ?? "", wire.fromPinId, wire.toPinId],
    theme,
    wireIndex,
  );
  const [hexValue, setHexValue] = useState(resolved.stroke);
  const [noteText, setNoteText] = useState(wire.note ?? "");
  const dialog = useDialogKeyboard(onClose, '[aria-label="Close"]');

  const applyHex = (val: string) => {
    setHexValue(val);
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val.trim())) {
      onSelectColor(val.trim());
    }
  };

  return (
    <div
      class="jb-popover-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialog} class="jb-popover jb-wire-actions" role="dialog" tabIndex={-1} aria-label="Wire actions and jumper color">
        <div class="jb-modal-header">
          <div>
            <div style={{ fontWeight: 700, fontSize: "13.5px" }}>
              Wire Actions &amp; Color
            </div>
            <div
              style={{
                fontFamily: "var(--jb-mono)",
                fontSize: "11px",
                color: "var(--jb-text-subtle)",
              }}
            >
              {wireTitle ?? `${wire.fromRef} → ${wire.toRef}`}
            </div>
          </div>
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-icon-sm"
            onClick={onClose}
            aria-label="Close"
          >
            <IconX size={15} />
          </button>
        </div>

        <div style={{ display: "flex", gap: "8px" }}>
          <button
            type="button"
            class={`jb-btn ${isWired ? "jb-btn-success" : "jb-btn-primary"}`}
            style={{ flex: 1 }}
            onClick={onToggleWired}
          >
            <IconCheck size={14} />
            <span>{isWired ? "Wired (Undo)" : "Mark as Wired"}</span>
          </button>
          {allowDisconnect && <button
            type="button"
            class="jb-btn jb-btn-danger"
            onClick={onBreakWire}
            title="Disconnect and remove this wire"
          >
            <IconScissors size={14} />
            <span>Disconnect</span>
          </button>}
        </div>

        <div>
          <h4 class="jb-popover-section-title">Standard Signal Presets</h4>
          <div class="jb-preset-grid">
            {SEMANTIC_PRESETS.map((preset) => {
              const sw = preset[theme];
              const active = resolved.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  class={`jb-preset-chip ${active ? "jb-preset-chip-active" : ""}`}
                  title={preset.description}
                  onClick={() => onSelectColor(preset.id)}
                >
                  <span
                    class="jb-dot"
                    style={{ backgroundColor: sw.stroke, borderColor: sw.casing }}
                  />
                  <span>{preset.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <h4 class="jb-popover-section-title">10-Color Dupont Ribbon</h4>
          <div class="jb-dupont-row">
            {DUPONT_PRESETS.map((preset) => {
              const sw = preset[theme];
              const active = resolved.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  class={`jb-dupont-btn ${active ? "jb-dupont-btn-active" : ""}`}
                  title={preset.label}
                  onClick={() => onSelectColor(preset.id)}
                >
                  <span
                    class="jb-dupont-swatch"
                    style={{ backgroundColor: sw.stroke, borderColor: sw.casing }}
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <h4 class="jb-popover-section-title">Custom Color</h4>
          <div class="jb-custom-color-row">
            <input
              type="color"
              class="jb-color-input"
              value={/^#[0-9a-fA-F]{6}$/.test(hexValue) ? hexValue : "#2563eb"}
              onInput={(e) => applyHex((e.target as HTMLInputElement).value)}
              aria-label="Custom color picker"
            />
            <input
              type="text"
              class="jb-hex-input"
              value={hexValue}
              placeholder="#2563EB"
              onInput={(e) => applyHex((e.target as HTMLInputElement).value)}
              aria-label="Custom hex color"
            />
            {currentOverride && (
              <button
                type="button"
                class="jb-btn jb-btn-sm"
                onClick={() => onSelectColor(null)}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div>
          <h4 class="jb-popover-section-title">Wire Note</h4>
          <input
            type="text"
            class="jb-input"
            value={noteText}
            placeholder="e.g. I2C Data, use 10cm jumper..."
            onInput={(e) => setNoteText((e.target as HTMLInputElement).value)}
            onBlur={() => {
              if (noteText !== (wire.note ?? "")) onUpdateNote(noteText);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.repeat && !e.isComposing) {
                onUpdateNote(noteText);
                onClose();
              }
            }}
          />
        </div>
        {onUpdateElectrical && <WireElectricalEditor key={wire.id} value={wire.electrical} onApply={onUpdateElectrical} />}
      </div>
    </div>
  );
}
