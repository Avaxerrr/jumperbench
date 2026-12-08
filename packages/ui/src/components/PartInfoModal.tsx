import { useLayoutEffect } from "preact/hooks";
import type { ComponentGuide, NormalizedBoard } from "@jumperbench/core";
import {
  decodeResistorBands,
  formatOhms,
  formatValueFromProps,
  resolveComponentProps,
} from "@jumperbench/core";
import { IconAlertTriangle, IconInfo, IconX, PartKindIcon, COMPONENT_DETAIL_ICON_SIZE } from "./Icons.js";

interface PartInfoModalProps {
  board: NormalizedBoard;
  guide: ComponentGuide;
  onEditBoard: (boardId: string) => void;
  onClose: () => void;
}

export function PartInfoModal({
  board,
  guide,
  onEditBoard,
  onClose,
}: PartInfoModalProps) {
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const props = resolveComponentProps(board);
  const summaryValue = formatValueFromProps(board, props, board.value ?? "");

  // Live calculations tailored to specific component kinds
  const resistorBands =
    board.kind === "resistor"
      ? decodeResistorBands(
          Number(props.resistanceOhms) || 220,
          Number(props.tolerancePct) || 5,
        )
      : null;

  const ledCalc =
    board.kind === "led"
      ? (() => {
          const vf = Number(props.forwardVoltageV) || 2.0;
          const ifMa = Math.max(1, Number(props.maxCurrentMa) || 20);
          const safeMa = Math.min(ifMa, 15);
          const r33 = vf < 3.25 ? Math.ceil((3.3 - vf) / (safeMa / 1000)) : null;
          const r5 = vf < 4.9 ? Math.ceil((5.0 - vf) / (safeMa / 1000)) : null;
          return { vf, ifMa, safeMa, r33, r5 };
        })()
      : null;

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
        aria-label={`${board.name} Component Guide`}
        style={{ maxWidth: "620px" }}
      >
        <div class="jb-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "9px", minWidth: 0 }}>
            <div class="jb-part-icon-box" style={{ width: "30px", height: "30px" }}>
              <PartKindIcon kind={board.kind} part={board} size={COMPONENT_DETAIL_ICON_SIZE} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: "13.5px" }}>
                {board.name}
                {summaryValue && !board.name.toLowerCase().includes(summaryValue.toLowerCase())
                  ? ` (${summaryValue})`
                  : ""}{" "}
                — Component Guide
              </div>
              <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                {guide.designator} · {guide.title}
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
          {/* What is it & How it works */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: "9px",
              background: "var(--jb-surface-alt)",
              border: "1px solid var(--jb-border)",
              display: "flex",
              flexDirection: "column",
              gap: "5px",
            }}
          >
            <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--jb-text)" }}>
              {guide.summary}
            </div>
            <div style={{ fontSize: "11.5px", lineHeight: 1.48, color: "var(--jb-text-muted)" }}>
              {guide.howItWorks}
            </div>
          </div>

          {/* Active Typed Electrical Specifications */}
          {guide.properties.length > 0 && (
            <div>
              <div class="jb-section-kicker">Active Electrical Ratings</div>
              <div class="jb-datasheet-grid">
                {guide.properties.map((def) => {
                  const val = props[def.key] ?? def.defaultValue;
                  let display = String(val);
                  if (def.type === "select" && def.options) {
                    const match = def.options.find((o) => o.value === String(val));
                    if (match) display = match.label;
                  } else if (def.key === "resistanceOhms") {
                    display = formatOhms(Number(val));
                  } else if (def.unit) {
                    display = `${val} ${def.unit}`;
                  }
                  return (
                    <div key={def.key} class="jb-datasheet-spec">
                      <span class="jb-datasheet-label">{def.label}</span>
                      <span class="jb-datasheet-val">{display}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live 4-Band Resistor Color Code Breakdown */}
          {resistorBands && (
            <div>
              <div class="jb-section-kicker">
                4-Band Color Code Decoder ({formatOhms(Number(props.resistanceOhms) || 220)})
              </div>
              <div class="jb-shortcut-list">
                {resistorBands.map((band) => (
                  <div key={band.position} class="jb-shortcut-row">
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                      <span
                        style={{
                          width: "14px",
                          height: "14px",
                          borderRadius: "4px",
                          backgroundColor: band.hex,
                          border: "1px solid rgba(128,128,128,0.4)",
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--jb-text)" }}>
                        {band.position}
                      </span>
                    </span>
                    <span
                      style={{
                        fontFamily: "var(--jb-mono)",
                        fontSize: "11.5px",
                        color: "var(--jb-text-muted)",
                      }}
                    >
                      <strong style={{ color: "var(--jb-text)" }}>{band.colorName}</strong> · {band.meaning}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live LED Resistor Recommendation */}
          {ledCalc && (
            <div>
              <div class="jb-section-kicker">
                Recommended Series Resistor (at {ledCalc.safeMa} mA · Vf = {ledCalc.vf}V)
              </div>
              <div class="jb-datasheet-grid">
                <div class="jb-datasheet-spec">
                  <span class="jb-datasheet-label">On 3.3V Rail (ESP32 / Pico)</span>
                  <span class="jb-datasheet-val">
                    {ledCalc.r33 !== null
                      ? `≥ ${formatOhms(ledCalc.r33)} (e.g. ${ledCalc.r33 <= 100 ? "100Ω" : "220Ω"})`
                      : "Vf too close to 3.3V (dim / use 5V)"}
                  </span>
                </div>
                <div class="jb-datasheet-spec">
                  <span class="jb-datasheet-label">On 5V Rail (Arduino Uno / USB)</span>
                  <span class="jb-datasheet-val">
                    {ledCalc.r5 !== null
                      ? `≥ ${formatOhms(ledCalc.r5)} (e.g. ${ledCalc.r5 <= 220 ? "220Ω" : "330Ω"})`
                      : "Check Vf rating"}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Physical Pinout & Polarity Identification */}
          <div>
            <div class="jb-section-kicker">Physical Pin &amp; Polarity Identification</div>
            <div class="jb-shortcut-list">
              {guide.pinGuide.map((item) => (
                <div
                  key={item.pin}
                  class="jb-shortcut-row"
                  style={{ flexDirection: "column", alignItems: "flex-start", gap: "2px" }}
                >
                  <strong style={{ fontSize: "11.5px", color: "var(--jb-text)" }}>
                    {item.pin}
                  </strong>
                  <span style={{ fontSize: "11.5px", color: "var(--jb-text-muted)", lineHeight: 1.4 }}>
                    {item.cue}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Key Formula */}
          {guide.formula && (
            <div
              style={{
                padding: "9px 12px",
                borderRadius: "8px",
                background: "var(--jb-accent-soft)",
                border: "1px solid var(--jb-border-strong)",
              }}
            >
              <div
                style={{
                  fontSize: "10.5px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  color: "var(--jb-accent-text)",
                }}
              >
                {guide.formula.label}
              </div>
              <div
                style={{
                  fontFamily: "var(--jb-mono)",
                  fontSize: "13px",
                  fontWeight: 700,
                  color: "var(--jb-text)",
                  margin: "3px 0",
                }}
              >
                {guide.formula.expression}
              </div>
              <div style={{ fontSize: "11px", color: "var(--jb-text-muted)" }}>
                {guide.formula.note}
              </div>
            </div>
          )}

          {/* Practical Tips & Pitfalls */}
          {guide.tips.length > 0 && (
            <div class="jb-datasheet-notes">
              <div class="jb-section-kicker" style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                <IconAlertTriangle size={11} />
                <span>Bench Tips &amp; Safety Notes</span>
              </div>
              <ul>
                {guide.tips.map((tip, i) => (
                  <li key={i}>{tip}</li>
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
            <IconInfo size={13} />
            <span>Edit Electrical Properties</span>
          </button>
          <button type="button" class="jb-btn jb-btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
