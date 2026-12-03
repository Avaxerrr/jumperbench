import { useState } from "preact/hooks";
import type {
  BoardKind,
  BoardSizeMode,
  BoardVisual,
  ComponentPropsMap,
  NormalizedBoard,
  PinRole,
  PinSide,
} from "@jumperbench/core";
import {
  LED_COLOR_PRESETS,
  PIN_ROLE_OPTIONS,
  decodeResistorBands,
  formatValueFromProps,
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
  IconBookmarkPlus,
  IconFlipHorizontal,
  IconPencil,
  IconPin,
  IconPlus,
  IconRuler,
  IconSliders,
  IconTrash,
  IconX,
  PartKindIcon,
} from "./Icons.js";
import { ThemedNumberInput, ThemedSelect } from "./FormControls.js";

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

interface BoardEditorModalProps {
  board: NormalizedBoard;
  canDeleteBoard: boolean;
  onSaveBoard: (patch: {
    name: string;
    subtitle: string;
    kind: BoardKind;
    visual: BoardVisual;
    sizeMode?: BoardSizeMode;
    width?: number;
    height?: number;
    voltage: string;
    value: string;
    props?: ComponentPropsMap;
    polarized: boolean;
  }) => void;
  onSaveToLibrary: () => void;
  onFlipBoard: () => void;
  onAddPin: (side: PinSide, pin: { label: string; role: PinRole }) => void;
  onEditPin: (pinId: string) => void;
  onReorderPin: (pinId: string, targetSide: PinSide, targetIndex?: number) => void;
  onDeleteBoard: () => void;
  onClose: () => void;
}

