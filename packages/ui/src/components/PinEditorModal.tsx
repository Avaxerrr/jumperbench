import { useDialogKeyboard } from "./useDialogKeyboard.js";
import { useState } from "preact/hooks";
import { handleLocalFormKeyDown, submitLocalForm } from "./localForm.js";
import type { NormalizedBoard, NormalizedPin, PinRole, PinSide } from "@jumperbench/core";
import { PIN_ROLE_OPTIONS, inferPinRole, isUartRole } from "@jumperbench/core";
import { IconChevronLeft, IconTrash, IconX } from "./Icons.js";
import { ThemedSelect } from "./FormControls.js";

interface PinEditorModalProps {
  board: NormalizedBoard;
  pin: NormalizedPin;
  /** True when opened from inside BoardEditorModal so closing returns straight to Pinout tab */
  nestedInBoardEditor?: boolean;
  onSave: (patch: {
    label: string;
    role: PinRole;
    voltage: string;
    row: string;
    unused: boolean;
    note: string;
    side: PinSide;
  }) => void;
  onDelete: () => void;
  onClose: () => void;
}

export function PinEditorModal({
  board,
  pin,
  nestedInBoardEditor = false,
  onSave,
  onDelete,
  onClose,
}: PinEditorModalProps) {
  const dialog = useDialogKeyboard(onClose, 'input[type="text"]');
  const [label, setLabel] = useState(pin.label);
  const [role, setRole] = useState<PinRole>(pin.role);
  const [autoRole, setAutoRole] = useState(!isUartRole(pin.role));
  const [voltage, setVoltage] = useState(pin.voltage?.raw ?? "");
  const [row, setRow] = useState(pin.row ?? "");
  const [side, setSide] = useState<PinSide>(pin.side);
  const [unused, setUnused] = useState(pin.unused);
  const [note, setNote] = useState(pin.note ?? "");

  const handleLabelInput = (nextLabel: string) => {
    setLabel(nextLabel);
    if (autoRole) {
      const inferred = inferPinRole(nextLabel);
      setRole(inferred);
      if (inferred === "power_5v") setVoltage("5V");
      else if (inferred === "power_3v3") setVoltage("3.3V");
      else if (inferred === "gnd") setVoltage("");
    }
  };

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    if (!label.trim()) return;
    onSave({
      label: label.trim(),
      role,
      voltage: voltage.trim(),
      row: row.trim(),
      unused,
      note: note.trim(),
      side,
    });
    onClose();
  };

  return (
    <div
      class={`jb-popover-backdrop ${nestedInBoardEditor ? "jb-popover-backdrop-nested" : ""}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="jb-modal" role="dialog" ref={dialog} tabIndex={-1} aria-modal="true" aria-label="Edit pin">
        <div class="jb-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
            {nestedInBoardEditor && (
              <button
                type="button"
                class="jb-btn jb-btn-ghost jb-btn-icon-sm"
                onClick={onClose}
                title={`Back to ${board.name} pinout`}
                aria-label="Back to board pinout"
              >
                <IconChevronLeft size={15} />
              </button>
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: "13.5px" }}>
                Edit Pin — {board.name}
              </div>
              <div
                style={{
                  fontSize: "11px",
                  color: "var(--jb-text-subtle)",
                  fontFamily: "var(--jb-mono)",
                }}
              >
                {pin.ref} (connected wires stay intact)
              </div>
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

        <form id="jb-pin-edit-form" onSubmit={handleSubmit} onKeyDown={handleLocalFormKeyDown} class="jb-modal-body">
          <div class="jb-field-row">
            <div class="jb-field">
              <label class="jb-label">Pin Label</label>
              <input
                type="text"
                class="jb-input"
                value={label}
                onInput={(e) => handleLabelInput((e.target as HTMLInputElement).value)}
                placeholder="e.g. 5V, 3V3, GND, GPIO12"
                required
              />
            </div>

            <div class="jb-field">
              <label class="jb-label">Category / Role</label>
              <ThemedSelect
                value={role}
                options={PIN_ROLE_OPTIONS.map((o) => ({
                  value: o.value,
                  label: o.label,
                  group: o.group,
                }))}
                onChange={(v) => {
                  setAutoRole(false);
                  setRole(v as PinRole);
                }}
                ariaLabel="Category or Role"
              />
            </div>
          </div>

          <div class="jb-field-row">
            <div class="jb-field">
              <label class="jb-label">Voltage Override (Optional)</label>
              <input
                type="text"
                class="jb-input"
                value={voltage}
                onInput={(e) => setVoltage((e.target as HTMLInputElement).value)}
                placeholder="e.g. 5V, 3.3V, 3.3V-5V"
              />
            </div>

            <div class="jb-field">
              <label class="jb-label">Breadboard Row Tag</label>
              <input
                type="text"
                class="jb-input"
                value={row}
                onInput={(e) => setRow((e.target as HTMLInputElement).value)}
                placeholder="e.g. J1, E4"
              />
            </div>
          </div>

          <div class="jb-field-row">
            <div class="jb-field">
              <label class="jb-label">Board Edge Side</label>
              <ThemedSelect
                value={side}
                options={[
                  { value: "left", label: "Left Edge" },
                  { value: "right", label: "Right Edge" },
                  { value: "top", label: "Top Edge" },
                  { value: "bottom", label: "Bottom Edge" },
                ]}
                onChange={(v) => setSide(v as PinSide)}
                ariaLabel="Board Edge Side"
              />
            </div>

            <div class="jb-field" style={{ justifyContent: "flex-end" }}>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "7px",
                  cursor: "pointer",
                  paddingBottom: "6px",
                }}
              >
                <input
                  type="checkbox"
                  class="jb-checkbox"
                  checked={unused}
                  onChange={(e) => setUnused((e.target as HTMLInputElement).checked)}
                />
                <span style={{ fontSize: "12px", fontWeight: 550 }}>Mark pin as Unused / NC</span>
              </label>
            </div>
          </div>

          <div class="jb-field">
            <label class="jb-label">Pin Note</label>
            <input
              type="text"
              class="jb-input"
              value={note}
              onInput={(e) => setNote((e.target as HTMLInputElement).value)}
              placeholder="e.g. Input-only pin, or leave floating"
            />
          </div>
        </form>

        <div class="jb-modal-footer">
          <button
            type="button"
            class="jb-btn jb-btn-danger jb-btn-sm"
            onClick={onDelete}
            disabled={board.pins.length <= 1}
            title={
              board.pins.length <= 1
                ? "Board must keep at least 1 pin"
                : "Remove pin and any attached wires"
            }
          >
            <IconTrash size={13} />
            <span>Delete Pin</span>
          </button>

          <div style={{ display: "flex", gap: "6px" }}>
            {nestedInBoardEditor && (
              <button type="button" class="jb-btn jb-btn-sm" onClick={onClose}>
                Back
              </button>
            )}
            <button type="button" form="jb-pin-edit-form" data-local-submit class="jb-btn jb-btn-primary"
              onClick={event => submitLocalForm(event.currentTarget.form)}>
              Save Pin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
