import { useRef, useState } from "preact/hooks";
import type { BoardSpec, BoardVisual, ComponentTemplate, SavedLibraryItem } from "@jumperbench/core";
import { getAllComponentTemplates, getBoardSilhouetteOptions } from "@jumperbench/core";
import {
  IconBattery,
  IconBookmark,
  IconBox,
  IconCpu,
  IconDownload,
  IconPlus,
  IconResistor,
  IconSearch,
  IconTransistor,
  IconTrash,
  IconUpload,
  IconX,
  PartKindIcon,
} from "./Icons.js";
import { ThemedSelect } from "./FormControls.js";

interface AddPartModalProps {
  userLibrary: SavedLibraryItem[];
  onAddPart: (board: Omit<BoardSpec, "id">) => void;
  onSaveSpecToLibrary: (board: Omit<BoardSpec, "id">, label?: string) => void;
  onDeleteLibraryItem: (id: string) => void;
  onImportLibraryJson: (rawJson: string) => boolean;
  onClose: () => void;
}

type CategoryTab = "library" | "passive" | "power" | "active" | "board" | "custom";

export function AddPartModal({
  userLibrary,
  onAddPart,
  onSaveSpecToLibrary,
  onDeleteLibraryItem,
  onImportLibraryJson,
  onClose,
}: AddPartModalProps) {
  const allTemplates = getAllComponentTemplates();
  const silhouetteOptions = getBoardSilhouetteOptions();
  const [tab, setTab] = useState<CategoryTab>(userLibrary.length > 0 ? "library" : "passive");
  const [searchQuery, setSearchQuery] = useState("");
  const [selected, setSelected] = useState<ComponentTemplate>(
    allTemplates.find((t) => t.templateId === "resistor-220") ?? allTemplates[0]!,
  );
  const [customName, setCustomName] = useState(selected.spec.name ?? selected.label);
  const [customValue, setCustomValue] = useState(selected.defaultValue ?? "");

  // Custom module builder fields
  const [modName, setModName] = useState("Custom Board");
  const [modSubtitle, setModSubtitle] = useState("");
  const [modVoltage, setModVoltage] = useState("3.3V");
  const [modVisual, setModVisual] = useState<BoardVisual>("breakout");
  const [leftPinsCsv, setLeftPinsCsv] = useState("VCC, GND, SDA, SCL");
  const [rightPinsCsv, setRightPinsCsv] = useState("");
  const [saveCustomToLibrary, setSaveCustomToLibrary] = useState(true);

  const libFileRef = useRef<HTMLInputElement | null>(null);

  const selectTemplate = (tpl: ComponentTemplate) => {
    setSelected(tpl);
    setCustomName(tpl.spec.name ?? tpl.label);
    setCustomValue(tpl.defaultValue ?? tpl.spec.value ?? "");
  };

  const handleAddTemplate = () => {
    const spec: Omit<BoardSpec, "id"> = {
      ...selected.spec,
      name: customName.trim() || selected.spec.name || selected.label,
      value: customValue.trim() || selected.spec.value,
    };
    onAddPart(spec);
    onClose();
  };

  const handleAddCustomModule = (e: Event) => {
    e.preventDefault();
    const parseCsv = (csv: string) =>
      csv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    const left = parseCsv(leftPinsCsv);
    const right = parseCsv(rightPinsCsv);
    if (left.length === 0 && right.length === 0) return;

    const nextSpec: Omit<BoardSpec, "id"> = {
      name: modName.trim() || "Custom Board",
      subtitle: modSubtitle.trim() || undefined,
      kind: "module",
      visual: modVisual,
      voltage: modVoltage.trim() || undefined,
      pins: {
        left: left.length > 0 ? left : undefined,
        right: right.length > 0 ? right : undefined,
      },
    };

    if (saveCustomToLibrary) {
      onSaveSpecToLibrary(nextSpec, nextSpec.name);
    }
    onAddPart(nextSpec);
    onClose();
  };

  const handleExportLibrary = () => {
    const blob = new Blob([JSON.stringify({ version: 1, items: userLibrary }, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jumperbench-my-library.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportLibFile = (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onImportLibraryJson(reader.result);
      }
      input.value = "";
    };
    reader.readAsText(file);
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredTemplates = q
    ? allTemplates.filter(
        (t) =>
          t.label.toLowerCase().includes(q) ||
          t.shortDesc.toLowerCase().includes(q) ||
          (t.spec.kind ?? "").toLowerCase().includes(q),
      )
    : allTemplates.filter((t) => t.category === tab);

  const filteredLibrary = q
    ? userLibrary.filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          (item.description ?? "").toLowerCase().includes(q),
      )
    : userLibrary;

  return (
    <div
      class="jb-popover-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="jb-modal jb-modal-lg" role="dialog" aria-label="Add part or board to bench">
        <div class="jb-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
            <div class="jb-part-icon-box" style={{ width: "28px", height: "28px" }}>
              <IconPlus size={14} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "13.5px" }}>Part &amp; Board Catalog</div>
              <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                Insert components, reuse My Library boards, or define a custom pinout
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
            class={`jb-tab ${tab === "library" && !q ? "jb-tab-active" : ""}`}
            onClick={() => {
              setSearchQuery("");
              setTab("library");
            }}
          >
            <IconBookmark size={12} />
            <span>My Library</span>
            <span class="jb-tab-count">{userLibrary.length}</span>
          </button>
          <button
            type="button"
            class={`jb-tab ${tab === "passive" && !q ? "jb-tab-active" : ""}`}
            onClick={() => {
              setSearchQuery("");
              setTab("passive");
              const first = allTemplates.find((t) => t.category === "passive");
              if (first) selectTemplate(first);
            }}
          >
            <IconResistor size={12} />
            <span>Passives</span>
          </button>
          <button
            type="button"
            class={`jb-tab ${tab === "power" && !q ? "jb-tab-active" : ""}`}
            onClick={() => {
              setSearchQuery("");
              setTab("power");
              const first = allTemplates.find((t) => t.category === "power");
              if (first) selectTemplate(first);
            }}
          >
            <IconBattery size={12} />
            <span>Power</span>
          </button>
          <button
            type="button"
            class={`jb-tab ${tab === "active" && !q ? "jb-tab-active" : ""}`}
            onClick={() => {
              setSearchQuery("");
              setTab("active");
              const first = allTemplates.find((t) => t.category === "active");
              if (first) selectTemplate(first);
            }}
          >
            <IconTransistor size={12} />
            <span>Active</span>
          </button>
          <button
            type="button"
            class={`jb-tab ${tab === "board" && !q ? "jb-tab-active" : ""}`}
            onClick={() => {
              setSearchQuery("");
              setTab("board");
              const first = allTemplates.find((t) => t.category === "board");
              if (first) selectTemplate(first);
            }}
          >
            <IconCpu size={12} />
            <span>Boards</span>
          </button>
          <button
            type="button"
            class={`jb-tab ${tab === "custom" && !q ? "jb-tab-active" : ""}`}
            onClick={() => {
              setSearchQuery("");
              setTab("custom");
            }}
          >
            <IconBox size={12} />
            <span>Custom</span>
          </button>
        </div>

        {tab !== "custom" && (
          <div style={{ padding: "10px 16px 0 16px" }}>
            <div class="jb-search-box">
              <IconSearch size={13} />
              <input
                type="text"
                class="jb-search-input"
                value={searchQuery}
                placeholder="Filter parts & boards (e.g. resistor, ESP32, XIAO, MOSFET, 9V)..."
                onInput={(e) => setSearchQuery((e.target as HTMLInputElement).value)}
              />
            </div>
          </div>
        )}

        <div class="jb-modal-body">
          {tab === "library" && !q ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "11.5px", color: "var(--jb-text-subtle)" }}>
                  Saved boards persist across diagrams and are exposed to AI tools.
                </span>
                <div style={{ display: "flex", gap: "6px" }}>
                  <input
                    ref={libFileRef}
                    type="file"
                    accept=".json,application/json"
                    style={{ display: "none" }}
                    onChange={handleImportLibFile}
                  />
                  <button
                    type="button"
                    class="jb-btn jb-btn-sm"
                    onClick={() => libFileRef.current?.click()}
                    title="Import saved library JSON"
                  >
                    <IconUpload size={12} />
                    <span>Import</span>
                  </button>
                  <button
                    type="button"
                    class="jb-btn jb-btn-sm"
                    disabled={userLibrary.length === 0}
                    onClick={handleExportLibrary}
                    title="Export My Library as JSON"
                  >
                    <IconDownload size={12} />
                    <span>Export</span>
                  </button>
                </div>
              </div>

              {filteredLibrary.length === 0 ? (
                <div class="jb-library-empty">
                  <IconBookmark size={20} />
                  <strong style={{ fontSize: "12.5px", color: "var(--jb-text)" }}>
                    My Library is empty
                  </strong>
                  <span style={{ fontSize: "11.5px", maxWidth: "360px" }}>
                    Create a board under <strong>Custom</strong> or click <strong>✎ → Save to Library</strong> on any board to reuse it here.
                  </span>
                  <button
                    type="button"
                    class="jb-btn jb-btn-primary jb-btn-sm"
                    style={{ marginTop: "4px" }}
                    onClick={() => setTab("custom")}
                  >
                    <IconPlus size={13} />
                    <span>Create Custom Board</span>
                  </button>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "260px", overflowY: "auto" }}>
                  {filteredLibrary.map((item) => (
                    <div key={item.id} class="jb-library-row">
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                        <div class="jb-part-icon-box">
                          <PartKindIcon kind={item.spec.kind} size={15} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 650, fontSize: "12.5px" }}>{item.label}</div>
                          <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                            {item.description ?? item.spec.kind ?? "Custom board"}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
                        <button
                          type="button"
                          class="jb-btn jb-btn-primary jb-btn-sm"
                          onClick={() => {
                            onAddPart(item.spec);
                            onClose();
                          }}
                        >
                          <IconPlus size={13} />
                          <span>Add</span>
                        </button>
                        <button
                          type="button"
                          class="jb-btn jb-btn-ghost jb-btn-icon-sm"
                          onClick={() => onDeleteLibraryItem(item.id)}
                          title={`Delete "${item.label}" from My Library`}
                          aria-label={`Delete ${item.label}`}
                        >
                          <IconTrash size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : tab !== "custom" || q ? (
            <>
              <div class="jb-template-grid">
                {filteredTemplates.map((tpl) => {
                  const active = selected.templateId === tpl.templateId;
                  return (
                    <button
                      key={tpl.templateId}
                      type="button"
                      class={`jb-template-card ${active ? "jb-template-card-active" : ""}`}
                      onClick={() => selectTemplate(tpl)}
                    >
                      <div class="jb-part-icon-box">
                        <PartKindIcon kind={tpl.spec.kind} size={16} />
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 650, fontSize: "12px" }}>{tpl.label}</div>
                        <div
                          style={{
                            fontSize: "10.5px",
                            color: "var(--jb-text-subtle)",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {tpl.shortDesc}
                        </div>
                      </div>
                    </button>
                  );
                })}
                {filteredTemplates.length === 0 && (
                  <div style={{ gridColumn: "1 / -1", padding: "18px", textAlign: "center", color: "var(--jb-text-subtle)", fontSize: "12px" }}>
                    No parts match "{searchQuery}"
                  </div>
                )}
              </div>

              <div class="jb-field-row">
                <div class="jb-field">
                  <label class="jb-label">Part Name</label>
                  <input
                    type="text"
                    class="jb-input"
                    value={customName}
                    onInput={(e) => setCustomName((e.target as HTMLInputElement).value)}
                  />
                </div>
                <div class="jb-field">
                  <label class="jb-label">Value / Rating</label>
                  <input
                    type="text"
                    class="jb-input"
                    value={customValue}
                    placeholder="e.g. 220Ω, 10kΩ, Blue, 100µF, 9V"
                    onInput={(e) => setCustomValue((e.target as HTMLInputElement).value)}
                  />
                </div>
              </div>
            </>
          ) : (
            <form id="jb-custom-board-form" onSubmit={handleAddCustomModule} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div class="jb-field-row">
                <div class="jb-field">
                  <label class="jb-label">Board / Module Name</label>
                  <input
                    type="text"
                    class="jb-input"
                    value={modName}
                    onInput={(e) => setModName((e.target as HTMLInputElement).value)}
                    required
                  />
                </div>
                <div class="jb-field">
                  <label class="jb-label">Subtitle (Optional)</label>
                  <input
                    type="text"
                    class="jb-input"
                    value={modSubtitle}
                    placeholder="e.g. Motor Driver, LoRa SX1278"
                    onInput={(e) => setModSubtitle((e.target as HTMLInputElement).value)}
                  />
                </div>
              </div>

              <div class="jb-field-row">
                <div class="jb-field">
                  <label class="jb-label">Physical Silhouette</label>
                  <ThemedSelect
                    value={modVisual}
                    options={silhouetteOptions}
                    onChange={(v) => setModVisual(v as BoardVisual)}
                    ariaLabel="Physical Silhouette"
                  />
                </div>
                <div class="jb-field">
                  <label class="jb-label">Voltage Rating</label>
                  <input
                    type="text"
                    class="jb-input"
                    value={modVoltage}
                    placeholder="e.g. 3.3V, 5V, 3.3V-5V"
                    onInput={(e) => setModVoltage((e.target as HTMLInputElement).value)}
                  />
                </div>
              </div>

              <div class="jb-field">
                <label class="jb-label">Left-Side Pins (comma-separated)</label>
                <input
                  type="text"
                  class="jb-input"
                  value={leftPinsCsv}
                  onInput={(e) => setLeftPinsCsv((e.target as HTMLInputElement).value)}
                  placeholder="VCC, GND, SDA, SCL"
                />
              </div>

              <div class="jb-field">
                <label class="jb-label">Right-Side Pins (comma-separated, optional)</label>
                <input
                  type="text"
                  class="jb-input"
                  value={rightPinsCsv}
                  onInput={(e) => setRightPinsCsv((e.target as HTMLInputElement).value)}
                  placeholder="OUT, INT, TX, RX"
                />
              </div>
            </form>
          )}
        </div>

        {(tab !== "library" || q) && (
          <div class="jb-modal-footer">
            {tab === "custom" && !q ? (
              <>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "7px", cursor: "pointer", fontSize: "12px", fontWeight: 550 }}>
                  <input
                    type="checkbox"
                    class="jb-checkbox"
                    checked={saveCustomToLibrary}
                    onChange={(e) => setSaveCustomToLibrary((e.target as HTMLInputElement).checked)}
                  />
                  <span>Also save to My Library</span>
                </label>
                <button type="submit" form="jb-custom-board-form" class="jb-btn jb-btn-primary">
                  <IconPlus size={14} />
                  <span>Add Custom Board</span>
                </button>
              </>
            ) : (
              <>
                <span style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                  Selected: <strong style={{ color: "var(--jb-text)" }}>{selected.label}</strong>
                </span>
                <button type="button" class="jb-btn jb-btn-primary" onClick={handleAddTemplate}>
                  <IconPlus size={14} />
                  <span>Add {customName || selected.label}</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
