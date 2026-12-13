import { useDialogKeyboard } from "./useDialogKeyboard.js";
import { useState } from "preact/hooks";
import type {
  BoardProfile,
  NormalizedBoard,
  NormalizedPin,
  PinCapabilityCategory,
  PinSide,
} from "@jumperbench/core";
import { lookupPinProfile, PIN_CAPABILITY_META, uartRoleLabel } from "@jumperbench/core";
import { IconAlertTriangle, PartKindIcon, COMPONENT_DETAIL_ICON_SIZE, IconInfo, IconSearch, IconX } from "./Icons.js";

interface BoardInfoModalProps {
  board: NormalizedBoard;
  profile: BoardProfile;
  onEditBoard: (boardId: string) => void;
  onClose: () => void;
}

const LEGEND_ORDER: PinCapabilityCategory[] = [
  "io",
  "adc",
  "i2c",
  "spi",
  "uart",
  "pwm",
  "touch",
  "rtc",
  "power",
  "gnd",
  "system",
];

const SIDE_LABELS: Record<PinSide, string> = {
  left: "Left Header (Top → Bottom)",
  right: "Right Header (Top → Bottom)",
  top: "Top Edge",
  bottom: "Bottom / Debug Header",
};

export function BoardInfoModal({
  board,
  profile,
  onEditBoard,
  onClose,
}: BoardInfoModalProps) {
  const [selectedCat, setSelectedCat] = useState<PinCapabilityCategory | null>(null);
  const [pinQuery, setPinQuery] = useState("");

  const dialog = useDialogKeyboard(onClose, '.jb-search-input');

  // Show only legend categories actually used by this board's profile
  const usedCats = new Set<PinCapabilityCategory>();
  for (const p of profile.pins) {
    for (const t of p.tags) usedCats.add(t.category);
  }
  if (board.pins.some(pin => uartRoleLabel(pin.role))) usedCats.add("uart");
  const legendItems = LEGEND_ORDER.filter((c) => usedCats.has(c));

  const queryLower = pinQuery.trim().toLowerCase();

  const matchesPin = (pin: NormalizedPin) => {
    const entry = lookupPinProfile(board, pin);
    if (selectedCat) {
      const hasCat = entry?.tags.some((t) => t.category === selectedCat) ?? false;
      if (!hasCat && !(selectedCat === "uart" && uartRoleLabel(pin.role))) return false;
    }
    if (queryLower) {
      const haystack = [
        pin.id,
        pin.label,
        uartRoleLabel(pin.role),
        pin.row ?? "",
        ...pin.aliases,
        pin.note ?? "",
        ...(entry?.tags.map((t) => t.label) ?? []),
        entry?.note ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(queryLower)) return false;
    }
    return true;
  };

  const activeSides = (["left", "right", "top", "bottom"] as PinSide[])
    .map((side) => ({
      side,
      pins: board.pinsBySide[side].filter(matchesPin),
      total: board.pinsBySide[side].length,
    }))
    .filter((s) => s.total > 0);

  const visibleCount = activeSides.reduce((sum, s) => sum + s.pins.length, 0);

  return (
    <div
      class="jb-popover-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        class="jb-modal jb-modal-lg"
        role="dialog" ref={dialog} tabIndex={-1} aria-modal="true"
        aria-label={`${board.name} Pinout and Datasheet`}
        style={{ maxWidth: "700px" }}
      >
        <div class="jb-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "9px", minWidth: 0 }}>
            <div class="jb-part-icon-box" style={{ width: "30px", height: "30px" }}>
              <PartKindIcon part={board} size={COMPONENT_DETAIL_ICON_SIZE} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: "13.5px" }}>
                {board.name} — Pinout &amp; Datasheet
              </div>
              <div
                style={{
                  fontSize: "11px",
                  color: "var(--jb-text-subtle)",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  flexWrap: "wrap",
                }}
              >
                <span>
                  {profile.manufacturer
                    ? `${profile.manufacturer} · ${profile.revision ?? profile.name}`
                    : profile.name}
                </span>
                {board.template && (
                  <code
                    style={{
                      fontSize: "10px",
                      padding: "1px 5px",
                      borderRadius: "4px",
                      background: "var(--jb-surface-alt)",
                      border: "1px solid var(--jb-border)",
                      color: "var(--jb-text-muted)",
                    }}
                  >
                    {board.template}
                  </code>
                )}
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
              <span class="jb-datasheet-label">Power Input &amp; GPIO Max</span>
              <span class="jb-datasheet-val">
                {profile.inputVoltage} · {profile.gpioMaxCurrent}
              </span>
            </div>
            <div class="jb-datasheet-spec">
              <span class="jb-datasheet-label">Memory &amp; USB</span>
              <span class="jb-datasheet-val">
                {profile.memory} · {profile.usb}
              </span>
            </div>
          </div>

          {/* Interactive Click-to-Filter Pin Types Legend */}
          <div>
            <div
              class="jb-section-kicker"
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}
            >
              <span>Filter by Pin Function (Click a Category)</span>
              {selectedCat && (
                <button
                  type="button"
                  class="jb-btn jb-btn-ghost jb-btn-sm"
                  style={{ padding: "1px 6px", fontSize: "10.5px" }}
                  onClick={() => setSelectedCat(null)}
                >
                  Clear filter
                </button>
              )}
            </div>
            <div class="jb-pin-legend">
              {legendItems.map((cat) => {
                const meta = PIN_CAPABILITY_META[cat];
                const isSelected = selectedCat === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    class="jb-pin-legend-item"
                    onClick={() => setSelectedCat(isSelected ? null : cat)}
                    style={{
                      cursor: "pointer",
                      border: isSelected
                        ? `1.5px solid ${meta.bg}`
                        : "1px solid var(--jb-border)",
                      background: isSelected ? "var(--jb-accent-soft)" : "var(--jb-surface-alt)",
                      opacity: selectedCat && !isSelected ? 0.55 : 1,
                      fontFamily: "inherit",
                    }}
                  >
                    <span
                      class="jb-pin-legend-swatch"
                      style={{ backgroundColor: meta.bg }}
                    />
                    <span>{meta.label}</span>
                  </button>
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
                    <span
                      class="jb-cap-pill"
                      style={{ backgroundColor: "#1D4ED8", color: "#FFFFFF" }}
                    >
                      {sp.pin}
                    </span>
                    <span>{sp.note}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Physical Header Pinout Sheet + Search */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
                flexWrap: "wrap",
              }}
            >
              <div class="jb-section-kicker" style={{ marginBottom: 0 }}>
                Physical Pinout ({visibleCount} / {board.pins.length} pins)
              </div>
              <div style={{ position: "relative", width: "220px", maxWidth: "100%" }}>
                <span
                  style={{
                    position: "absolute",
                    left: "8px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "var(--jb-text-subtle)",
                    pointerEvents: "none",
                    display: "inline-flex",
                  }}
                >
                  <IconSearch size={12} />
                </span>
                <input
                  type="text"
                  class="jb-input"
                  value={pinQuery}
                  onInput={(e) => setPinQuery((e.target as HTMLInputElement).value)}
                  placeholder="Search pin, SDA, ADC, GPIO..."
                  style={{ paddingLeft: "26px", paddingTop: "4px", paddingBottom: "4px", fontSize: "11.5px" }}
                />
              </div>
            </div>

            {visibleCount === 0 ? (
              <div
                style={{
                  padding: "16px",
                  textAlign: "center",
                  fontSize: "12px",
                  color: "var(--jb-text-muted)",
                  background: "var(--jb-surface-alt)",
                  borderRadius: "8px",
                  border: "1px dashed var(--jb-border)",
                }}
              >
                No pins match the current filter.
              </div>
            ) : (
              activeSides.map((group) =>
                group.pins.length === 0 ? null : (
                  <div key={group.side}>
                    <div
                      style={{
                        fontSize: "10.5px",
                        fontWeight: 650,
                        color: "var(--jb-text-subtle)",
                        marginBottom: "4px",
                      }}
                    >
                      {SIDE_LABELS[group.side]} ({group.pins.length})
                    </div>
                    <div class="jb-pinout-table">
                      {group.pins.map((pin) => {
                        const entry = lookupPinProfile(board, pin);
                        return (
                          <div key={pin.id} class="jb-pinout-row">
                            <div class="jb-pinout-pinname">
                              <span>{pin.label}{uartRoleLabel(pin.role) && ` · ${uartRoleLabel(pin.role)}`}</span>
                              {pin.row && <span style={{ fontSize: "10px", fontWeight: 500, color: "var(--jb-text-subtle)" }}>Position: {pin.row}</span>}
                              {pin.aliases.length > 0 && (
                                <span
                                  style={{
                                    fontSize: "10px",
                                    fontWeight: 500,
                                    color: "var(--jb-text-subtle)",
                                  }}
                                >
                                  ({pin.aliases.slice(0, 2).join(" · ")})
                                </span>
                              )}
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
                                      style={{
                                        backgroundColor: meta.bg,
                                        color: meta.text,
                                        opacity:
                                          selectedCat && t.category !== selectedCat ? 0.35 : 1,
                                      }}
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
                ),
              )
            )}
          </div>

          {/* Key Hardware Notes */}
          {profile.notes.length > 0 && (
            <div class="jb-datasheet-notes">
              <div
                class="jb-section-kicker"
                style={{ display: "flex", alignItems: "center", gap: "5px" }}
              >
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
