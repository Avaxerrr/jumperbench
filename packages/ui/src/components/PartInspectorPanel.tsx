import { InspectorPreset } from "./CatalogChoices.js";
import { BehaviorProgramEditor } from "./BehaviorProgramEditor.js";
import { PartSimulationControls } from "./PartSimulationControls.js";
import { DynamicPowerBudgetCard } from "./PowerBudgetCard.js";
import { ComponentPropertyFields } from "./ComponentPropertyFields.js";
import { getComponentPropertyPatch, getPartDefinition, hasPartControl, isPartGpioPin } from "@jumperbench/core";
import { useEffect, useMemo, useState } from "preact/hooks";
import type { BoardKind, BoardSizeMode, BoardVisual, ComponentPropsMap, ComputedDiagram, GpioDriveMode, MultimeterReading, NormalizedBoard, PinRole, PinSide, PowerProfileInput, SimulationInputState, SimulationResult } from "@jumperbench/core";
import {
  LED_COLOR_PRESETS,
  canSwapComponentPolarity,
  canFlipBoardPins,
  getDefaultComponentSettings,
  inspectStockGeometry,
  isBenchPsu, getPsuChannel, PSU_CHANNELS,
  PIN_ROLE_OPTIONS,
  computePowerBudget,
  boardToLibrarySpec,
  decodeResistorBands,
  formatValueFromProps,
  getBoardProfile,
  getBoardSilhouette,
  getBoardSilhouetteOptions,
  getComponentGuide,
  getComponentKindOptions,
  inferLedForwardVoltage,
  inferPinRole,
  uartRoleLabel,
  isFramelessComponentKind,
  resolveBoardSilhouette,
  resolveComponentProps,
  resolveLedColorPalette,
} from "@jumperbench/core";
import { IconAlertTriangle, IconBookmarkPlus, IconFlipHorizontal, IconHelpCircle, IconLocate, IconPencil, IconPin, IconPlus, IconRotateCcw, IconSliders, IconTrash, IconX, PartKindIcon } from "./Icons.js";
import { ThemedNumberInput, ThemedSelect } from "./FormControls.js";
import { BoardConnections } from "./BoardConnections.js";
import { PartIconPicker } from "./PartIconPicker.js";
import { PowerProfileEditor } from "./PowerProfileEditor.js";
import { PowerSupportBadge } from "./PowerSupportBadge.js";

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



