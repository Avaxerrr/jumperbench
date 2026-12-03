import { useEffect } from "preact/hooks";
import type { BoardProfile, NormalizedBoard, PinCapabilityCategory } from "@jumperbench/core";
import { lookupPinProfile, PIN_CAPABILITY_META } from "@jumperbench/core";
import { IconAlertTriangle, IconCpu, IconInfo, IconX } from "./Icons.js";

interface BoardInfoModalProps {
  board: NormalizedBoard;
  profile: BoardProfile;
  onEditBoard: (boardId: string) => void;
  onClose: () => void;
}

const LEGEND_ORDER: PinCapabilityCategory[] = [
  "io",
  "touch",
  "adc",
  "i2c",
  "spi",
  "uart",
  "pwm",
  "rtc",
  "power",
  "gnd",
  "system",
];

export function BoardInfoModal({
  board,
  profile,
  onEditBoard,
  onClose,
}: BoardInfoModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Show only legend categories actually used by this board's profile
  const usedCats = new Set<PinCapabilityCategory>();
  for (const p of profile.pins) {
    for (const t of p.tags) usedCats.add(t.category);
  }
  const legendItems = LEGEND_ORDER.filter((c) => usedCats.has(c));

  return (
    <div
      class="jb-popover-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        class="jb-modal jb-modal-lg"
        role="dialog"
        aria-label={`${board.name} Pinout and Datasheet`}
        style={{ maxWidth: "660px" }}
      >
        <div class="jb-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "9px", minWidth: 0 }}>
            <div class="jb-part-icon-box" style={{ width: "30px", height: "30px" }}>
              <IconCpu size={15} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: "13.5px" }}>
                {board.name} — Pinout &amp; Datasheet
              </div>
              <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                {profile.name}
              </div>
            </div>
          </div>
          <button type="button" class="jb-btn jb-btn-ghost jb-btn-icon-sm" onClick={onClose} aria-label="Close">
            <IconX size={15} />
          </button>
        </div>

        <div class="jb-modal-body" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {/* Quick Specs Grid */}
          <div class="jb-datasheet-grid">
            <div class="jb-datasheet-spec">
              <span class="jb-datasheet-label">MCU / Core</span>
              <span class="jb-datasheet-val">{profile.mcu}</span>
            </div>
            <div class="jb-datasheet-spec">
              <span class="jb-datasheet-label">Logic Voltage</span>
              <span class="jb-datasheet-val">{profile.logicVoltage}</span>
            </div>
            <div class="jb-datasheet-spec">
              <span class="jb-datasheet-label">Power Input</span>
              <span class="jb-datasheet-val">{profile.inputVoltage}</span>
            </div>
            <div class="jb-datasheet-spec">
              <span class="jb-datasheet-label">Memory &amp; USB</span>
              <span class="jb-datasheet-val">
                {profile.memory} · {profile.usb}
              </span>
            </div>
          </div>

          {/* NanoS3-style Color-Coded Pin Types Legend */}
          <div>
            <div class="jb-section-kicker">Pin Types Legend</div>
            <div class="jb-pin-legend">
              {legendItems.map((cat) => {
                const meta = PIN_CAPABILITY_META[cat];
                return (
                  <span key={cat} class="jb-pin-legend-item">
                    <span
                      class="jb-pin-legend-swatch"
                      style={{ backgroundColor: meta.bg }}
                    />
                    <span>{meta.label}</span>
                  </span>
                );
              })}
            </div>
          </div>

          {/* Strapping Pins Warning Box */}
          {profile.strappingPins.length > 0 && (
            <div class="jb-strapping-box">
              <div class="jb-strapping-head">
                <IconAlertTriangle size={14} />
                <span>Strapping / Boot-Sensitive Pins</span>
              </div>
              <div class="jb-strapping-list">
                {profile.strappingPins.map((sp) => (
                  <div key={sp.pin} class="jb-strapping-row">
                    <span class="jb-cap-pill" style={{ backgroundColor: "#1D4ED8", color: "#FFFFFF" }}>
                      {sp.pin}
                    </span>
                    <span>{sp.note}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active Board Pins with Capability Pills */}
          <div>
            <div class="jb-section-kicker">
              Board Pins on Diagram ({board.pins.length})
            </div>
            <div class="jb-pinout-table">
              {board.pins.map((pin) => {
                const entry = lookupPinProfile(board, pin);
                return (
                  <div key={pin.id} class="jb-pinout-row">
                    <div class="jb-pinout-pinname">
                      <span>{pin.label}</span>
                      {entry?.strapping && (
                        <span class="jb-pinout-flag" title="Boot strapping pin">
                          STRAPPING
                        </span>
                      )}
                      {entry?.inputOnly && (
                        <span class="jb-pinout-flag" title="Input-only GPIO">
                          IN ONLY
                        </span>
                      )}
                    </div>
                    <div class="jb-pinout-tags">
                      {entry ? (
                        entry.tags.map((t, idx) => {
                          const meta = PIN_CAPABILITY_META[t.category];
                          return (
                            <span
                              key={`${t.label}-${idx}`}
                              class="jb-cap-pill"
                              style={{ backgroundColor: meta.bg, color: meta.text }}
                            >
                              {t.label}
                            </span>
                          );
                        })
                      ) : (
                        <span class="jb-cap-pill jb-cap-pill-muted">{pin.role}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Key Hardware Notes */}
          {profile.notes.length > 0 && (
            <div class="jb-datasheet-notes">
              <div class="jb-section-kicker" style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                <IconInfo size={12} />
                <span>Hardware Notes</span>
              </div>
              <ul>
                {profile.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div class="jb-modal-footer">
          <button
            type="button"
            class="jb-btn"
            onClick={() => {
              onClose();
              onEditBoard(board.id);
            }}
          >
            Edit Board / Pins
          </button>
          <button type="button" class="jb-btn jb-btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