export function BoardEditorModal({
  board,
  canDeleteBoard,
  onSaveBoard,
  onSaveToLibrary,
  onFlipBoard,
  onAddPin,
  onEditPin,
  onReorderPin,
  onDeleteBoard,
  onClose,
}: BoardEditorModalProps) {
  const kindOptions = getComponentKindOptions();
  const silhouetteOptions = getBoardSilhouetteOptions();
  const silDef = getBoardSilhouette(resolveBoardSilhouette(board));
  const defaultSizeMode: BoardSizeMode =
    board.sizeMode ?? (silDef?.proportions ? "silhouette" : "auto");

  const [activeTab, setActiveTab] = useState<"props" | "pins">("props");
  const [name, setName] = useState(board.name);
  const [subtitle, setSubtitle] = useState(board.subtitle ?? "");
  const [kind, setKind] = useState<BoardKind>(board.kind);
  const [visual, setVisual] = useState<BoardVisual>(board.visual);
  const [sizeMode, setSizeMode] = useState<BoardSizeMode>(defaultSizeMode);
  const [customWidth, setCustomWidth] = useState(
    String(board.customWidth ?? silDef?.proportions?.width ?? 220),
  );
  const [customHeight, setCustomHeight] = useState(
    String(board.customHeight ?? silDef?.proportions?.minHeight ?? 240),
  );
  const [voltage, setVoltage] = useState(board.voltage?.raw ?? "");
  const [value, setValue] = useState(board.value ?? "");
  const [compProps, setCompProps] = useState<ComponentPropsMap>(() =>
    resolveComponentProps(board),
  );
  const [polarized, setPolarized] = useState(board.polarized);

  const activeGuide = getComponentGuide(kind);

  const handleChangeKind = (nextKind: BoardKind) => {
    setKind(nextKind);
    setCompProps(
      resolveComponentProps({
        kind: nextKind,
        value,
        voltage: board.voltage,
        props: undefined,
      }),
    );
  };

  const updateProp = (key: string, nextVal: string | number | boolean) => {
    setCompProps((prev) => {
      const next = { ...prev, [key]: nextVal };
      if (kind === "capacitor" && key === "capType") {
        setPolarized(nextVal === "electrolytic");
      }
      if (
        (kind === "battery" && key === "nominalVoltageV") ||
        ((kind === "psu" || kind === "regulator") && key === "outputVoltageV")
      ) {
        const num = Number(nextVal);
        if (Number.isFinite(num) && num > 0) setVoltage(`${num}V`);
      }
      return next;
    });
  };

  const [newPinLabel, setNewPinLabel] = useState("");
  const [newPinSide, setNewPinSide] = useState<PinSide>("right");
  const [newPinRole, setNewPinRole] = useState<PinRole>("gpio");
  const [draggingPinId, setDraggingPinId] = useState<string | null>(null);
  const [dragOverZone, setDragOverZone] = useState<{
    side: PinSide;
    pinId?: string;
  } | null>(null);

  const handleSave = (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return;
    const syncedValue = activeGuide
      ? formatValueFromProps(kind, compProps, value.trim())
      : value.trim();
    onSaveBoard({
      name: name.trim(),
      subtitle: subtitle.trim(),
      kind,
      visual,
      sizeMode: isFramelessComponentKind(kind) ? undefined : sizeMode,
      width: sizeMode === "custom" ? Number(customWidth) || undefined : undefined,
      height: sizeMode === "custom" ? Number(customHeight) || undefined : undefined,
      voltage: voltage.trim(),
      value: syncedValue,
      props: activeGuide ? compProps : undefined,
      polarized,
    });
    onClose();
  };

  const handleQuickAddPin = () => {
    if (!newPinLabel.trim()) return;
    onAddPin(newPinSide, { label: newPinLabel.trim(), role: newPinRole });
    setNewPinLabel("");
  };

  return (
    <div
      class="jb-popover-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="jb-modal jb-modal-lg" role="dialog" aria-label="Edit board or component">
        <div class="jb-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "9px", minWidth: 0 }}>
            <div class="jb-part-icon-box" style={{ width: "30px", height: "30px" }}>
              <PartKindIcon kind={kind} size={15} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: "13.5px" }}>{board.name}</div>
              <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                {board.pins.length} pins · {resolveBoardSilhouette(board)}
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

        <div class="jb-modal-tabbar">
          <button
            type="button"
            class={`jb-tab ${activeTab === "props" ? "jb-tab-active" : ""}`}
            onClick={() => setActiveTab("props")}
          >
            <IconSliders size={12} />
            <span>Properties &amp; Sizing</span>
          </button>
          <button
            type="button"
            class={`jb-tab ${activeTab === "pins" ? "jb-tab-active" : ""}`}
            onClick={() => setActiveTab("pins")}
          >
            <IconPin size={12} />
            <span>Pinout</span>
            <span class="jb-tab-count">{board.pins.length}</span>
          </button>
        </div>

        <div class="jb-modal-body">
          {activeTab === "props" ? (
            <form
              id="jb-board-edit-form"
              onSubmit={handleSave}
              style={{ display: "flex", flexDirection: "column", gap: "11px" }}
            >
              <div class="jb-field-row">
                <div class="jb-field">
                  <label class="jb-label">Part / Board Name</label>
                  <input
                    type="text"
                    class="jb-input"
                    value={name}
                    onInput={(e) => setName((e.target as HTMLInputElement).value)}
                    required
                  />
                </div>
                <div class="jb-field">
                  <label class="jb-label">Subtitle (Optional)</label>
                  <input
                    type="text"
                    class="jb-input"
                    value={subtitle}
                    onInput={(e) => setSubtitle((e.target as HTMLInputElement).value)}
                    placeholder="e.g. Dual USB-C · 3.3V"
                  />
                </div>
              </div>

              <div class="jb-field-row">
                <div class="jb-field">
                  <label class="jb-label">Component Type</label>
                  <ThemedSelect
                    value={kind}
                    options={kindOptions}
                    onChange={(v) => handleChangeKind(v as BoardKind)}
                    ariaLabel="Component Type"
                  />
                </div>

                {(!activeGuide || kind === "led") && (
                  <div class="jb-field">
                    <label class="jb-label">
                      {kind === "led" ? "LED Emission Color" : "Badge Label (Optional)"}
                    </label>
                    <input
                      type="text"
                      class="jb-input"
                      value={value}
                      onInput={(e) => {
                        const v = (e.target as HTMLInputElement).value;
                        setValue(v);
                        if (kind === "led") {
                          updateProp("forwardVoltageV", inferLedForwardVoltage(v));
                        }
                      }}
                      placeholder={
                        kind === "led"
                          ? "e.g. Red, Blue, Warm White, #00E5FF"
                          : "e.g. N16R8, Rev 3, 3.3V"
                      }
                    />
                  </div>
                )}
              </div>

              {kind === "led" && (() => {
                const resolvedLed = resolveLedColorPalette(value, board.color);
                return (
                  <div class="jb-field">
                    <label class="jb-label">LED Color Presets &amp; Custom Picker</label>
                    <div class="jb-led-color-picker">
                      {LED_COLOR_PRESETS.map((preset) => {
                        const isActive =
                          value.trim().toLowerCase() === preset.name.toLowerCase() ||
                          value.trim().toUpperCase() === preset.hex.toUpperCase();
                        return (
                          <button
                            key={preset.name}
                            type="button"
                            class={`jb-led-swatch-btn ${isActive ? "jb-led-swatch-active" : ""}`}
                            title={preset.name}
                            onClick={() => {
                              setValue(preset.name);
                              updateProp("forwardVoltageV", inferLedForwardVoltage(preset.name));
                            }}
                          >
                            <span
                              class="jb-led-swatch-dot"
                              style={{ backgroundColor: preset.hex }}
                            />
                          </button>
                        );
                      })}
                      <label class="jb-led-custom-pick" title="Pick any custom LED color">
                        <input
                          type="color"
                          class="jb-color-input"
                          style={{ width: "26px", height: "26px", padding: "1px" }}
                          value={resolvedLed.main}
                          onInput={(e) => setValue((e.target as HTMLInputElement).value.toUpperCase())}
                        />
                        <span>Any</span>
                      </label>
                    </div>
                  </div>
                );
              })()}

              {/* Domain-Specific Typed Electrical Properties (per component kind) */}
              {activeGuide && activeGuide.properties.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "9px",
                    padding: "10px 11px",
                    borderRadius: "9px",
                    background: "var(--jb-surface-alt)",
                    border: "1px solid var(--jb-border)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <span class="jb-section-kicker" style={{ marginBottom: 0 }}>
                      {activeGuide.designator} · Electrical Properties
                    </span>
                    <span
                      style={{
                        fontFamily: "var(--jb-mono)",
                        fontSize: "10.5px",
                        fontWeight: 650,
                        color: "var(--jb-accent-text)",
                      }}
                    >
                      {formatValueFromProps(kind, compProps, value)}
                    </span>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                      gap: "9px",
                    }}
                  >
                    {activeGuide.properties.map((propDef) => {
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
                                updateProp(
                                  propDef.key,
                                  Number.isFinite(parsed) ? parsed : rawVal,
                                );
                              }}
                            />
                          ) : propDef.type === "select" && propDef.options ? (
                            <ThemedSelect
                              value={String(rawVal)}
                              options={[...propDef.options]}
                              ariaLabel={propDef.label}
                              onChange={(v) => updateProp(propDef.key, v)}
                            />
                          ) : (
                            <input
                              type="text"
                              class="jb-input"
                              value={String(rawVal)}
                              placeholder={propDef.placeholder}
                              onInput={(e) =>
                                updateProp(propDef.key, (e.target as HTMLInputElement).value)
                              }
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Live 4-Band Color Code Decoder inside Resistor Editor */}
                  {kind === "resistor" && (() => {
                    const bands = decodeResistorBands(
                      Number(compProps.resistanceOhms) || 220,
                      Number(compProps.tolerancePct) || 5,
                    );
                    return (
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: "6px",
                          paddingTop: "4px",
                          borderTop: "1px dashed var(--jb-border)",
                        }}
                      >
                        {bands.map((b) => (
                          <span
                            key={b.position}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "5px",
                              padding: "2px 7px",
                              borderRadius: "6px",
                              background: "var(--jb-surface)",
                              border: "1px solid var(--jb-border)",
                              fontSize: "10.5px",
                              color: "var(--jb-text-muted)",
                            }}
                          >
                            <span
                              style={{
                                width: "8px",
                                height: "8px",
                                borderRadius: "2px",
                                backgroundColor: b.hex,
                                border: "1px solid rgba(128,128,128,0.35)",
                              }}
                            />
                            <strong style={{ color: "var(--jb-text)" }}>{b.colorName}</strong>
                            <span>({b.meaning})</span>
                          </span>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}

              {!isFramelessComponentKind(kind) && (
                <>
                  <div class="jb-field">
                    <label class="jb-label">Physical Board Silhouette</label>
                    <ThemedSelect
                      value={visual}
                      options={silhouetteOptions}
                      onChange={(v) => setVisual(v as BoardVisual)}
                      ariaLabel="Physical Board Silhouette"
                    />
                  </div>

                  {/* Decoupled Board Proportions Control */}
                  <div class="jb-field">
                    <label class="jb-label" style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                      <IconRuler size={12} />
                      <span>Board Proportions / Sizing</span>
                    </label>
                    <div class="jb-seg-control">
                      <button
                        type="button"
                        class={`jb-seg-btn ${sizeMode === "silhouette" ? "jb-seg-btn-active" : ""}`}
                        onClick={() => setSizeMode("silhouette")}
                        title="Keep authentic physical form factor (e.g. tall ESP32-S3, compact boxy XIAO, wide Uno)"
                      >
                        Official Proportions
                      </button>
                      <button
                        type="button"
                        class={`jb-seg-btn ${sizeMode === "auto" ? "jb-seg-btn-active" : ""}`}
                        onClick={() => setSizeMode("auto")}
                        title="Grow or shrink tightly to match the number of pins"
                      >
                        Auto (Fit Pins)
                      </button>
                      <button
                        type="button"
                        class={`jb-seg-btn ${sizeMode === "custom" ? "jb-seg-btn-active" : ""}`}
                        onClick={() => setSizeMode("custom")}
                        title="Set exact custom width & height in pixels"
                      >
                        Custom W×H
                      </button>
                    </div>
                  </div>

                  {sizeMode === "custom" && (
                    <div class="jb-field-row">
                      <div class="jb-field">
                        <label class="jb-label">Custom Width</label>
                        <ThemedNumberInput
                          value={customWidth}
                          min={120}
                          max={800}
                          step={10}
                          unit="px"
                          onChange={setCustomWidth}
                          ariaLabel="Custom Width"
                        />
                      </div>
                      <div class="jb-field">
                        <label class="jb-label">Custom Height</label>
                        <ThemedNumberInput
                          value={customHeight}
                          min={100}
                          max={1000}
                          step={10}
                          unit="px"
                          onChange={setCustomHeight}
                          ariaLabel="Custom Height"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              <div class="jb-field-row">
                <div class="jb-field">
                  <label class="jb-label">Logic / Supply Voltage</label>
                  <input
                    type="text"
                    class="jb-input"
                    value={voltage}
                    onInput={(e) => setVoltage((e.target as HTMLInputElement).value)}
                    placeholder="e.g. 3.3V, 5V, 3.3V-5V"
                  />
                </div>

                <div class="jb-field" style={{ justifyContent: "flex-end" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: "7px", cursor: "pointer", paddingBottom: "7px" }}>
                    <input
                      type="checkbox"
                      class="jb-checkbox"
                      checked={polarized}
                      onChange={(e) => setPolarized((e.target as HTMLInputElement).checked)}
                    />
                    <span style={{ fontSize: "12px", fontWeight: 550 }}>Polarized (+ / - safety checks)</span>
                  </label>
                </div>
              </div>
            </form>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                Drag any pin by its handle to reorder it or drop it onto another board edge (Left, Right, Top, Bottom).
              </div>
              <div class="jb-pin-sides-grid">
                {(
                  [
                    { side: "left" as const, label: "Left Edge" },
                    { side: "right" as const, label: "Right Edge" },
                    { side: "top" as const, label: "Top Edge" },
                    { side: "bottom" as const, label: "Bottom Edge" },
                  ]
                ).map(({ side, label }) => {
                  const sidePins = board.pinsBySide[side];
                  const isSideDropTarget =
                    dragOverZone?.side === side && !dragOverZone.pinId;
                  return (
                    <div
                      key={side}
                      class={`jb-pin-side-zone ${isSideDropTarget ? "jb-pin-side-zone-over" : ""}`}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
                        setDragOverZone({ side });
                      }}
                      onDragLeave={(e) => {
                        if (e.currentTarget === e.target) {
                          setDragOverZone((curr) => (curr?.side === side ? null : curr));
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const pinId =
                          e.dataTransfer?.getData("text/plain") || draggingPinId;
                        setDraggingPinId(null);
                        setDragOverZone(null);
                        if (pinId) {
                          onReorderPin(pinId, side);
                        }
                      }}
                    >
                      <div class="jb-pin-side-header">
                        <span>{label}</span>
                        <span class="jb-tab-count">{sidePins.length}</span>
                      </div>
                      {sidePins.length === 0 ? (
                        <div class="jb-pin-side-empty">Drop pin here</div>
                      ) : (
                        <div class="jb-pin-side-list">
                          {sidePins.map((p, idx) => {
                            const isDragging = draggingPinId === p.id;
                            const isOverPin =
                              dragOverZone?.side === side && dragOverZone.pinId === p.id;
                            return (
                              <div
                                key={p.id}
                                class={`jb-pin-list-item jb-pin-draggable ${
                                  isDragging ? "jb-pin-dragging" : ""
                                } ${isOverPin ? "jb-pin-drop-before" : ""}`}
                                draggable
                                onDragStart={(e) => {
                                  setDraggingPinId(p.id);
                                  if (e.dataTransfer) {
                                    e.dataTransfer.effectAllowed = "move";
                                    e.dataTransfer.setData("text/plain", p.id);
                                  }
                                }}
                                onDragEnd={() => {
                                  setDraggingPinId(null);
                                  setDragOverZone(null);
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
                                  if (draggingPinId !== p.id) {
                                    setDragOverZone({ side, pinId: p.id });
                                  }
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  const pinId =
                                    e.dataTransfer?.getData("text/plain") || draggingPinId;
                                  setDraggingPinId(null);
                                  setDragOverZone(null);
                                  if (pinId && pinId !== p.id) {
                                    onReorderPin(pinId, side, idx);
                                  }
                                }}
                              >
                                <div style={{ display: "flex", alignItems: "center", gap: "7px", minWidth: 0 }}>
                                  <span class="jb-drag-grip" title="Drag to reorder or move to another edge">
                                    ⋮⋮
                                  </span>
                                  <span
                                    class="jb-dot"
                                    style={{
                                      backgroundColor: pinRoleDotColor(p.role),
                                      borderColor: "transparent",
                                      width: "8px",
                                      height: "8px",
                                    }}
                                  />
                                  <strong style={{ fontFamily: "var(--jb-mono)", fontSize: "12px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {p.label}
                                  </strong>
                                  <span class="jb-role-pill">{p.role}</span>
                                </div>
                                <button
                                  type="button"
                                  class="jb-btn jb-btn-ghost jb-btn-sm"
                                  onClick={() => onEditPin(p.id)}
                                >
                                  <IconPencil size={12} />
                                  <span>Edit</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div>
                <h4 class="jb-popover-section-title">Add Pin to This Board</h4>
                <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr 1.1fr auto", gap: "6px" }}>
                  <input
                    type="text"
                    class="jb-input"
                    value={newPinLabel}
                    placeholder="e.g. 5V, GPIO14"
                    onInput={(e) => {
                      const v = (e.target as HTMLInputElement).value;
                      setNewPinLabel(v);
                      setNewPinRole(inferPinRole(v));
                    }}
                  />
                  <ThemedSelect
                    value={newPinSide}
                    options={[
                      { value: "left", label: "Left" },
                      { value: "right", label: "Right" },
                      { value: "top", label: "Top" },
                      { value: "bottom", label: "Bottom" },
                    ]}
                    onChange={(v) => setNewPinSide(v as PinSide)}
                    ariaLabel="New pin edge side"
                  />
                  <ThemedSelect
                    value={newPinRole}
                    options={PIN_ROLE_OPTIONS.map((o) => ({
                      value: o.value,
                      label: o.label,
                      group: o.group,
                    }))}
                    onChange={(v) => setNewPinRole(v as PinRole)}
                    ariaLabel="New pin category"
                  />
                  <button type="button" class="jb-btn jb-btn-primary" onClick={handleQuickAddPin}>
                    <IconPlus size={14} />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div class="jb-modal-footer">
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            <button
              type="button"
              class="jb-btn jb-btn-danger jb-btn-sm"
              onClick={onDeleteBoard}
              disabled={!canDeleteBoard}
              title={canDeleteBoard ? "Remove this part and its wires" : "Bench must keep at least 1 part"}
            >
              <IconTrash size={13} />
              <span>Delete</span>
            </button>
            <button
              type="button"
              class="jb-btn jb-btn-sm"
              onClick={onFlipBoard}
              title="Swap left and right edge pins"
            >
              <IconFlipHorizontal size={13} />
              <span>Flip L/R</span>
            </button>
            <button
              type="button"
              class="jb-btn jb-btn-sm"
              onClick={onSaveToLibrary}
              title="Save this board & all its pins to My Library for reuse across diagrams"
            >
              <IconBookmarkPlus size={13} />
              <span>Save to Library</span>
            </button>
          </div>
          {activeTab === "props" ? (
            <button type="submit" form="jb-board-edit-form" class="jb-btn jb-btn-primary">
              Save Changes
            </button>
          ) : (
            <button type="button" class="jb-btn jb-btn-primary" onClick={onClose}>
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
