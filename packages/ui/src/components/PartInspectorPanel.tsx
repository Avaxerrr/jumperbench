import { useEffect, useState } from "preact/hooks";
import type {
  BoardKind,
  BoardSizeMode,
  BoardVisual,
  ComponentPropsMap,
  ComputedDiagram,
  GpioDriveMode,
  MultimeterReading,
  NormalizedBoard,
  PinRole,
  PinSide,
  PowerBudgetReport,
  SimulationInputState,
  SimulationResult,
} from "@jumperbench/core";
import {
  LED_COLOR_PRESETS,
  canSwapComponentPolarity,
  canFlipBoardPins,
  getDefaultComponentSettings,
  isBenchPsu, getPsuChannel, PSU_CHANNELS,
  PIN_ROLE_OPTIONS,
  computePowerBudget,
  decodeResistorBands,
  formatValueFromProps,
  getBoardProfile,
  getBoardSilhouette,
  getBoardSilhouetteOptions,
  getComponentGuide,
  getComponentKindOptions,
  inferLedForwardVoltage,
  inferPinRole,
  isFramelessComponentKind,
  resolveBoardSilhouette,
  resolveComponentProps,
  resolveLedColorPalette,
} from "@jumperbench/core";
import {
  IconAlertTriangle,
  IconBookmarkPlus,
  IconFlipHorizontal,
  IconHelpCircle,
  IconLocate,
  IconPencil,
  IconPin,
  IconPlus,
  IconRotateCcw,
  IconSliders,
  IconTrash,
  IconX,
  IconZap,
  PartKindIcon,
} from "./Icons.js";
import { ThemedNumberInput, ThemedSelect } from "./FormControls.js";

const RESISTOR_QUICK_PRESETS: Array<{ label: string; ohms: number }> = [
  { label: "220Ω", ohms: 220 },
  { label: "330Ω", ohms: 330 },
  { label: "1kΩ", ohms: 1000 },
  { label: "4.7kΩ", ohms: 4700 },
  { label: "10kΩ", ohms: 10000 },
];

const VOLTAGE_QUICK_PRESETS = [3.3, 5, 9, 12];

function pinRoleDotColor(role: PinRole): string {
  if (role === "power_5v" || role === "power_vin" || role === "power_vcc") return "#EF4444";
  if (role === "power_3v3") return "#F97316";
  if (role === "gnd") return "#52525B";
  if (role === "i2c_sda" || role === "i2c_scl") return "#D946EF";
  if (role.startsWith("spi_")) return "#EC4899";
  if (role.startsWith("uart_")) return "#06B6D4";
  if (role === "analog") return "#F59E0B";
  if (role === "pwm") return "#22C55E";
  return "#3B82F6";
}

