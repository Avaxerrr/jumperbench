import { useEffect, useRef, useState } from "preact/hooks";
import type { ComputedDiagram, SimulationResult, ThemeMode } from "@jumperbench/core";
import type { BenchLens } from "../state/useBenchLenses.js";
import type { UiPalette } from "../state/useDiagramState.js";
import { formatPowerWatts } from "./powerPresentation.js";
import {
  IconAlertTriangle,
  IconCheck,
  IconChevronDown,
  IconCpu,
  IconBox,
  IconDownload,
  IconFileCode,
  IconImage,
  IconInfo,
  IconLocate,
  IconLayers,
  IconLogoMark,
  IconMoon,
  IconPencil,
  IconPlay,
  IconShield,
  IconSliders,
  IconSparkles,
  IconSun,
  IconUpload,
  IconWrench,
  IconZap,
} from "./Icons.js";

interface TopBarProps {
  onOpenAssembly?: () => void;
  onOpenDeviceFirmware?: () => void;
  savedCircuitCount?: number;
  onOpenSavedCircuits?: () => void;
  computed: ComputedDiagram;
  theme: ThemeMode;
  palette: UiPalette;
  lens: BenchLens;
  simPowered: boolean;
  simulation: SimulationResult | null;
  probeMode: boolean;
  traceMode: boolean;
  wiredCount: number;
  checklistOpen: boolean;
  sidebarTab: "primary" | "bom";
  allowUnsafeWiring: boolean;
  canUpdateContext: boolean;
  onChangeLens: (lens: BenchLens) => void;
  onToggleSimPower: () => void;
  onToggleProbeMode: () => void;
  onToggleTraceMode: () => void;
  onEditTitle: (nextTitle: string) => void;
  onChangePalette: (palette: UiPalette) => void;
  onToggleTheme: () => void;
  onToggleAllowUnsafeWiring: () => void;
  onSelectSidebarTab: (tab: "primary" | "bom") => void;
  onToggleSafety: () => void;
  onExportSvg: () => void;
  onExportJson: () => void;
  onExportFirmware: () => void;
  onImportJson: (rawJson: string) => void;
  onSyncContext: () => void;
}

