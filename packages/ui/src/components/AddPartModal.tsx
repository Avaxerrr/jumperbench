import { useDialogKeyboard } from "./useDialogKeyboard.js";
import { useRef, useState } from "preact/hooks";
import type {
  BoardSpec,
  BoardVisual,
  ComponentTemplate,
  PartCategory,
  SavedLibraryItem,
  PowerProfile,
} from "@jumperbench/core";
import {
  getAllComponentTemplates,
  getCatalogReference,
  groupCatalogTemplates,
  getCatalogOptions,
  getCatalogVariantLabel,
  getCatalogVariantDetails,
  configureCatalogPart,
  searchComponentTemplates,
  getBoardSilhouetteOptions,
  PART_CATEGORIES,
  resolvePartCategory,
  getPartPowerSupport,
} from "@jumperbench/core";
import {
  IconBookmark,
  IconDownload,
  IconPlus,
  IconSearch,
  IconTrash,
  IconUpload,
  IconX,
  PartKindIcon,
  PartCategoryIcon,
} from "./Icons.js";
import { CatalogChoices, CatalogOptionField, type CatalogValues } from "./CatalogChoices.js";
import { ThemedSelect } from "./FormControls.js";
import { PartIconPicker } from "./PartIconPicker.js";
import { PowerProfileEditor } from "./PowerProfileEditor.js";
import { PowerSupportBadge } from "./PowerSupportBadge.js";
import { handleLocalFormKeyDown, submitLocalForm } from "./localForm.js";

interface AddPartModalProps {
  userLibrary: SavedLibraryItem[];
  onAddPart: (board: Omit<BoardSpec, "id">) => void;
  onSaveSpecToLibrary: (board: Omit<BoardSpec, "id">, label?: string) => void;
  onDeleteLibraryItem: (id: string) => void;
  onImportLibraryJson: (rawJson: string) => boolean;
  onClose: () => void;
}

type CategoryTab = "library" | PartCategory | "custom";