export interface PartInspectorPanelProps {
  computed: ComputedDiagram;
  selectedBoard: NormalizedBoard | null;
  selectedCount: number;
  connectionsView?: { wiredKeys: Set<string>; selectedWireId: string | null; colorOverrides: Record<string, string>; theme: import("@jumperbench/core").ThemeMode; onSelectWire: (id: string) => void; onTraceConnection?: (ref: string) => void };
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
  onChangePreset?: (boardId: string, catalogId: string) => void;
  onRestoreGeometry?: (boardId: string) => void;
  onEditBoardInline: (
    boardId: string,
    patch: {
      iconId?: string | null;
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
      powerProfile?: PowerProfileInput | null;
      behaviorProgram?: import("@jumperbench/core").BehaviorProgramInput | null;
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
  connectionsView,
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
  onChangePreset,
  onRestoreGeometry,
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

  const budget = useMemo(() => computePowerBudget(computed.diagram, simInput), [computed.diagram, simInput]);
  const stock = useMemo(() => selectedBoard && inspectStockGeometry(selectedBoard), [selectedBoard]);

  const kindOptions = getComponentKindOptions();
  const silhouetteOptions = getBoardSilhouetteOptions();

  const renderSelectedPartCard = (board: NormalizedBoard) => {
    const guide = getComponentGuide(board);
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
            ? formatValueFromProps(board, nextProps, board.value ?? "")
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
      const overrides = getComponentPropertyPatch(board, nextProps);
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
      hasPartControl(board, "gpio")
        ? board.pins.filter((p) => {
            if (!isPartGpioPin(board, p)) return false;
            return computed.wires.some(
              (w) => w.wire.fromRef === p.ref || w.wire.toRef === p.ref,
            );
          })
        : [];

    // A wiring reference carries no competing electrical model. Keep authored
    // settings such as motor KV and mounting dimensions available.
    const allProps = !board.powerProfile || board.powerProfile.kind === "reference" ? guide?.properties ?? [] : [];
    const primaryProps = isBenchPsu(board) ? [] : allProps.filter(p => !p.advanced);
    const secondaryProps = isBenchPsu(board) ? [] : allProps.filter(p => p.advanced);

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
              <PartKindIcon kind={board.kind} part={board} />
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
              title={canSwapPolarity ? "Swap terminal orientation and visual markings. Wires keep their terminal identities; electrical polarity is unchanged." : "Mirror this custom pin layout. Wires stay attached to their terminal IDs."}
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

        {connectionsView && <BoardConnections computed={computed} board={board} {...connectionsView} />}

        {stock && <div class="jb-insp-section" role="status">
          {stock.differences ? <>
            <strong>Custom {stock.differences.join(" and ")}</strong>
            <div class="jb-field-hint">{stock.canRestore
              ? "This differs from the stock part. Restoring keeps wires on the same terminal IDs."
              : "The stock part uses different terminals or a different family. Review the connections before replacing it."}</div>
            {stock.canRestore && onRestoreGeometry && <button type="button" class="jb-btn jb-btn-ghost"
              onClick={() => onRestoreGeometry(board.id)}><IconRotateCcw size={13} /> Restore stock geometry</button>}
          </> : <div class="jb-field-hint">Possible catalog match <strong>{stock.suggestedCatalogId}</strong>. Compare terminals before using the preset.</div>}
        </div>}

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
            <div class="jb-insp-section"><PowerSupportBadge part={board} expanded /></div>
            {board.catalogId && !board.template && onChangePreset && !stock?.differences &&
              <InspectorPreset key={board.id + "/" + board.catalogId} catalogId={board.catalogId}
                onApply={preset => onChangePreset(board.id, preset)} />}
            {/* Compact inline Live Status strip (only when Power ON) */}
            {simPowered && simState && (() => {
              const statusLabel =
                hasPartControl(board, "switch")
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
                !(hasPartControl(board, "switch"))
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
            <PartIconPicker part={board} onChange={iconId => onEditBoardInline(board.id, { iconId: iconId ?? null })} />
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
            {guide && (!board.powerProfile || allProps.length > 0) && (
              <button type="button" class="jb-btn jb-btn-ghost"
                onClick={() => {
                  onEditBoardInline(board.id, getDefaultComponentSettings(board));
                  if (hasPartControl(board, "potentiometer")) onSetSimPotPosition(board.id, 0.5);
                }}
                title="Restore default electrical values for this component. Keep its name, placement and wiring."
                aria-label="Reset component to defaults">
                <IconRotateCcw size={13} /> Reset to defaults
              </button>
            )}
            {hasPartControl(board, "ledColor") && (() => {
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

            {!board.powerProfile && isBenchPsu(board) && (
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
                <ComponentPropertyFields properties={primaryProps} values={compProps} onChange={updateSingleProp} />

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
                      {showMoreProps ? "▾ Hide additional properties" : "▸ Additional properties"}
                    </button>
                    {showMoreProps && (
                      <div style={{ display: "flex", flexDirection: "column", gap: "7px", marginTop: "6px" }}>
                        <ComponentPropertyFields properties={secondaryProps} values={compProps} onChange={updateSingleProp} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div class="jb-insp-section">
              <PowerProfileEditor key={board.id} value={board.powerProfile} pins={board.pins}
                stock={Boolean(board.template)} defaultVoltageV={board.voltage?.min}
                onApply={powerProfile => onEditBoardInline(board.id, { powerProfile })} />
            </div>

            <div class="jb-insp-section"><BehaviorProgramEditor key={`program:${board.id}`} board={board} onApply={behaviorProgram => onEditBoardInline(board.id, { behaviorProgram })} /></div>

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

                  {(!isFramelessComponentKind(board.kind) || Boolean(getPartDefinition(board)?.terminals?.positions)) && (
                    <>
                      {!isFramelessComponentKind(board.kind) && (
                      <div class="jb-field">
                        <label class="jb-label">Board Silhouette</label>
                        <ThemedSelect
                          value={board.visual}
                          options={silhouetteOptions}
                          ariaLabel="Board Silhouette"
                          onChange={(v) => onEditBoardInline(board.id, { visual: v as BoardVisual })}
                        />
                      </div>
                      )}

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
                              {mode === "silhouette" ? isFramelessComponentKind(board.kind) ? "Default" : "Official" : mode === "auto" ? "Auto" : "Custom"}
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
                          {p.label}{uartRoleLabel(p.role) && ` · ${uartRoleLabel(p.role)}`}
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
        profileSnapshots={computed.diagram.boards.map(board => ({ boardId: board.id, profile: board.powerProfile }))}
        analysisContext={() => ({ input: simInput, circuit: { id: computed.diagram.id, title: computed.diagram.title, version: computed.diagram.version,
          description: computed.diagram.description, canvasGroups: computed.diagram.canvasGroups,
          boards: computed.diagram.boards.map(board => ({ id: board.id, ...boardToLibrarySpec(board) })),
          wires: computed.diagram.wires.map(wire => ({ id: wire.id, from: wire.fromRef, to: wire.toRef, electrical: wire.electrical,
            color: wire.color, groups: wire.groups, label: wire.label, note: wire.note })) } })}
        onFocusBoard={onFocusBoard}
      />

      <PartSimulationControls computed={computed} simInput={simInput} simPowered={simPowered} simulation={simulation}
        onResetSimControls={onResetSimControls} onToggleSimSwitch={onToggleSimSwitch} onSetSimPotPosition={onSetSimPotPosition} />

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