export function DynamicPowerBudgetCard({
  budget,
  simPowered,
  simulation,
  onFocusBoard,
}: {
  budget: PowerBudgetReport;
  simPowered: boolean;
  simulation: SimulationResult | null;
  onFocusBoard?: (boardId: string) => void;
}) {
  const estLabel =
    budget.totalTypicalMa > 0 || budget.totalPeakMa > 0
      ? budget.totalTypicalMa === budget.totalPeakMa
        ? `Est. ${budget.totalTypicalMa} mA`
        : `Est. ${budget.totalTypicalMa}–${budget.totalPeakMa} mA`
      : null;

  return (
    <div class="jb-insp-card">
      <div class="jb-insp-card-head">
        <span class="jb-popover-section-title" style={{ marginBottom: 0 }}>
          Power Summary
        </span>
        <strong
          style={{ fontFamily: "var(--jb-mono)", fontSize: "12px" }}
          class={
            simulation?.shortCircuit
              ? "jb-text-danger"
              : simPowered
                ? "jb-text-success"
                : ""
          }
        >
          {simPowered && simulation
            ? simulation.shortCircuit
              ? "SHORT!"
              : `${simulation.totalCurrentMa.toFixed(1)} mA live`
            : "Power OFF"}
        </strong>
      </div>

      {/* Active Power Sources + Datasheet Estimate */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "6px",
          flexWrap: "wrap",
        }}
      >
        <div class="jb-insp-sources" style={{ flex: 1, minWidth: 0 }}>
          {budget.activeSources.length > 0 ? (
            budget.activeSources.map((src) => (
              <button
                key={`${src.boardId}-${src.kind}`}
                type="button"
                class="jb-insp-source-chip"
                onClick={() => onFocusBoard?.(src.boardId)}
                title={`Power source: ${src.name} (${src.voltageLabel}, max ~${src.maxMa} mA). Click to locate.`}
              >
                <IconZap size={10} style={{ color: "#10B981" }} />
                <span class="jb-insp-source-name">{src.name}</span>
                <span class="jb-insp-source-meta">{src.voltageLabel}</span>
              </button>
            ))
          ) : (
            <span class="jb-insp-muted-note">
              No active supply — enable an output or add a bench PSU or battery.
            </span>
          )}
        </div>
        {estLabel && (
          <span
            style={{
              fontFamily: "var(--jb-mono)",
              fontSize: "10.5px",
              color: "var(--jb-text-subtle)",
              whiteSpace: "nowrap",
            }}
            title="Estimated typical–peak draw from component datasheets"
          >
            {estLabel}
          </span>
        )}
      </div>

      {/* Per-rail dynamic utilization bars */}
      {budget.rails.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "5px", paddingTop: "2px" }}>
          {budget.rails.map((rail) => {
            const pct = Math.min(100, Math.round((rail.loadPeakMa / Math.max(1, rail.limitMa)) * 100));
            const barColor = rail.overloadedTypical
              ? "#DC2626"
              : rail.overloadedPeak
                ? "#D97706"
                : "#10B981";
            return (
              <div
                key={`${rail.sourceBoardId}-${rail.railLabel}`}
                style={{ display: "flex", flexDirection: "column", gap: "3px" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px" }}>
                  <span
                    style={{
                      fontWeight: 550,
                      color: "var(--jb-text-muted)",
                      minWidth: 0,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {rail.sourceName} · {rail.railLabel}
                  </span>
                  <span
                    style={{
                      fontFamily: "var(--jb-mono)",
                      fontWeight: 700,
                      flexShrink: 0,
                      color: rail.overloadedTypical
                        ? "var(--jb-danger-text)"
                        : rail.overloadedPeak
                          ? "var(--jb-warn-text)"
                          : "var(--jb-text-subtle)",
                    }}
                  >
                    {rail.loadPeakMa} / {rail.limitMa} mA
                  </span>
                </div>
                <div
                  style={{
                    height: "3.5px",
                    borderRadius: "999px",
                    background: "var(--jb-border)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: "100%",
                      background: barColor,
                      borderRadius: "999px",
                      transition: "width 0.16s ease",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface PartInspectorPanelProps {
  computed: ComputedDiagram;
  selectedBoard: NormalizedBoard | null;
  selectedCount: number;
  simPowered: boolean;
  simInput: SimulationInputState;
  simulation: SimulationResult | null;
  probeMode: boolean;
  probeRedPin: string | null;
  probeBlackPin: string | null;
  multimeterReading: MultimeterReading | null;
  onToggleSimSwitch: (boardId: string) => void;
  onSetSimPotPosition: (boardId: string, pos: number) => void;
  onSetSimGpioDrive: (pinRef: string, drive: GpioDriveMode | null) => void;
  onToggleProbeMode: () => void;
  onClearProbes: () => void;
  onResetSimControls: () => void;
  onEditBoardInline: (
    boardId: string,
    patch: {
      name?: string;
      subtitle?: string;
      kind?: BoardKind;
      visual?: BoardVisual;
      sizeMode?: BoardSizeMode;
      width?: number;
      height?: number;
      voltage?: string;
      value?: string;
      props?: ComponentPropsMap;
      polarized?: boolean;
    },
  ) => void;
  onSaveBoardToLibrary: (board: NormalizedBoard) => void;
  onAddPin: (boardId: string, side: PinSide, pin: { label: string; role: PinRole }) => void;
  onEditPin: (boardId: string, pinId: string) => void;
  onReorderPin: (boardId: string, pinId: string, targetSide: PinSide, targetIndex?: number) => void;
  onOpenBoardInfo: (boardId: string) => void;
  onFlipBoard: (boardId: string) => void;
  onDeleteBoard: (boardId: string) => void;
  onFocusBoard: (boardId: string) => void;
  onClearBoardSelection: () => void;
}

export function PartInspectorPanel({
  computed,
  selectedBoard,
  selectedCount,
  simPowered,
  simInput,
  simulation,
  probeMode,
  probeRedPin,
  probeBlackPin,
  multimeterReading,
  onToggleSimSwitch,
  onSetSimPotPosition,
  onSetSimGpioDrive,
  onToggleProbeMode,
  onClearProbes,
  onResetSimControls,
  onEditBoardInline,
  onSaveBoardToLibrary,
  onAddPin,
  onEditPin,
  onReorderPin,
  onOpenBoardInfo,
  onFlipBoard,
  onDeleteBoard,
  onFocusBoard,
  onClearBoardSelection,
}: PartInspectorPanelProps) {
  const [draftName, setDraftName] = useState(selectedBoard?.name ?? "");
  const [draftSubtitle, setDraftSubtitle] = useState(selectedBoard?.subtitle ?? "");
  const [partSubTab, setPartSubTab] = useState<"settings" | "pins">("settings");
  const [showMoreProps, setShowMoreProps] = useState(false);
  const [showAppearance, setShowAppearance] = useState(false);
  const [newPinLabel, setNewPinLabel] = useState("");
  const [newPinSide, setNewPinSide] = useState<PinSide>("right");
  const [newPinRole, setNewPinRole] = useState<PinRole>("gpio");

  useEffect(() => {
    setDraftName(selectedBoard?.name ?? "");
    setDraftSubtitle(selectedBoard?.subtitle ?? "");
    setPartSubTab("settings");
    setShowMoreProps(false);
    setShowAppearance(false);
    setNewPinLabel("");
  }, [selectedBoard?.id]);

  useEffect(() => {
    if (selectedBoard) {
      setDraftName(selectedBoard.name);
      setDraftSubtitle(selectedBoard.subtitle ?? "");
    }
  }, [selectedBoard?.name, selectedBoard?.subtitle]);

  const budget = computePowerBudget(computed.diagram, {
    mcuUsbPower: simInput.mcuUsbPower,
    requireExplicitPowerSource: simInput.requireExplicitPowerSource,
  });

  // Global interactive simulation controls (knobs & switches across the bench)
  const potBoards = computed.boards.filter((pb) => pb.board.kind === "potentiometer");
  const switchBoards = computed.boards.filter(
    (pb) => pb.board.kind === "button" || pb.board.kind === "switch",
  );
  const hasGlobalControls = potBoards.length > 0 || switchBoards.length > 0;

  const kindOptions = getComponentKindOptions();
  const silhouetteOptions = getBoardSilhouetteOptions();

  const renderSelectedPartCard = (board: NormalizedBoard) => {
    const guide = getComponentGuide(board.kind);
    const compProps = resolveComponentProps(board);
    const canSwapPolarity = canSwapComponentPolarity(board);
    const canFlipPins = canFlipBoardPins(board);
    const hasDatasheet = getBoardProfile(board) !== null || guide !== null;
    const simState = simPowered ? simulation?.boardStates[board.id] : undefined;
    const silDef = getBoardSilhouette(resolveBoardSilhouette(board));
    const currentSizeMode: BoardSizeMode =
      board.sizeMode ?? (silDef?.proportions ? "silhouette" : "auto");

    const commitPropChange = (
      nextProps: ComponentPropsMap,
      overrides?: { value?: string; voltage?: string; polarized?: boolean },
    ) => {
      const nextVal =
        overrides?.value !== undefined
          ? overrides.value
          : guide
            ? formatValueFromProps(board.kind, nextProps, board.value ?? "")
            : board.value ?? "";
      onEditBoardInline(board.id, {
        props: nextProps,
        value: nextVal,
        ...(overrides?.voltage !== undefined ? { voltage: overrides.voltage } : {}),
        ...(overrides?.polarized !== undefined ? { polarized: overrides.polarized } : {}),
      });
    };

    const updateSingleProp = (key: string, nextVal: string | number | boolean) => {
      const nextProps = { ...compProps, [key]: nextVal };
      const overrides: { value?: string; voltage?: string; polarized?: boolean } = {};
      if (board.kind === "capacitor" && key === "capType") {
        overrides.polarized = nextVal === "electrolytic";
      }
      if (
        (board.kind === "battery" && key === "nominalVoltageV") ||
        ((board.kind === "psu" || board.kind === "regulator") && key === "outputVoltageV")
      ) {
        const num = Number(nextVal);
        if (Number.isFinite(num) && num > 0) overrides.voltage = `${num}V`;
      }
      commitPropChange(nextProps, overrides);
    };

    const commitName = () => {
      const trimmed = draftName.trim();
      if (trimmed && trimmed !== board.name) {
        onEditBoardInline(board.id, { name: trimmed });
      } else {
        setDraftName(board.name);
      }
    };

    const commitSubtitle = () => {
      const trimmed = draftSubtitle.trim();
      if (trimmed !== (board.subtitle ?? "")) {
        onEditBoardInline(board.id, { subtitle: trimmed });
      }
    };

    const wiredMcuGpioPins =
      board.kind === "mcu"
        ? board.pins.filter((p) => {
            if (
              p.role === "gnd" ||
              p.role === "power_3v3" ||
              p.role === "power_5v" ||
              p.role === "power_vin" ||
              p.role === "power_vcc" ||
              p.role === "usb_power" ||
              p.role === "barrel_power"
            ) {
              return false;
            }
            return computed.wires.some(
              (w) => w.wire.fromRef === p.ref || w.wire.toRef === p.ref,
            );
          })
        : [];

    const allProps = guide?.properties ?? [];
    const primaryProps = isBenchPsu(board) ? [] :
      board.kind === "resistor"
        ? allProps.filter((p) => p.key === "resistanceOhms")
        : allProps;
    const secondaryProps =
      board.kind === "resistor"
        ? allProps.filter((p) => p.key !== "resistanceOhms")
        : [];

    const isSimDanger =
      simState &&
      (simState.status === "burnt" ||
        simState.status === "overvoltage" ||
        simState.status === "short" ||
        simState.status === "reversed");
    const isSimWarn = simState?.status === "overcurrent";

    const handleQuickAddPin = () => {
      if (!newPinLabel.trim()) return;
      onAddPin(board.id, newPinSide, { label: newPinLabel.trim(), role: newPinRole });
      setNewPinLabel("");
    };

    const pinSides: Array<{ side: PinSide; label: string }> = [
      { side: "left", label: "Left Edge" },
      { side: "right", label: "Right Edge" },
      { side: "top", label: "Top Edge" },
      { side: "bottom", label: "Bottom Edge" },
    ];

    return (
      <div class="jb-insp-card">
        {/* Header: Actual Part Name + Quick Actions + Close (×) */}
        <div class="jb-insp-card-head">
          <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", minWidth: 0 }}>
            <span style={{ color: "var(--jb-accent-text)", display: "inline-flex", flexShrink: 0 }}>
              <PartKindIcon kind={board.kind} size={13} />
            </span>
            <span
              class="jb-popover-section-title"
              style={{
                marginBottom: 0,
                color: "var(--jb-text)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
              title={board.name}
            >
              {board.name}
            </span>
          </div>
          <div style={{ display: "inline-flex", gap: "2px", flexShrink: 0 }}>
            {hasDatasheet && (
              <button
                type="button"
                class="jb-btn jb-btn-ghost jb-btn-icon-sm"
                onClick={() => onOpenBoardInfo(board.id)}
                title="View datasheet / component guide"
                aria-label="View datasheet or component guide"
              >
                <IconHelpCircle size={13} />
              </button>
            )}
            {(canSwapPolarity || canFlipPins) && <button
              type="button"
              class="jb-btn jb-btn-ghost jb-btn-icon-sm"
              onClick={() => onFlipBoard(board.id)}
              title={canSwapPolarity ? "Swap terminal orientation and visual markings (X). Wires keep their terminal identities; electrical polarity is unchanged." : "Mirror this custom pin layout (X). Wires stay attached to their terminal IDs."}
              aria-label={canSwapPolarity ? "Swap terminal orientation" : "Mirror custom pin layout"}
            >
              <IconFlipHorizontal size={13} />
            </button>}
            <button
              type="button"
              class="jb-btn jb-btn-ghost jb-btn-icon-sm"
              style={{ color: "var(--jb-danger-text)" }}
              onClick={() => onDeleteBoard(board.id)}
              title="Delete part"
              aria-label="Delete part"
            >
              <IconTrash size={13} />
            </button>
            <button
              type="button"
              class="jb-btn jb-btn-ghost jb-btn-icon-sm"
              onClick={onClearBoardSelection}
              title="Deselect part (Esc)"
              aria-label="Deselect part"
            >
              <IconX size={13} />
            </button>
          </div>
        </div>

        {/* Compact Settings | Pins (N) Sub-Tab Bar */}
        <div class="jb-sidebar-tabs" style={{ marginBottom: 0 }}>
          <button
            type="button"
            class={`jb-sidebar-tab ${partSubTab === "settings" ? "jb-sidebar-tab-active" : ""}`}
            style={{ padding: "4px 6px", fontSize: "11px" }}
            onClick={() => setPartSubTab("settings")}
          >
            <IconSliders size={11} />
            <span>Settings</span>
          </button>
          <button
            type="button"
            class={`jb-sidebar-tab ${partSubTab === "pins" ? "jb-sidebar-tab-active" : ""}`}
            style={{ padding: "4px 6px", fontSize: "11px" }}
            onClick={() => setPartSubTab("pins")}
          >
            <IconPin size={11} />
            <span>Pins ({board.pins.length})</span>
          </button>
        </div>

        {partSubTab === "settings" ? (
          <>
            {/* Compact inline Live Status strip (only when Power ON) */}
            {simPowered && simState && (() => {
              const statusLabel =
                board.kind === "button" || board.kind === "switch"
                  ? simState.active
                    ? "ON (CLOSED)"
                    : "OFF (OPEN)"
                  : simState.status.toUpperCase();
              const metricsText = [
                simState.voltageV !== undefined ? `${simState.voltageV.toFixed(2)} V` : null,
                simState.currentMa !== undefined ? `${simState.currentMa.toFixed(1)} mA` : null,
              ]
                .filter(Boolean)
                .join(" · ");
              const rightText =
                metricsText ||
                (simState.detail &&
                simState.detail.trim().toUpperCase() !== simState.status.trim().toUpperCase() &&
                !(board.kind === "button" || board.kind === "switch")
                  ? simState.detail
                  : "");
              return (
                <div
                  class={`jb-insp-live-strip ${
                    isSimDanger
                      ? "jb-insp-live-danger"
                      : isSimWarn
                        ? "jb-insp-live-warn"
                        : simState.active
                          ? "jb-insp-live-ok"
                          : ""
                  }`}
                >
                  <span style={{ fontWeight: 750 }}>{statusLabel}</span>
                  {rightText && <span>{rightText}</span>}
                </div>
              );
            })()}

            {/* Inline Editable Name */}
            <div class="jb-field">
              <label class="jb-label">Label</label>
              <input
                type="text"
                class="jb-input"
                style={{ padding: "5px 8px", fontSize: "12px", fontWeight: 600 }}
                value={draftName}
                aria-label="Part name"
                onInput={(e) => setDraftName((e.target as HTMLInputElement).value)}
                onBlur={commitName}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    commitName();
                    (e.target as HTMLInputElement).blur();
                  }
                }}
              />
            </div>

            {/* LED Color Swatches */}
            {guide && (
              <button type="button" class="jb-btn jb-btn-ghost"
                onClick={() => {
                  onEditBoardInline(board.id, getDefaultComponentSettings(board));
                  if (board.kind === "potentiometer") onSetSimPotPosition(board.id, 0.5);
                }}
                title="Restore default electrical values for this component. Keep its name, placement and wiring."
                aria-label="Reset component to defaults">
                <IconRotateCcw size={13} /> Reset to defaults
              </button>
            )}
            {board.kind === "led" && (() => {
              const currentColor = String(compProps.color ?? board.value ?? "Red");
              const resolvedLed = resolveLedColorPalette(currentColor, board.color);
              return (
                <div class="jb-insp-section">
                  <span class="jb-label">LED Color</span>
                  <div class="jb-led-color-picker">
                    {LED_COLOR_PRESETS.map((preset) => {
                      const isActive =
                        currentColor.trim().toLowerCase() === preset.name.toLowerCase() ||
                        currentColor.trim().toUpperCase() === preset.hex.toUpperCase();
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          class={`jb-led-swatch-btn ${isActive ? "jb-led-swatch-active" : ""}`}
                          title={preset.name}
                          onClick={() => {
                            const vf = inferLedForwardVoltage(preset.name);
                            commitPropChange(
                              { ...compProps, color: preset.name, forwardVoltageV: vf },
                              { value: preset.name },
                            );
                          }}
                        >
                          <span class="jb-led-swatch-dot" style={{ backgroundColor: preset.hex }} />
                        </button>
                      );
                    })}
                    <label class="jb-led-custom-pick" title="Pick custom LED color">
                      <input
                        type="color"
                        class="jb-color-input"
                        style={{ width: "22px", height: "22px", padding: "1px" }}
                        value={resolvedLed.main}
                        onInput={(e) => {
                          const hex = (e.target as HTMLInputElement).value.toUpperCase();
                          commitPropChange({ ...compProps, color: hex }, { value: hex });
                        }}
                      />
                    </label>
                  </div>
                </div>
              );
            })()}

            {isBenchPsu(board) && (
              <div class="jb-insp-section" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <button type="button" class="jb-insp-preset-btn" aria-pressed={compProps.masterEnabled !== false}
                  onClick={() => updateSingleProp("masterEnabled", compProps.masterEnabled === false)}>
                  Master output {compProps.masterEnabled === false ? "OFF" : "ON"}
                </button>
                {PSU_CHANNELS.map((definition) => {
                  const channel = getPsuChannel(board, definition.pinId)!;
                  const enabled = compProps[`${definition.id}Enabled`] !== false;
                  const live = simPowered ? simulation?.psuChannels?.[`${board.id}.${definition.pinId}`] : undefined;
                  return (
                    <div key={definition.id} style={{ border: "1px solid var(--jb-border)", borderRadius: "8px", padding: "10px", display: "flex", flexDirection: "column", gap: "7px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong>{definition.label}</strong>
                        <button type="button" class="jb-insp-preset-btn" aria-label={`${definition.label} output`} aria-pressed={enabled}
                          onClick={() => updateSingleProp(`${definition.id}Enabled`, !enabled)}>{enabled ? "ON" : "OFF"}</button>
                      </div>
                      {definition.id === "usb" ? <span class="jb-muted">5V fixed · standard USB</span> : (
                        <div class="jb-field"><label class="jb-label">Voltage (V)</label>
                          <ThemedNumberInput value={String(channel.voltageV)} min={0} max={30} step={0.1} unit="V" ariaLabel={`${definition.label} voltage`}
                            onChange={(v) => { const n = Number(v); if (Number.isFinite(n)) updateSingleProp(`${definition.id}VoltageV`, Math.max(0, Math.min(30, n))); }} />
                        </div>
                      )}
                      <div class="jb-field"><label class="jb-label">Current limit (A)</label>
                        <ThemedNumberInput value={String(channel.maxCurrentA)} min={0.01} max={10} step={0.1} unit="A" ariaLabel={`${definition.label} current limit`}
                          onChange={(v) => { const n = Number(v); if (Number.isFinite(n)) updateSingleProp(`${definition.id}CurrentA`, Math.max(0.01, Math.min(10, n))); }} />
                      </div>
                      {live && <span class="jb-muted">{live.currentLimited ? "LIMIT · output tripped" : `${live.voltageV.toFixed(2)} V · ${live.currentMa.toFixed(1)} mA${live.enabled ? "" : " · OFF"}`}</span>}
                    </div>
                  );
                })}
                <span class="jb-muted">Outputs share ground. Overload protection trips each channel independently.</span>
              </div>
            )}

            {/* Primary Electrical Properties */}
            {primaryProps.length > 0 && (
              <div class="jb-insp-section">
                {board.kind === "resistor" && (
                  <div class="jb-insp-preset-row">
                    {RESISTOR_QUICK_PRESETS.map((p) => {
                      const active = Math.abs((Number(compProps.resistanceOhms) || 0) - p.ohms) < 0.5;
                      return (
                        <button
                          key={p.label}
                          type="button"
                          class={`jb-insp-preset-btn ${active ? "jb-insp-preset-active" : ""}`}
                          onClick={() => updateSingleProp("resistanceOhms", p.ohms)}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {(board.kind === "battery" || board.kind === "psu" || board.kind === "regulator") && (
                  <div class="jb-insp-preset-row">
                    {VOLTAGE_QUICK_PRESETS.map((v) => {
                      const key = board.kind === "battery" ? "nominalVoltageV" : "outputVoltageV";
                      const active = Math.abs((Number(compProps[key]) || 0) - v) < 0.05;
                      return (
                        <button
                          key={v}
                          type="button"
                          class={`jb-insp-preset-btn ${active ? "jb-insp-preset-active" : ""}`}
                          onClick={() => updateSingleProp(key, v)}
                        >
                          {v}V
                        </button>
                      );
                    })}
                  </div>
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
                  {primaryProps.map((propDef) => {
                    const rawVal = compProps[propDef.key] ?? propDef.defaultValue;
                    return (
                      <div key={propDef.key} class="jb-field">
                        <label class="jb-label">
                          {propDef.label}
                          {propDef.unit ? ` (${propDef.unit})` : ""}
                        </label>
                        {propDef.type === "number" ? (
                          <ThemedNumberInput
                            value={String(rawVal)}
                            min={propDef.min ?? 0}
                            max={propDef.max ?? 10_000_000}
                            step={propDef.step ?? 1}
                            unit={propDef.unit}
                            ariaLabel={propDef.label}
                            onChange={(val) => {
                              const parsed = Number(val);
                              if (Number.isFinite(parsed)) updateSingleProp(propDef.key, parsed);
                            }}
                          />
                        ) : propDef.type === "select" && propDef.options ? (
                          <ThemedSelect
                            value={String(rawVal)}
                            options={[...propDef.options]}
                            ariaLabel={propDef.label}
                            onChange={(v) => updateSingleProp(propDef.key, v)}
                          />
                        ) : (
                          <input
                            type="text"
                            class="jb-input"
                            value={String(rawVal)}
                            placeholder={propDef.placeholder}
                            onInput={(e) =>
                              updateSingleProp(propDef.key, (e.target as HTMLInputElement).value)
                            }
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                {board.kind === "resistor" && (() => {
                  const bands = decodeResistorBands(
                    Number(compProps.resistanceOhms) || 220,
                    Number(compProps.tolerancePct) || 5,
                  );
                  return (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                      {bands.map((b) => (
                        <span
                          key={b.position}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            padding: "2px 6px",
                            borderRadius: "5px",
                            background: "var(--jb-surface)",
                            border: "1px solid var(--jb-border)",
                            fontSize: "10px",
                            color: "var(--jb-text-muted)",
                          }}
                        >
                          <span
                            style={{
                              width: "7px",
                              height: "7px",
                              borderRadius: "2px",
                              backgroundColor: b.hex,
                              border: "1px solid rgba(128,128,128,0.35)",
                            }}
                          />
                          <strong style={{ color: "var(--jb-text)" }}>{b.colorName}</strong>
                        </span>
                      ))}
                    </div>
                  );
                })()}

                {secondaryProps.length > 0 && (
                  <div>
                    <button
                      type="button"
                      class="jb-btn jb-btn-ghost jb-btn-sm"
                      style={{ padding: "2px 0", fontSize: "11px" }}
                      onClick={() => setShowMoreProps((v) => !v)}
                    >
                      {showMoreProps ? "▾ Hide tolerance & wattage" : "▸ Tolerance & wattage"}
                    </button>
                    {showMoreProps && (
                      <div style={{ display: "flex", flexDirection: "column", gap: "7px", marginTop: "6px" }}>
                        {secondaryProps.map((propDef) => {
                          const rawVal = compProps[propDef.key] ?? propDef.defaultValue;
                          return (
                            <div key={propDef.key} class="jb-field">
                              <label class="jb-label">
                                {propDef.label}
                                {propDef.unit ? ` (${propDef.unit})` : ""}
                              </label>
                              {propDef.type === "select" && propDef.options ? (
                                <ThemedSelect
                                  value={String(rawVal)}
                                  options={[...propDef.options]}
                                  ariaLabel={propDef.label}
                                  onChange={(v) => updateSingleProp(propDef.key, v)}
                                />
                              ) : (
                                <ThemedNumberInput
                                  value={String(rawVal)}
                                  min={propDef.min ?? 0}
                                  max={propDef.max ?? 10_000_000}
                                  step={propDef.step ?? 1}
                                  unit={propDef.unit}
                                  ariaLabel={propDef.label}
                                  onChange={(val) => {
                                    const parsed = Number(val);
                                    if (Number.isFinite(parsed)) updateSingleProp(propDef.key, parsed);
                                  }}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Wired GPIO Outputs on MCUs when Power ON */}
            {simPowered && wiredMcuGpioPins.length > 0 && (
              <div class="jb-insp-section">
                <span class="jb-label">Wired GPIO Output Test</span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
                  {wiredMcuGpioPins.map((pin) => {
                    const drive = simInput.gpioDrive[pin.ref];
                    const nextDrive: GpioDriveMode | null =
                      !drive ? "high" : drive === "high" ? "low" : null;
                    return (
                      <button
                        key={pin.ref}
                        type="button"
                        class={`jb-insp-gpio-chip ${
                          drive === "high"
                            ? "jb-insp-gpio-high"
                            : drive === "low"
                              ? "jb-insp-gpio-low"
                              : ""
                        }`}
                        onClick={() => onSetSimGpioDrive(pin.ref, nextDrive)}
                        title={`Click to set ${pin.label} to ${nextDrive ? nextDrive.toUpperCase() : "Float"}`}
                      >
                        <span>{pin.label}</span>
                        <span style={{ opacity: 0.85 }}>
                          {drive === "high" ? "HIGH" : drive === "low" ? "LOW" : "Float"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Collapsible Appearance, Sizing & Library (replaces BoardEditorModal!) */}
            <div class="jb-insp-section">
              <button
                type="button"
                class="jb-btn jb-btn-ghost jb-btn-sm"
                style={{ padding: "2px 0", justifyContent: "flex-start", fontSize: "11px" }}
                onClick={() => setShowAppearance((v) => !v)}
              >
                {showAppearance ? "▾ Appearance, Sizing & Library" : "▸ Appearance, Sizing & Library"}
              </button>

              {showAppearance && (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "4px" }}>
                  <div class="jb-field">
                    <label class="jb-label">Subtitle (Optional)</label>
                    <input
                      type="text"
                      class="jb-input"
                      value={draftSubtitle}
                      placeholder="e.g. Dual USB-C · 3.3V"
                      onInput={(e) => setDraftSubtitle((e.target as HTMLInputElement).value)}
                      onBlur={commitSubtitle}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          commitSubtitle();
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                    />
                  </div>

                  <div class="jb-field">
                    <label class="jb-label">Component Type</label>
                    <ThemedSelect
                      value={board.kind}
                      options={kindOptions}
                      ariaLabel="Component Type"
                      onChange={(v) => {
                        const nextKind = v as BoardKind;
                        const nextProps = resolveComponentProps({
                          kind: nextKind,
                          value: board.value,
                          voltage: board.voltage,
                          props: undefined,
                        });
                        onEditBoardInline(board.id, { kind: nextKind, props: nextProps });
                      }}
                    />
                  </div>

                  {!isFramelessComponentKind(board.kind) && (
                    <>
                      <div class="jb-field">
                        <label class="jb-label">Board Silhouette</label>
                        <ThemedSelect
                          value={board.visual}
                          options={silhouetteOptions}
                          ariaLabel="Board Silhouette"
                          onChange={(v) => onEditBoardInline(board.id, { visual: v as BoardVisual })}
                        />
                      </div>

                      <div class="jb-field">
                        <label class="jb-label">Sizing</label>
                        <div class="jb-seg-control">
                          {(["silhouette", "auto", "custom"] as BoardSizeMode[]).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              class={`jb-seg-btn ${currentSizeMode === mode ? "jb-seg-btn-active" : ""}`}
                              style={{ fontSize: "10.5px", padding: "4px 6px" }}
                              onClick={() => onEditBoardInline(board.id, { sizeMode: mode })}
                            >
                              {mode === "silhouette" ? "Official" : mode === "auto" ? "Auto" : "Custom"}
                            </button>
                          ))}
                        </div>
                      </div>

                      {currentSizeMode === "custom" && (
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                          <div class="jb-field">
                            <label class="jb-label">Width (px)</label>
                            <ThemedNumberInput
                              value={String(board.customWidth ?? silDef?.proportions?.width ?? 220)}
                              min={100}
                              max={640}
                              step={10}
                              ariaLabel="Custom width"
                              onChange={(val) => {
                                const n = Number(val);
                                if (Number.isFinite(n) && n >= 100) {
                                  onEditBoardInline(board.id, { sizeMode: "custom", width: n });
                                }
                              }}
                            />
                          </div>
                          <div class="jb-field">
                            <label class="jb-label">Height (px)</label>
                            <ThemedNumberInput
                              value={String(board.customHeight ?? silDef?.proportions?.minHeight ?? 240)}
                              min={80}
                              max={900}
                              step={10}
                              ariaLabel="Custom height"
                              onChange={(val) => {
                                const n = Number(val);
                                if (Number.isFinite(n) && n >= 80) {
                                  onEditBoardInline(board.id, { sizeMode: "custom", height: n });
                                }
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    class="jb-btn jb-btn-sm"
                    style={{ width: "100%", justifyContent: "center" }}
                    onClick={() => onSaveBoardToLibrary(board)}
                  >
                    <IconBookmarkPlus size={12} />
                    <span>Save to My Library</span>
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          /* ─── INLINE PINS TAB (replaces BoardEditorModal Pinout tab!) ─── */
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {pinSides.map(({ side, label }) => {
              const sidePins = board.pins.filter((p) => p.side === side);
              if (sidePins.length === 0) return null;
              return (
                <div key={side} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  <div
                    style={{
                      fontSize: "10px",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                      color: "var(--jb-text-subtle)",
                    }}
                  >
                    {label} ({sidePins.length})
                  </div>
                  {sidePins.map((p, idx) => (
                    <div
                      key={p.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "6px",
                        padding: "4px 6px",
                        borderRadius: "6px",
                        background: "var(--jb-surface)",
                        border: "1px solid var(--jb-border)",
                        fontSize: "11.5px",
                      }}
                    >
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          minWidth: 0,
                          overflow: "hidden",
                        }}
                      >
                        <span
                          style={{
                            width: "7px",
                            height: "7px",
                            borderRadius: "50%",
                            backgroundColor: pinRoleDotColor(p.role),
                            flexShrink: 0,
                          }}
                        />
                        <span
                          style={{
                            fontFamily: "var(--jb-mono)",
                            fontWeight: 600,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {p.label}
                        </span>
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "2px", flexShrink: 0 }}>
                        {idx > 0 && (
                          <button
                            type="button"
                            class="jb-btn jb-btn-ghost jb-btn-icon-sm"
                            style={{ width: "20px", height: "20px", fontSize: "10px" }}
                            title="Move pin up"
                            onClick={() => onReorderPin(board.id, p.id, side, idx - 1)}
                          >
                            ↑
                          </button>
                        )}
                        {idx < sidePins.length - 1 && (
                          <button
                            type="button"
                            class="jb-btn jb-btn-ghost jb-btn-icon-sm"
                            style={{ width: "20px", height: "20px", fontSize: "10px" }}
                            title="Move pin down"
                            onClick={() => onReorderPin(board.id, p.id, side, idx + 1)}
                          >
                            ↓
                          </button>
                        )}
                        <button
                          type="button"
                          class="jb-btn jb-btn-ghost jb-btn-icon-sm"
                          style={{ width: "22px", height: "22px" }}
                          title={`Edit pin ${p.label}`}
                          aria-label={`Edit pin ${p.label}`}
                          onClick={() => onEditPin(board.id, p.id)}
                        >
                          <IconPencil size={11} />
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              );
            })}

            {/* Compact 2-Row Add Pin Form */}
            <div class="jb-insp-section">
              <span class="jb-label">Add Pin</span>
              <input
                type="text"
                class="jb-input"
                value={newPinLabel}
                placeholder="Pin name (e.g. 5V, GPIO14)"
                onInput={(e) => {
                  const v = (e.target as HTMLInputElement).value;
                  setNewPinLabel(v);
                  setNewPinRole(inferPinRole(v));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleQuickAddPin();
                }}
              />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr auto", gap: "5px" }}>
                <ThemedSelect
                  value={newPinSide}
                  options={[
                    { value: "left", label: "Left" },
                    { value: "right", label: "Right" },
                    { value: "top", label: "Top" },
                    { value: "bottom", label: "Bottom" },
                  ]}
                  ariaLabel="New pin edge"
                  onChange={(v) => setNewPinSide(v as PinSide)}
                />
                <ThemedSelect
                  value={newPinRole}
                  options={PIN_ROLE_OPTIONS.map((o) => ({
                    value: o.value,
                    label: o.label,
                    group: o.group,
                  }))}
                  ariaLabel="New pin category"
                  onChange={(v) => setNewPinRole(v as PinRole)}
                />
                <button
                  type="button"
                  class="jb-btn jb-btn-primary jb-btn-sm"
                  onClick={handleQuickAddPin}
                  title="Add pin to board"
                >
                  <IconPlus size={12} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div class="jb-insp-scroll">
      {/* 1. Compact Power Summary (Always pinned at top) */}
      <DynamicPowerBudgetCard
        budget={budget}
        simPowered={simPowered}
        simulation={simulation}
        onFocusBoard={onFocusBoard}
      />

      {/* 2. Global Interactive Controls (Knobs & Switches — right below Power Summary!) */}
      {hasGlobalControls && (
        <div class="jb-insp-card">
          <div class="jb-insp-card-head">
            <span class="jb-popover-section-title" style={{ marginBottom: 0 }}>
              Interactive Controls
            </span>
            <button
              type="button"
              class="jb-btn jb-btn-ghost jb-btn-sm"
              style={{ padding: "2px 6px" }}
              onClick={onResetSimControls}
              title="Reset knobs, switches, and GPIO outputs"
            >
              <IconRotateCcw size={11} />
              <span>Reset</span>
            </button>
          </div>

          {potBoards.map((pb) => {
            const pos = simInput.potPosition[pb.board.id] ?? 0.5;
            const wiperPin = pb.board.pins.find((p) =>
              /wiper|out|mid|w/i.test(`${p.id} ${p.label}`),
            );
            const wiperV =
              simPowered && wiperPin ? simulation?.pinVoltages[wiperPin.ref] : null;
            return (
              <div key={`pot-${pb.board.id}`} style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11.5px" }}>
                  <span style={{ fontWeight: 600 }}>{pb.board.name} (Knob)</span>
                  <span style={{ fontFamily: "var(--jb-mono)", color: "var(--jb-text-muted)" }}>
                    {Math.round(pos * 100)}%
                    {wiperV !== null && wiperV !== undefined ? ` · ${wiperV.toFixed(2)}V` : ""}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(pos * 100)}
                  style={{ width: "100%", accentColor: "#10B981", cursor: "pointer" }}
                  onInput={(e) =>
                    onSetSimPotPosition(
                      pb.board.id,
                      Number((e.target as HTMLInputElement).value) / 100,
                    )
                  }
                />
              </div>
            );
          })}

          {switchBoards.map((pb) => {
            const closed = Boolean(simInput.switchClosed[pb.board.id]);
            return (
              <div
                key={`sw-${pb.board.id}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "6px",
                  fontSize: "11.5px",
                }}
              >
                <span style={{ fontWeight: 600 }}>{pb.board.name}</span>
                <button
                  type="button"
                  class={`jb-insp-mini-pill ${closed ? "jb-insp-mini-pill-on" : ""}`}
                  onClick={() => onToggleSimSwitch(pb.board.id)}
                  title={
                    closed
                      ? "Switch is ON (Closed contacts — current can flow)"
                      : "Switch is OFF (Open contacts — circuit broken)"
                  }
                >
                  <span>{closed ? "ON (Closed)" : "OFF (Open)"}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Live Fault Alerts (only when Power ON and faults exist) */}
      {simPowered && simulation && simulation.alerts.length > 0 && (
        <div class="jb-insp-card jb-insp-card-danger">
          <div class="jb-insp-card-head">
            <span
              class="jb-popover-section-title"
              style={{
                marginBottom: 0,
                color: "var(--jb-danger-text)",
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
              }}
            >
              <IconAlertTriangle size={12} />
              <span>Circuit Alerts ({simulation.alerts.length})</span>
            </span>
          </div>
          {simulation.alerts.slice(0, 4).map((a, idx) => (
            <div key={idx} style={{ fontSize: "11.5px", lineHeight: 1.4, color: "var(--jb-text)" }}>
              • {a.message}
            </div>
          ))}
        </div>
      )}

      {/* 4. 2-Probe Multimeter (only when active) */}
      {probeMode && (
        <div class="jb-insp-card jb-insp-card-live">
          <div class="jb-insp-card-head">
            <span
              class="jb-popover-section-title"
              style={{ marginBottom: 0, display: "inline-flex", alignItems: "center", gap: "5px" }}
            >
              <IconLocate size={12} style={{ color: "#10B981" }} />
              <span>Multimeter</span>
            </span>
            <button
              type="button"
              class="jb-btn jb-btn-ghost jb-btn-sm"
              style={{ padding: "2px 6px" }}
              onClick={onToggleProbeMode}
            >
              Done
            </button>
          </div>

          <div class="jb-insp-muted-note">
            {simPowered
              ? "Click a Red (+) pin, then a Black (−) pin to read DC Voltage."
              : "Power OFF: click two pins to test Continuity (beep if connected)."}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "4px",
              fontSize: "11.5px",
              fontFamily: "var(--jb-mono)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span class="jb-probe-dot jb-probe-red" />
              <span>{probeRedPin ?? "Click Red (+) pin"}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span class="jb-probe-dot jb-probe-black" />
              <span>{probeBlackPin ?? "Click Black (−) pin"}</span>
            </div>
          </div>

          <div
            class={`jb-insp-meter-screen ${
              multimeterReading?.continuity
                ? "jb-insp-meter-beep"
                : multimeterReading?.isolated
                  ? "jb-insp-meter-warn"
                  : ""
            }`}
          >
            {multimeterReading
              ? multimeterReading.label
              : simPowered
                ? "DC V · Ready"
                : "Continuity · Ready"}
          </div>

          {(probeRedPin || probeBlackPin) && (
            <button
              type="button"
              class="jb-btn jb-btn-sm"
              style={{ width: "100%", justifyContent: "center" }}
              onClick={onClearProbes}
            >
              Clear Probes
            </button>
          )}
        </div>
      )}

      {/* 5. Selected Part Card (titled with the part's actual name + Settings | Pins tabs) */}
      {selectedBoard ? (
        renderSelectedPartCard(selectedBoard)
      ) : selectedCount >= 2 ? (
        <div class="jb-insp-card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <strong style={{ fontSize: "12px" }}>{selectedCount} parts selected</strong>
            <button
              type="button"
              class="jb-btn jb-btn-ghost jb-btn-sm"
              onClick={onClearBoardSelection}
            >
              Clear
            </button>
          </div>
          <div class="jb-insp-muted-note">
            Click a single part to edit its values &amp; pins inline.
          </div>
        </div>
      ) : (
        <div class="jb-insp-muted-note" style={{ textAlign: "center", padding: "2px 6px" }}>
          Click any part on the canvas to edit its settings &amp; pins here.
        </div>
      )}
    </div>
  );
}