export function AddPartModal({
  userLibrary,
  onAddPart,
  onSaveSpecToLibrary,
  onDeleteLibraryItem,
  onImportLibraryJson,
  onClose,
}: AddPartModalProps) {
  const dialog = useDialogKeyboard(onClose, '[aria-label="Search components"]');
  const allTemplates = getAllComponentTemplates();
  const silhouetteOptions = getBoardSilhouetteOptions();
  const activeCategories = PART_CATEGORIES.filter((cat) =>
    allTemplates.some((t) => resolvePartCategory(t.category, t.spec.kind) === cat.id),
  );
  const [tab, setTab] = useState<CategoryTab>(
    userLibrary.length > 0 ? "library" : (activeCategories[0]?.id ?? "mcu"),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [powerFilter, setPowerFilter] = useState("all");
  const [selected, setSelected] = useState<ComponentTemplate>(
    allTemplates.find((t) => resolvePartCategory(t.category, t.spec.kind) === (activeCategories[0]?.id ?? "mcu")) ??
      allTemplates[0]!,
  );
  const [customName, setCustomName] = useState<string>();
  const [customValue, setCustomValue] = useState(selected.defaultValue ?? selected.spec.value ?? "");

  const [overrides, setOverrides] = useState<CatalogValues>({});
  const [libraryId, setLibraryId] = useState<string>();

  // Custom module builder fields
  const [modName, setModName] = useState("Custom Board");
  const [modSubtitle, setModSubtitle] = useState("");
  const [modVoltage, setModVoltage] = useState("3.3V");
  const [modVisual, setModVisual] = useState<BoardVisual>("breakout");
  const [modIconId, setModIconId] = useState<string | undefined>();
  const [leftPinsCsv, setLeftPinsCsv] = useState("VCC, GND, SDA, SCL");
  const [rightPinsCsv, setRightPinsCsv] = useState("");
  const [saveCustomToLibrary, setSaveCustomToLibrary] = useState(true);
  const [modPowerProfile, setModPowerProfile] = useState<PowerProfile | undefined>();
  const [modPowerProfileValid, setModPowerProfileValid] = useState(true);

  const libFileRef = useRef<HTMLInputElement | null>(null);

  const selectTemplate = (tpl: ComponentTemplate, preset = false) => {
    setLibraryId(undefined);
    if (!preset && selected.templateId === tpl.templateId) return;
    setSelected(tpl);
    if (!preset) setCustomName(undefined);
    setCustomValue(tpl.defaultValue ?? tpl.spec.value ?? "");
    if (!preset) return setOverrides({});
    // Changing the main preset should preserve unrelated edits such as wattage or LED diameter.
    const next = getCatalogOptions(tpl);
    const baseline = getCatalogOptions(selectedCard?.variants.find(t => t.templateId !== tpl.templateId) ?? selected);
    const changed = new Set(next.filter((opt, i) =>
      opt.value !== baseline[i]?.value || opt.value !== options[i]?.value).map(opt => opt.key));
    if (next[0]?.type === "color" && overrides.color !== undefined) changed.add("forwardVoltageV");
    setOverrides(Object.fromEntries(Object.entries(overrides).filter(([key]) => !changed.has(key))));
  };

  const add = (spec: Omit<BoardSpec, "id">) => {
    onAddPart(spec);
    onClose();
  };

  const handleAddCustomModule = (e: Event) => {
    e.preventDefault();
    if (!modPowerProfileValid) return;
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
      iconId: modIconId,
      visual: modVisual,
      voltage: modVoltage.trim() || undefined,
      ...(modPowerProfile ? { powerProfile: modPowerProfile } : {}),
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
  const templateMatches = q
    ? searchComponentTemplates(q)
    : allTemplates.filter((t) => resolvePartCategory(t.category, t.spec.kind) === tab);
  const matchesPower = (spec: Omit<BoardSpec, "id">) => powerFilter === "all" || getPartPowerSupport(spec).status === powerFilter;
  const filteredTemplates = templateMatches.filter(t => matchesPower(t.spec));
  const cards = groupCatalogTemplates(filteredTemplates);
  const visibleLibrary = userLibrary.filter(item => matchesPower(item.spec) && (!q ||
    q.split(/\s+/).every(term => [item.label, item.description, item.spec.name, item.spec.kind, item.spec.value]
      .some(value => value?.toLowerCase().includes(term)))));
  const saved = q ? visibleLibrary.find(item => item.id === libraryId) : undefined;
  const selectedCard = !saved && matchesPower(selected.spec) ? cards.find(card => card.variants.some(t => t.templateId === selected.templateId)) : undefined;
  const selectedIsVisible = !!selectedCard;
  const selectedSource = selectedIsVisible ? getCatalogReference(selected) : undefined;
  const options = selectedCard?.family ? getCatalogOptions(selected) : [];
  let configured: Omit<BoardSpec, "id"> | undefined;
  let error = "";
  if (selectedIsVisible) {
    try {
      const part = configureCatalogPart(selected, overrides);
      configured = {
        ...part,
        name: customName?.trim() || part.name || selected.label,
        ...(!selectedCard?.family && customValue.trim() ? { value: customValue.trim() } : {}),
      };
    } catch (e) {
      error = e instanceof Error ? e.message : "Check the part settings.";
    }
  }
  const readyPart = saved ? saved.spec : configured;
  const addLabel = saved ? saved.label : configured?.name ?? selectedCard?.label ?? "Part";
  const selectedLabel = selectedCard?.family && configured
    ? [selectedCard.label, getCatalogVariantLabel({ ...selected, spec: configured })].join(" · ")
    : selected.label;
  const changeSearch = (value: string) => {
    setSearchQuery(value);
    setLibraryId(undefined);
    // A new search can select a different preset of the same family.
    if (value.trim()) {
      const first = groupCatalogTemplates(searchComponentTemplates(value).filter(t => matchesPower(t.spec)))[0];
      if (first) selectTemplate(first.template);
    }
  };

  return (
    <div
      class="jb-popover-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="jb-modal jb-modal-lg jb-catalog-modal" role="dialog" ref={dialog} tabIndex={-1} aria-modal="true" aria-label="Add part or board to bench">
        <div class="jb-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
            <div class="jb-part-icon-box" style={{ width: "28px", height: "28px" }}>
              <IconPlus size={14} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "13.5px" }}>Part &amp; Board Catalog</div>
              <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                Click to select a part or double-click to add it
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

        <div class="jb-modal-tabbar" role="group" aria-label="Component categories">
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
          {activeCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              class={`jb-tab ${tab === cat.id && !q ? "jb-tab-active" : ""}`}
              title={cat.description}
              onClick={() => {
                setSearchQuery("");
                setTab(cat.id);
                const first = groupCatalogTemplates(allTemplates.filter(
                  t => resolvePartCategory(t.category, t.spec.kind) === cat.id && matchesPower(t.spec),
                ))[0];
                if (first) selectTemplate(first.template);
              }}
            >
              <PartCategoryIcon category={cat.id} />
              <span>{cat.label}</span>
            </button>
          ))}
          <button
            type="button"
            class={`jb-tab ${tab === "custom" && !q ? "jb-tab-active" : ""}`}
            onClick={() => {
              setSearchQuery("");
              setTab("custom");
            }}
          >
            <PartKindIcon kind="module" size={12} />
            <span>Custom</span>
          </button>
        </div>

        {tab !== "custom" && (
          <div style={{ padding: "10px 16px 0 16px" }}>
            <div class="jb-search-box">
              <IconSearch size={13} />
              <input
                type="text"
                class="jb-search-input" aria-label="Search components"
                value={searchQuery}
                placeholder="Filter parts & boards (e.g. resistor, ESP32, XIAO, MOSFET, 9V)..."
                onInput={(e) => changeSearch(e.currentTarget.value)}
              />
            </div>
            <label class="jb-catalog-power-filter"><span>Power support</span><select class="jb-input" aria-label="Power support filter" value={powerFilter}
              onChange={event => setPowerFilter(event.currentTarget.value)}>
              <option value="all">All support levels</option><option value="modeled">DC modeled</option><option value="estimated">Estimated</option>
              <option value="reference">Wiring reference</option><option value="unknown">Power unknown</option>
            </select></label>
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

              {visibleLibrary.length === 0 ? (
                <div class="jb-library-empty">
                  <IconBookmark size={20} />
                  <strong style={{ fontSize: "12.5px", color: "var(--jb-text)" }}>
                    {userLibrary.length === 0 ? "My Library is empty" : "No saved boards match this power support filter"}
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
                  {visibleLibrary.map((item) => (
                    <div key={item.id} class="jb-library-row" title="Double-click to add"
                      onDblClick={event => {
                        if ((event.target as Element).closest("button")) return;
                        onAddPart(item.spec);
                        onClose();
                      }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                        <div class="jb-part-icon-box">
                          <PartKindIcon kind={item.spec.kind} part={item.spec} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 650, fontSize: "12.5px" }}>{item.label}</div>
                          <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                            {item.description ?? item.spec.kind ?? "Custom board"}
                          </div>
                          <span class="jb-part-origin">Custom</span><PowerSupportBadge part={item.spec} />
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
                {q && visibleLibrary.map(item => <button key={"lib:" + item.id} type="button"
                  class={`jb-template-card ${item === saved ? "jb-template-card-active" : ""}`}
                  aria-pressed={item === saved}
                  onClick={() => setLibraryId(item.id)}
                  onDblClick={() => add(item.spec)}>
                  <div class="jb-part-icon-box"><PartKindIcon kind={item.spec.kind} part={item.spec} /></div>
                  <div style={{ minWidth: 0 }}>
                    <div class="jb-template-title">{item.label}</div>
                    <div class="jb-template-description">{item.description ?? item.spec.kind}</div>
                    <span class="jb-part-origin">My Library</span><PowerSupportBadge part={item.spec} />
                  </div>
                </button>)}
                {cards.map(card => {
                  const active = card === selectedCard;
                  const tpl = active ? selected : card.template;
                  const source = getCatalogReference(tpl);
                  return (
                    <button
                      key={card.id}
                      data-catalog-id={card.id}
                      type="button"
                      class={`jb-template-card ${active ? "jb-template-card-active" : ""}`}
                      aria-pressed={active}
                      title="Click to select or double-click to add"
                      onClick={() => selectTemplate(tpl)}
                      onDblClick={() => {
                        const part = active ? configured : configureCatalogPart(tpl);
                        if (part) add(part);
                      }}
                    >
                      <div class="jb-part-icon-box">
                        <PartKindIcon kind={tpl.spec.kind} part={tpl.spec} />
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div class="jb-template-title">{card.label}
                          {card.family && <span class="jb-family-count">
                            {getCatalogOptions(tpl).find(o => o.type === "color")?.options?.length ?? card.variants.length} presets
                          </span>}
                        </div>
                        <div class="jb-template-description" title={tpl.shortDesc}>
                          {card.family ? getCatalogVariantLabel(active && configured ? { ...tpl, spec: configured } : tpl) + " · " : ""}
                          {card.family ? getCatalogVariantDetails(tpl) : tpl.shortDesc}
                        </div>
                        <span class="jb-part-origin" title={source?.datasheetUrl}>{source?.manufacturer ?? "Generic"}</span>
                        <PowerSupportBadge part={tpl.spec} />
                      </div>
                    </button>
                  );
                })}
                {!cards.length && !(q && visibleLibrary.length) && (
                  <div style={{ gridColumn: "1 / -1", padding: "18px", textAlign: "center", color: "var(--jb-text-subtle)", fontSize: "12px" }}>
                    {q ? `No parts match "${searchQuery}" with this power support filter.` : "No parts in this category match this power support filter."}
                  </div>
                )}
              </div>

              {selectedCard?.family && <CatalogChoices
                variants={selectedCard.variants.filter(t => matchesPower(t.spec))}
                selected={selected} onSelect={t => selectTemplate(t, true)}
                values={overrides} onChange={setOverrides} />}
              {saved ? <span class="jb-field-hint">My Library · {saved.label}</span> :
                <div class={`jb-field-row ${selectedCard?.family ? "jb-catalog-fields" : ""}`}>
                  <label class="jb-field">
                    <span class="jb-label">Part Name</span>
                    <input class="jb-input" type="text" disabled={!selectedIsVisible}
                      value={selectedIsVisible ? customName ?? configured?.name ?? selected.spec.name ?? selected.label : ""}
                      onInput={e => setCustomName(e.currentTarget.value)} />
                  </label>
                  {selectedCard?.family ? options.filter(o => o.type !== "color").map(option =>
                    <CatalogOptionField key={option.key} option={option} value={overrides[option.key] ?? option.value}
                      onChange={value => setOverrides({ ...overrides, [option.key]: value })} />
                  ) : <label class="jb-field">
                    <span class="jb-label">Value / Rating</span>
                    <input class="jb-input" type="text" disabled={!selectedIsVisible}
                      value={selectedIsVisible ? customValue : ""}
                      placeholder="e.g. 220Ω, 10kΩ, Blue, 100µF, 9V"
                      onInput={e => setCustomValue(e.currentTarget.value)} />
                  </label>}
                </div>}
              {error && <span class="jb-catalog-error" role="alert">{error}</span>}
            </>
          ) : (
            <form id="jb-custom-board-form" onSubmit={handleAddCustomModule} onKeyDown={handleLocalFormKeyDown} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <PartIconPicker part={{ kind: "module", iconId: modIconId }} onChange={setModIconId} />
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
              <PowerProfileEditor pins={[...leftPinsCsv.split(","), ...rightPinsCsv.split(",")].map(id => id.trim()).filter(Boolean).map(id => ({ id }))}
                defaultVoltageV={parseFloat(modVoltage)} onDraftChange={(profile, valid) => { setModPowerProfile(profile); setModPowerProfileValid(valid); }} />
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
                <button type="button" form="jb-custom-board-form" data-local-submit class="jb-btn jb-btn-primary" disabled={!modPowerProfileValid}
                  onClick={event => submitLocalForm(event.currentTarget.form)}>
                  <IconPlus size={14} />
                  <span>Add Custom Board</span>
                </button>
              </>
            ) : (
              <>
                <span style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                  {saved ? "My Library" : selectedIsVisible ? <><strong style={{ color: "var(--jb-text)" }}>{selectedLabel}</strong>
                    {selectedSource?.datasheetUrl.startsWith("https://") && <> · <a href={selectedSource.datasheetUrl}
                      target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>Manufacturer reference</a></>}</>
                    : "Select a part or double-click to add"}
                </span>
                <button type="button" class="jb-btn jb-btn-primary" disabled={!readyPart} onClick={() => readyPart && add(readyPart)}>
                  <IconPlus size={14} />
                  <span>Add {addLabel}</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