export function TopBar({
  onOpenDeviceFirmware, onOpenAssembly,
  savedCircuitCount, onOpenSavedCircuits,
  computed,
  theme,
  palette,
  lens,
  simPowered,
  simulation,
  probeMode,
  traceMode,
  wiredCount,
  checklistOpen,
  sidebarTab,
  allowUnsafeWiring,
  canUpdateContext,
  onChangeLens,
  onToggleSimPower,
  onToggleProbeMode,
  onToggleTraceMode,
  onEditTitle,
  onChangePalette,
  onToggleTheme,
  onToggleAllowUnsafeWiring,
  onSelectSidebarTab,
  onToggleSafety,
  onExportSvg,
  onExportJson,
  onExportFirmware,
  onImportJson,
  onSyncContext,
}: TopBarProps) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(computed.diagram.title);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileMenuRef = useRef<HTMLDivElement | null>(null);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);

  const totalWires = computed.wires.length;
  const errorCount = computed.issues.filter((i) => i.severity === "error").length;
  const warnCount = computed.issues.filter((i) => i.severity === "warning").length;

  useEffect(() => {
    if (!fileMenuOpen && !themeMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (fileMenuOpen && fileMenuRef.current && !fileMenuRef.current.contains(target)) {
        setFileMenuOpen(false);
      }
      if (themeMenuOpen && themeMenuRef.current && !themeMenuRef.current.contains(target)) {
        setThemeMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFileMenuOpen(false);
        setThemeMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [fileMenuOpen, themeMenuOpen]);

  const commitTitle = () => {
    setEditingTitle(false);
    if (draftTitle.trim() && draftTitle.trim() !== computed.diagram.title) {
      onEditTitle(draftTitle.trim());
    }
  };

  const handleFileChange = (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") onImportJson(reader.result);
      input.value = "";
    };
    reader.readAsText(file);
  };

  const palettes: Array<{ id: UiPalette; label: string; dot: string }> = [
    { id: "eda", label: "EDA Charcoal", dot: "#F59E0B" },
    { id: "mono", label: "Monochrome Studio", dot: theme === "dark" ? "#FAFAFA" : "#09090B" },
    { id: "warm", label: "Warm Workbench", dot: "#10B981" },
  ];

  const livePowerText = simulation && simPowered
    ? simulation.shortCircuit
      ? "SHORT!"
      : simulation.converged === false ? "DC not converged"
      : simulation.powerValidity?.valid === false || simulation.profileValidity?.valid === false ? "DC outside model"
      : simulation.totalInputPowerMw !== undefined ? `${formatPowerWatts(simulation.totalInputPowerMw)} DC ${simulation.powerValidity?.estimated ? "estimated" : "modeled"}`
      : `${simulation.totalCurrentMa.toFixed(1)} mA DC modeled`
    : null;

  return (
    <header class="jb-topbar">
      {/* Left: Brand + Single-Line Editable Title + Conditional Safety Badge */}
      <div class="jb-topbar-left">
        <div class="jb-logo" title="JumperBench Interactive Wiring Workbench">
          <IconLogoMark size={26} />
        </div>
        <div class="jb-title-wrap">
          {editingTitle ? (
            <input
              type="text"
              class="jb-inline-input"
              value={draftTitle}
              autoFocus
              aria-label="Edit bench title"
              onInput={(e) => setDraftTitle((e.target as HTMLInputElement).value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitTitle();
                if (e.key === "Escape") {
                  setDraftTitle(computed.diagram.title);
                  setEditingTitle(false);
                }
              }}
            />
          ) : (
            <button
              type="button"
              class="jb-title-btn"
              title={
                computed.diagram.description
                  ? `${computed.diagram.title} — ${computed.diagram.description} (Click to rename)`
                  : `${computed.diagram.title} (Click to rename)`
              }
              onClick={() => {
                setDraftTitle(computed.diagram.title);
                setEditingTitle(true);
              }}
            >
              <span class="jb-title">{computed.diagram.title}</span>
              <span class="jb-edit-hint">
                <IconPencil size={11} />
              </span>
            </button>
          )}
        </div>

        {errorCount > 0 && (
          <button
            type="button"
            class="jb-pill jb-pill-danger"
            onClick={onToggleSafety}
            title="Show critical power & wiring errors"
          >
            <IconAlertTriangle size={12} />
            <span>{errorCount}</span>
          </button>
        )}

        {errorCount === 0 && warnCount > 0 && (
          <button
            type="button"
            class="jb-pill jb-pill-warn"
            onClick={onToggleSafety}
            title="Show wiring warnings"
          >
            <IconAlertTriangle size={12} />
            <span>{warnCount}</span>
          </button>
        )}

        {lens !== "build" && !errorCount && !warnCount && computed.issues.length > 0 && (
          <button
            type="button"
            class="jb-pill jb-pill-info"
            onClick={onToggleSafety}
            title="Toggle wiring notes"
            aria-label="Toggle wiring notes"
          >
            <IconInfo size={12} />
            <span>{computed.issues.length}</span>
          </button>
        )}
      </div>

      {/* Center: Clean 2-Mode Switcher (Workbench | Build) + Live Bench Power & Tools */}
      <div class="jb-topbar-center" style={{ gap: "8px" }}>
        <div class="jb-lens-group" role="tablist" aria-label="Workspace mode">
          <button
            type="button"
            role="tab"
            aria-selected={lens === "workbench"}
            class={`jb-lens-btn ${lens === "workbench" ? "jb-lens-btn-active" : ""}`}
            onClick={() => onChangeLens("workbench")}
            title="Design, wire, edit values, and power-test your circuit live"
          >
            <IconWrench size={12} />
            <span>Workbench</span>
          </button>
          <button
            type="button"
            role="tab"
            data-guide="build" aria-selected={lens === "build"}
            class={`jb-lens-btn ${lens === "build" ? "jb-lens-btn-active" : ""}`}
            onClick={() => onChangeLens("build")}
            title="Step-by-step physical desk wiring guide (Space to advance)"
          >
            <IconPlay size={12} />
            <span>Build</span>
          </button>
        </div>

        {onOpenAssembly && <button type="button" class="jb-btn jb-btn-ghost jb-open-assembly"
          data-guide="layout" aria-label="3D perfboard" title="Preview parts and enclosure fit in 3D" onClick={onOpenAssembly}>
          <IconBox size={15} /> 3D
        </button>}

        {lens === "workbench" && (
          <>
            <div class="jb-divider-v" />

            {/* Live Bench Power Switch */}
            <button
              type="button"
              class={`jb-sim-power-btn ${simPowered ? "jb-sim-power-on" : ""}`}
              data-guide="power" onClick={onToggleSimPower}
              title={
                simPowered
                  ? "Turn bench power OFF (stop live DC simulation)"
                  : "Turn bench power ON (live DC voltage, current & LED simulation while editing)"
              }
            >
              <span class="jb-sim-power-dot" />
              <span>{simPowered ? "Power ON" : "Power OFF"}</span>
              {livePowerText && (
                <span
                  class={`jb-topbar-ma-chip ${simulation?.shortCircuit ? "jb-topbar-ma-danger" : ""}`}
                  title="Steady-state DC modeled input power. Unsupported behavior is excluded; see Power Summary for planning coverage. This is not a physical measurement."
                >
                  {livePowerText}
                </span>
              )}
            </button>

            {/* Bench Diagnostic Tool Toggles */}
            <div class="jb-lens-group" style={{ padding: "2px" }} role="group" aria-label="Bench diagnostic tools">
              <button
                type="button"
                class={`jb-lens-btn ${probeMode ? "jb-lens-btn-active jb-lens-btn-sim" : ""}`}
                style={{ padding: "3px 8px", fontSize: "11.5px" }}
                onClick={onToggleProbeMode}
                title="2-Probe Multimeter: click Red (+) then Black (−) pin to measure DC Voltage (Power ON) or Continuity Beep (Power OFF)"
              >
                <IconLocate size={12} />
                <span>Meter</span>
              </button>
              <button
                type="button"
                class={`jb-lens-btn ${traceMode ? "jb-lens-btn-active jb-lens-btn-trace" : ""}`}
                style={{ padding: "3px 8px", fontSize: "11.5px" }}
                onClick={onToggleTraceMode}
                title="Trace Net: press T over a pin or right-click for connection options"
              >
                <IconZap size={12} />
                <span>Trace</span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Right: File Menu + Compact Appearance Menu + Sidebar Switch */}
      <div class="jb-topbar-right">
        {onOpenDeviceFirmware && <button type="button" class="jb-btn jb-btn-ghost" aria-label="Connect board" title="Connect a physical board and use its project controls" onClick={onOpenDeviceFirmware}><IconCpu size={16} /></button>}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: "none" }}
          onChange={handleFileChange}
        />

        <div class="jb-menu-wrap" ref={fileMenuRef}>
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-sm"
            onClick={() => {
              setThemeMenuOpen(false);
              setFileMenuOpen((v) => !v);
            }}
            data-guide="file" aria-expanded={fileMenuOpen}
            title="Saved circuits, import and export"
          >
            <IconDownload size={13} />
            <span>File</span>
            <IconChevronDown size={11} />
          </button>
          {fileMenuOpen && (
            <div class="jb-menu-popover" role="menu">
              {onOpenSavedCircuits && <>
                <button type="button" class="jb-menu-item" role="menuitem" onClick={() => { setFileMenuOpen(false); onOpenSavedCircuits(); }}>
                  <IconLayers size={14} /><span>Saved Circuits{savedCircuitCount !== undefined ? ` · ${savedCircuitCount}` : ""}</span>
                </button>
                <div class="jb-menu-sep" />
              </>}
              <button
                type="button"
                class="jb-menu-item"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  fileInputRef.current?.click();
                }}
              >
                <IconUpload size={14} />
                <span>Open Circuit (.json)...</span>
              </button>
              <button
                type="button"
                class="jb-menu-item"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  onExportJson();
                }}
              >
                <IconFileCode size={14} />
                <span>Save Circuit (.json)</span>
              </button>
              <button
                type="button"
                class="jb-menu-item"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  onExportSvg();
                }}
              >
                <IconImage size={14} />
                <span>Export Image (.svg)</span>
              </button>
              <div class="jb-menu-sep" />
              <button
                type="button"
                class="jb-menu-item"
                role="menuitem"
                onClick={() => {
                  setFileMenuOpen(false);
                  onExportFirmware();
                }}
              >
                <IconCpu size={14} />
                <span>Export Pin Map (Code)...</span>
              </button>
              {onOpenDeviceFirmware && <button type="button" class="jb-menu-item" role="menuitem" onClick={() => { setFileMenuOpen(false); onOpenDeviceFirmware(); }}>
                <IconCpu size={14} /><span>Board…</span>
              </button>}
              {canUpdateContext && (
                <>
                  <div class="jb-menu-sep" />
                  <button
                    type="button"
                    class="jb-menu-item"
                    role="menuitem"
                    onClick={() => {
                      setFileMenuOpen(false);
                      onSyncContext();
                    }}
                  >
                    <IconSparkles size={14} />
                    <span>Sync Bench State to AI</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Compact Appearance & Theme Preview Popover */}
        <div class="jb-menu-wrap" ref={themeMenuRef}>
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-icon"
            onClick={() => {
              setFileMenuOpen(false);
              setThemeMenuOpen((v) => !v);
            }}
            aria-expanded={themeMenuOpen}
            title="Appearance & theme presets"
            aria-label="Appearance and theme presets"
          >
            {theme === "light" ? <IconSun size={15} /> : <IconMoon size={15} />}
          </button>
          {themeMenuOpen && (
            <div class="jb-menu-popover" style={{ minWidth: "184px" }} role="menu">
              <div class="jb-select-group-label">Mode</div>
              <button
                type="button"
                class="jb-menu-item"
                role="menuitem"
                onClick={() => {
                  onToggleTheme();
                }}
              >
                {theme === "light" ? <IconMoon size={13} /> : <IconSun size={13} />}
                <span>Switch to {theme === "light" ? "Dark" : "Light"} Mode</span>
              </button>
              <div class="jb-menu-sep" />
              <div class="jb-select-group-label">Palette Preview</div>
              {palettes.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  class="jb-menu-item"
                  role="menuitem"
                  style={{
                    justifyContent: "space-between",
                    background: palette === p.id ? "var(--jb-accent-soft)" : undefined,
                    color: palette === p.id ? "var(--jb-accent-text)" : undefined,
                  }}
                  onClick={() => onChangePalette(p.id)}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                    <span class="jb-palette-swatch" style={{ backgroundColor: p.dot }} />
                    <span>{p.label}</span>
                  </span>
                  {palette === p.id && <IconCheck size={12} />}
                </button>
              ))}
              <div class="jb-menu-sep" />
              <div class="jb-select-group-label">Wire Guardrails</div>
              <button
                type="button"
                class="jb-menu-item"
                role="menuitemcheckbox"
                aria-checked={!allowUnsafeWiring}
                style={{ justifyContent: "space-between" }}
                onClick={onToggleAllowUnsafeWiring}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: "7px" }}>
                  <IconShield
                    size={13}
                    style={{ color: allowUnsafeWiring ? "var(--jb-warn-text)" : "var(--jb-success)" }}
                  />
                  <span>{allowUnsafeWiring ? "Allow unsafe wiring" : "Block short circuits"}</span>
                </span>
                {!allowUnsafeWiring && <IconCheck size={12} />}
              </button>
            </div>
          )}
        </div>

        <div class="jb-divider-v" />

        {/* Adaptive 2-Tab Sidebar Switch */}
        <div class="jb-lens-group" style={{ padding: "2px" }} role="group" aria-label="Sidebar panel">
          <button
            type="button"
            class={`jb-lens-btn ${checklistOpen && sidebarTab === "primary" ? "jb-lens-btn-active" : ""}`}
            style={{ padding: "3px 8px", fontSize: "11.5px" }}
            data-guide={lens === "workbench" ? "inspect" : undefined}
            onClick={() => onSelectSidebarTab("primary")}
            title={
              lens === "build"
                ? "Toggle physical wiring checklist"
                : "Toggle live Inspector & Power Budget"
            }
          >
            {lens === "build" ? (
              <>
                <IconCheck
                  size={12}
                  style={{
                    color:
                      wiredCount === totalWires && totalWires > 0 ? "var(--jb-success)" : undefined,
                  }}
                />
                <span>
                  Checklist {wiredCount}/{totalWires}
                </span>
              </>
            ) : (
              <>
                <IconSliders size={12} />
                <span>Inspector</span>
              </>
            )}
          </button>
          <button
            type="button"
            class={`jb-lens-btn ${checklistOpen && sidebarTab === "bom" ? "jb-lens-btn-active" : ""}`}
            style={{ padding: "3px 8px", fontSize: "11.5px" }}
            onClick={() => onSelectSidebarTab("bom")}
            title="Toggle Parts & Jumper Wires list"
          >
            <IconCpu size={12} />
            <span>Parts {computed.boards.length}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
