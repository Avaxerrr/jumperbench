import { useLayoutEffect, useState } from "preact/hooks";
import type { CanvasGroup, Point, SafetyIssue } from "@jumperbench/core";
import { rememberPart } from "./state/quickParts.js";
import { getBoardProfile, getComponentGuide, renderDiagramSvg, resolveWireColor } from "@jumperbench/core";
import { useConnectionSelection } from "./state/useConnectionSelection.js";
import { useDiagramState } from "./state/useDiagramState.js";
import { AssemblyViewer } from "./assembly/AssemblyViewer.js";
import { TopBar } from "./components/TopBar.js";
import { FilterTabs } from "./components/FilterTabs.js";
import { SafetyBanner } from "./components/SafetyBanner.js";
import { DiagramCanvas } from "./components/DiagramCanvas.js";
import { WireChecklist } from "./components/WireChecklist.js";
import { ColorPopover } from "./components/ColorPopover.js";
import { PinEditorModal } from "./components/PinEditorModal.js";
import { BoardInfoModal } from "./components/BoardInfoModal.js";
import { PartInfoModal } from "./components/PartInfoModal.js";
import { ShortcutsModal } from "./components/ShortcutsModal.js";
import { WorkbenchGuide, type GuideMode } from "./components/WorkbenchGuide.js";
import { DeviceFirmwareModal } from "./components/DeviceFirmwareModal.js";
import { FirmwareModal } from "./components/FirmwareModal.js";
import { AddPartModal } from "./components/AddPartModal.js";
import { BuildModeBar } from "./components/BuildModeBar.js";
import { SheetTabBar } from "./components/SheetTabBar.js";
import { SavedCircuitsPanel } from "./components/SavedCircuitsPanel.js";
import { ViewerStatus } from "./components/ViewerStatus.js";
import { useSoftwareUpdates } from "./components/SoftwareUpdates.js";
import { ProjectFilesPanel } from "./components/ProjectFilesPanel.js";
import { CanvasGroupModal } from "./components/CanvasGroupModal.js";
import { IconCheck } from "./components/Icons.js";

export function App({ initialSidebarOpen }: { initialSidebarOpen?: boolean }) {
  const [assemblyOpen, setAssemblyOpen] = useState(false);
  const [focusBoardRequest, setFocusBoardRequest] = useState<{
    boardId: string;
    seq: number;
    revealOnly?: boolean;
  } | null>(null);
  const [pendingDropPos, setPendingDropPos] = useState<Point | null>(null);
  const [infoBoardId, setInfoBoardId] = useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [guide, setGuide] = useState<GuideMode>();
  const [firmwareOpen, setFirmwareOpen] = useState(false);
  const [deviceFirmwareOpen, setDeviceFirmwareOpen] = useState(false);
  const [savedCircuitsOpen, setSavedCircuitsOpen] = useState(false);
  const [groupDraft, setGroupDraft] = useState<{ sheetId: string; group: CanvasGroup } | null>(null);
  const [wireBoardContext, setWireBoardContext] = useState<{ scope: string; boardId: string } | null>(null);
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeMounted, setCodeMounted] = useState(false);

  const {
    bridge,
    savedCircuitCount,
    setSavedCircuitCount,
    busySavedDiagramIds,
    removeDeletedCircuitTabs,
    syncStatus,
    sharedHistory,
    activeRevision,
    undoLabel,
    keepConflictDraft,
    sheetTabs,
    activeSheetId,
    activeViewport,
    setActiveViewport,
    selectSheetTab,
    createBlankTab,
    renameSheetTab,
    duplicateSheetTab,
    closeSheetTab,
    spec,
    computed,
    parseError,
    theme,
    setTheme,
    palette,
    setPalette,
    lens,
    setLens,
    buildOrderedWires,
    buildGroups,
    buildCurrentBoard,
    buildCurrentGroup,
    buildStepIndex,
    setBuildStepIndex,
    markCurrentBuildWireAndNext,
    toggleBuildWireChecked,
    traceMode,
    toggleTraceMode,
    exitTraceMode,
    exitDiagnostics,
    traceScope, traceWireId, startTrace,
    activeTrace,
    simInput,
    simulation,
    simPowered,
    probeMode,
    probeRedPin,
    probeBlackPin,
    multimeterReading,
    toggleSimPower,
    toggleSimSwitch,
    setSimPotPosition,
    cycleSimGpio,
    setSimGpioDrive,
    toggleSimMcuUsb,
    toggleProbeMode,
    placeSimProbePin,
    clearSimProbes,
    resetSimControls,
    activeTab,
    setActiveTab,
    hoveredTab,
    setHoveredTab,
    canvasActiveTab,
    canvasVisibleWireIds,
    hoveredWireId,
    setHoveredWireId,
    selectedWireId,
    setSelectedWireId,
    selectedBoardIds,
    setSelectedBoardIds: setRawSelectedBoardIds,
    colorPickerWireId,
    setColorPickerWireId,
    editingBoardId,
    setEditingBoardId,
    editingPinRef,
    setEditingPinRef,
    addPartOpen,
    setAddPartOpen,
    checklistOpen,
    setChecklistOpen,
    sidebarTab,
    setSidebarTab,
    safetyExpanded,
    setSafetyExpanded,
    layoutLocked,
    setLayoutLocked,
    allowUnsafeWiring,
    setAllowUnsafeWiring,
    hasCustomLayout,
    wiredKeys,
    toggleWireChecked,
    setWireChecked,
    clearChecklist,
    colorOverrides,
    setWireColorOverride,
    visibleWireIds,
    canUndo,
    canRedo,
    undo,
    redo,
    editBenchTitle,
    addPart,
    editBoard,
    changePreset,
    restoreGeometry,
    flipBoard,
    deleteBoard,
    deleteBoards,
    editParts, canPaste,
    addPin,
    editPin,
    deletePin,
    reorderPin,
    connectPins,
    breakWire,
    breakWires,
    editWireNote,
    editWireElectrical,
    moveBoards,
    saveCanvasGroup,
    removeCanvasGroup,
    resetLayout,
    importSpecJson,
    caps,
    toast,
    showToast,
    userLibrary,
    saveBoardSpecToLibrary,
    saveNormalizedBoardToLibrary,
    deleteLibraryItem,
    importLibraryJson,
  } = useDiagramState({ initialSidebarOpen });
  const updates = useSoftwareUpdates(bridge.software, checklistOpen, bridge.mode, bridge.openLink);
  // The sidebar floats over the canvas on small screens. Leave Add Part
  // accessible on first launch and when a desktop window becomes narrow.
  useLayoutEffect(() => {
    const compact = window.matchMedia?.("(max-width: 720px)");
    if (!compact) return;
    const collapse = () => { if (compact.matches) setChecklistOpen(false); };
    if (initialSidebarOpen === undefined) collapse();
    compact.addEventListener?.("change", collapse);
    return () => compact.removeEventListener?.("change", collapse);
  }, [initialSidebarOpen, setChecklistOpen]);

  const connectionSelection = useConnectionSelection({ sheetId: activeSheetId, lens, computed,
    currentBoard: buildCurrentBoard ?? null, selectedBoardIds, setSelectedBoardIds: setRawSelectedBoardIds });
  const connectionScope = `${activeSheetId}:${lens}`;
  const setSelectedBoardIds: typeof connectionSelection.selectBoards = next => {
    setWireBoardContext(null); connectionSelection.selectBoards(next);
  };
  useLayoutEffect(() => { setGroupDraft(null); setWireBoardContext(null); }, [activeSheetId, lens]);

  if (parseError) {
    return (
      <div class="jb-shell">
        <div class="jb-empty" style={{ flex: 1 }}>
          <strong style={{ color: "var(--jb-danger-text)" }}>Invalid Wiring Diagram Spec</strong>
          <code style={{ maxWidth: "560px", whiteSpace: "pre-wrap" }}>{parseError}</code>
        </div>
        {sheetTabs.length > 0 && (
          <SheetTabBar
            tabs={sheetTabs}
            activeTabId={activeSheetId}
            onSelectTab={selectSheetTab}
            onCreateBlankTab={createBlankTab}
            onRenameTab={renameSheetTab}
            onDuplicateTab={duplicateSheetTab}
            onCloseTab={closeSheetTab}
          />
        )}
      </div>
    );
  }

  if (!computed || !spec) {
    return (
      <div class="jb-empty">
        <strong>JumperBench</strong>
        <span>Waiting for wiring diagram specification...</span>
      </div>
    );
  }

  const wiredCount = computed.wires.filter((w) => wiredKeys.has(w.wire.stableKey)).length;
  const pickerWireIndex = colorPickerWireId
    ? computed.wires.findIndex((w) => w.wire.id === colorPickerWireId)
    : -1;
  const pickerWire = pickerWireIndex >= 0 ? computed.wires[pickerWireIndex]!.wire : null;

  const infoBoard = infoBoardId
    ? computed.diagram.boardMap.get(infoBoardId) ?? null
    : null;
  const infoBoardProfile = infoBoard ? getBoardProfile(infoBoard) : null;
  const infoPartGuide = infoBoard && !infoBoardProfile ? getComponentGuide(infoBoard) : null;
  const editingPinBoard = editingPinRef
    ? computed.diagram.boardMap.get(editingPinRef.boardId) ?? null
    : null;
  const editingPin =
    editingPinRef && editingPinBoard
      ? computed.diagram.pinMap.get(`${editingPinRef.boardId}.${editingPinRef.pinId}`) ?? null
      : null;

  const buildActiveWireId =
    lens === "build" ? buildOrderedWires[buildStepIndex]?.wire.id ?? null : null;

  const selectWire = (wireId: string | null) => {
    if (lens === "build" && wireId) {
      const index = buildOrderedWires.findIndex(wire => wire.wire.id === wireId);
      if (index >= 0) setBuildStepIndex(index);
    } else {
      if (wireId) {
        if (selectedBoardIds.size === 1) setWireBoardContext({ scope: connectionScope, boardId: [...selectedBoardIds][0]! });
        else if (!selectedWireId) setWireBoardContext(null);
        connectionSelection.clear();
      }
      setSelectedWireId(wireId);
    }
  };
  const checkWire = (key: string, checked?: boolean) => {
    if (lens === "build") toggleBuildWireChecked(key, checked);
    else if (checked !== undefined) setWireChecked(key, checked);
    else toggleWireChecked(key);
  };

  const slug =
    computed.diagram.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "jumperbench-diagram";

  const handleExportSvg = () => {
    const svg = renderDiagramSvg(computed, {
      theme,
      colorOverrides,
      wiredKeys,
      includeBackground: true,
    });
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported SVG diagram");
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(spec, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported bench JSON spec");
  };

  const handleAskAiAboutIssue = async (issue: SafetyIssue) => {
    const ok = await bridge.askAi(
      `JumperBench flagged a safety ${issue.severity} on "${computed.diagram.title}": ${issue.title} — ${issue.message} How should I wire this safely?`,
    );
    if (ok) showToast("Sent safety question to AI");
  };

  const handleSyncContext = async () => {
    const colorLines = computed.wires.map((rw, idx) => {
      const col = resolveWireColor(
        colorOverrides[rw.wire.stableKey] ?? rw.wire.color,
        [rw.wire.inferredPresetId ?? "", rw.wire.fromPinId, rw.wire.toPinId],
        theme,
        idx,
      );
      const done = wiredKeys.has(rw.wire.stableKey) ? "[WIRED]" : "[TODO]";
      return `- ${done} ${rw.wire.fromRef} -> ${rw.wire.toRef} (${col.label})`;
    });
    const summary = `JumperBench diagramId=${spec.id ?? computed.diagram.id}, revision=${activeRevision ?? "local"}, selected=${[...selectedBoardIds].join(",") || "none"}, sync=${syncStatus.state}. "${computed.diagram.title}": ${wiredCount}/${computed.wires.length} wired, ${computed.boards.length} parts.\n${colorLines.slice(0, 20).join("\n")}\nUse read_wiring_diagram for current details before editing.`;
    const ok = await bridge.syncContextToAi(summary);
    if (ok) showToast("Synced bench edits & desk colors to AI context");
  };

  const handleSelectSidebarTab = (tab: "primary" | "bom") => {
    if (checklistOpen && sidebarTab === tab) {
      setChecklistOpen(false);
    } else {
      setSidebarTab(tab);
      setChecklistOpen(true);
    }
  };

  const handleToggleProbeMode = () => {
    const turningOn = !probeMode;
    toggleProbeMode();
    if (turningOn) {
      setSelectedBoardIds(new Set());
      setSidebarTab("primary");
      setChecklistOpen(true);
    }
  };

  const handleSelectSingleBoard = (boardId: string) => {
    setSelectedBoardIds(new Set([boardId]));
    if (lens === "workbench") { setSelectedWireId(null); setHoveredWireId(null); }
    if (lens === "workbench") {
      setSidebarTab("primary");
      setChecklistOpen(true);
    }
  };

  const inspectedBoard =
    selectedBoardIds.size === 1
      ? computed.diagram.boardMap.get(Array.from(selectedBoardIds)[0]!) ?? null
      : !connectionSelection.selectedGroupId && wireBoardContext?.scope === connectionScope
        ? computed.diagram.boardMap.get(wireBoardContext.boardId) ?? null : null;

  const clearConnectionView = () => { setWireBoardContext(null); connectionSelection.clear(); setSelectedWireId(null); setHoveredWireId(null); };

  return (
    <div class="jb-shell">
      <div role="status" aria-live="polite" style={{ display: "flex", alignItems: "center", gap: "10px", padding: "5px 14px", fontSize: "11px", background: "var(--jb-panel)", color: syncStatus.state === "conflict" ? "#FBBF24" : "var(--jb-text-muted)" }}>
        <span>{syncStatus.state === "deleted" ? "Deleted from saved storage — local canvas retained" : syncStatus.state === "saving" ? "Saving…" : syncStatus.state === "disconnected" ? "Disconnected — local draft retained" : syncStatus.state === "conflict" ? "Conflict — local draft retained" : activeRevision ? `Saved · revision ${activeRevision}` : "Local draft"}</span>
        {syncStatus.message && <span>{syncStatus.message}</span>}
        {syncStatus.state === "conflict" && <button type="button" class="jb-btn jb-btn-ghost" onClick={keepConflictDraft}>Keep draft in another tab & load shared circuit</button>}
        {syncStatus.state === "deleted" && <button type="button" class="jb-btn jb-btn-ghost" onClick={keepConflictDraft}>Save as a new circuit</button>}
        {sharedHistory && undoLabel && <span title={undoLabel}>Last change: {undoLabel.length > 90 ? `${undoLabel.slice(0, 90)}…` : undoLabel}</span>}
        <ViewerStatus bridge={bridge} syncStatus={syncStatus} />
      </div>
      {assemblyOpen && <AssemblyViewer key={activeSheetId} computed={computed}
        theme={theme} onToggleTheme={() => setTheme(t => t === "light" ? "dark" : "light")}
        cad={activeRevision === undefined ? undefined : bridge.cad}
        diagramId={sheetTabs.find(tab => tab.id === activeSheetId)?.sourceDiagramId ?? computed.diagram.id}
        initialPart={inspectedBoard?.id} onClose={() => setAssemblyOpen(false)} />}
      <TopBar
        onOpenAssembly={() => setAssemblyOpen(true)}
        savedCircuitCount={savedCircuitCount}
        onOpenSavedCircuits={bridge.listSavedCircuits ? () => setSavedCircuitsOpen(true) : undefined}
        computed={computed}
        theme={theme}
        palette={palette}
        lens={lens}
        simPowered={simPowered}
        simulation={simulation}
        probeMode={probeMode}
        traceMode={traceMode}
        wiredCount={wiredCount}
        checklistOpen={checklistOpen}
        sidebarTab={sidebarTab}
        allowUnsafeWiring={allowUnsafeWiring}
        canUpdateContext={caps.canUpdateContext}
        onChangeLens={setLens}
        onToggleSimPower={toggleSimPower}
        onToggleProbeMode={handleToggleProbeMode}
        onToggleTraceMode={toggleTraceMode}
        onEditTitle={(nextTitle) => editBenchTitle(nextTitle)}
        onChangePalette={setPalette}
        onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        onToggleAllowUnsafeWiring={() => {
          setAllowUnsafeWiring((prev) => {
            const next = !prev;
            showToast(
              next
                ? "Unsafe wiring enabled (short circuits allowed with warning)"
                : "Safety guardrails enabled (blocking short circuits)",
            );
            return next;
          });
        }}
        onSelectSidebarTab={handleSelectSidebarTab}
        onToggleSafety={() => setSafetyExpanded((v) => !v)}
        onExportSvg={handleExportSvg}
        onExportJson={handleExportJson}
        onExportFirmware={() => setFirmwareOpen(true)}
        onOpenDeviceFirmware={bridge.deviceFirmware ? () => setDeviceFirmwareOpen(true) : undefined}
        onImportJson={(raw) => importSpecJson(raw)}
        onSyncContext={() => void handleSyncContext()}
      />

      <SafetyBanner
        issues={computed.issues}
        expanded={safetyExpanded && lens !== "build"}
        canSendMessage={caps.canSendMessage}
        onSelectWire={(wireId) => {
          setLens("workbench");
          setActiveTab("All");
          setSelectedWireId(wireId);
        }}
        onAskAi={(issue) => void handleAskAiAboutIssue(issue)}
        onClose={() => setSafetyExpanded(false)}
      />

      <main class="jb-main">
        {codeMounted && <div class="jb-code-pane" style={{ display: codeOpen ? "flex" : "none" }}>
          <ProjectFilesPanel bridge={bridge} diagramId={spec.id ?? computed.diagram.id} onClose={() => setCodeOpen(false)} />
        </div>}
        <div style={{ flex: 1, position: "relative", minWidth: 0, display: "flex" }}>
          <DiagramCanvas
            sheetId={activeSheetId}
            savedViewport={activeViewport}
            onViewportChange={setActiveViewport}
            computed={computed}
            lens={lens}
            traceMode={traceMode}
            simPowered={simPowered}
            buildActiveWireId={buildActiveWireId}
            connectionBoardIds={connectionSelection.boardIds}
            selectedCanvasGroupId={connectionSelection.selectedGroupId}
            onSelectGroup={group => { setWireBoardContext(null); connectionSelection.selectGroup(group); }}
            onShowConnections={() => { if (!connectionSelection.showAllConnections) connectionSelection.toggle(); }}
            onClearConnections={clearConnectionView}
            onCreateGroup={boardIds => setGroupDraft({ sheetId: activeSheetId, group: {
              id: `group-${crypto.randomUUID()}`, name: "New group", boardIds,
            } })}
            onEditGroup={group => setGroupDraft({ sheetId: activeSheetId, group })}
            onUngroup={removeCanvasGroup}
            activeTrace={activeTrace}
            traceScope={traceScope}
            traceWireId={traceWireId}
            simulation={simulation}
            simInput={simInput}
            probeMode={probeMode}
            probeRedPin={probeRedPin}
            probeBlackPin={probeBlackPin}
            activeTab={canvasActiveTab}
            visibleWireIds={canvasVisibleWireIds}
            hoveredWireId={hoveredWireId}
            selectedWireId={lens === "build" ? buildActiveWireId : selectedWireId}
            selectedBoardIds={selectedBoardIds}
            setSelectedBoardIds={setSelectedBoardIds}
            maintainBoardSelection={connectionSelection.maintainBoards}
            wiredKeys={wiredKeys}
            colorOverrides={colorOverrides}
            layoutLocked={layoutLocked}
            allowUnsafeWiring={allowUnsafeWiring}
            hasCustomLayout={hasCustomLayout}
            sidebarOpen={checklistOpen}
            focusBoardRequest={focusBoardRequest}
            userLibrary={userLibrary}
            theme={theme}
            palette={palette}
            onHoverWire={setHoveredWireId}
            onSelectWire={selectWire}
            onSelectSingleBoard={handleSelectSingleBoard}
            onOpenWireActions={setColorPickerWireId}
            onQuickToggleWired={checkWire}
            onMoveBoards={moveBoards}
            onDeleteBoards={deleteBoards}
            onEditParts={(command, ids, at) => {
              if (command !== "copy") clearConnectionView();
              editParts(command, ids, at);
            }}
            canPaste={canPaste}
            onFlipBoard={flipBoard}
            onBreakWire={breakWire}
            onBreakWires={breakWires}
            onOpenAddPart={() => {
              setPendingDropPos(null);
              setAddPartOpen(true);
            }}
            onToggleShortcuts={() => setShortcutsOpen((v) => !v)}
            onToggleLock={() => setLayoutLocked((v) => !v)}
            onResetLayout={resetLayout}
            onOpenAddPartAt={(worldPos) => {
              setPendingDropPos(worldPos);
              setAddPartOpen(true);
            }}
            onQuickAddPartAt={(boardSpec, worldPos) => {
              addPart(boardSpec, worldPos);
              rememberPart(boardSpec, userLibrary);
            }}
            onEditBoard={handleSelectSingleBoard}
            onOpenBoardInfo={setInfoBoardId}
            onEditPin={(boardId, pinId) => setEditingPinRef({ boardId, pinId })}
            onConnectPins={connectPins}
            onTracePin={(ref, scope, wire) => {
              clearConnectionView();
              startTrace(ref, scope, wire);
            }}
            onExitTraceMode={exitTraceMode}
            onExitDiagnostics={exitDiagnostics}
            onToggleSimPower={toggleSimPower}
            onToggleProbeMode={handleToggleProbeMode}
            onToggleTraceMode={toggleTraceMode}
            onToggleSimSwitch={toggleSimSwitch}
            onToggleSimMcuUsb={toggleSimMcuUsb}
            onCycleSimGpio={cycleSimGpio}
            onPlaceSimProbePin={placeSimProbePin}
          />

          {lens === "workbench" && !traceMode && (
            <FilterTabs
              computed={computed}
              activeTab={activeTab}
              hoveredTab={hoveredTab}
              selectedWireId={selectedWireId}
              canUndo={canUndo}
              canRedo={canRedo}
              onSelectTab={(tab) => {
                setActiveTab(tab);
                setSelectedWireId(null);
              }}
              onHoverTab={setHoveredTab}
              onClearSelection={() => {
                setSelectedWireId(null);
                if (wireBoardContext?.scope === connectionScope && computed.diagram.boardMap.has(wireBoardContext.boardId)) {
                  setSelectedBoardIds(new Set([wireBoardContext.boardId]));
                }
              }}
              onOpenAddPart={() => {
                setPendingDropPos(null);
                setAddPartOpen(true);
              }}
              onUndo={undo}
              onRedo={redo}
            />
          )}

          {lens === "build" && (
            <BuildModeBar
              computed={computed}
              currentBoard={buildCurrentBoard}
              connectionTarget={connectionSelection.target}
              showAllConnections={connectionSelection.showAllConnections}
              onToggleConnections={connectionSelection.toggle}
              onClearConnections={clearConnectionView}
              currentGroup={buildCurrentGroup}
              orderedWires={buildOrderedWires}
              stepIndex={buildStepIndex}
              wiredKeys={wiredKeys}
              colorOverrides={colorOverrides}
              theme={theme}
              onPrev={() => setBuildStepIndex((i) => Math.max(0, i - 1))}
              onNext={() =>
                setBuildStepIndex((i) => Math.min(buildOrderedWires.length - 1, i + 1))
              }
              onMarkWiredAndNext={markCurrentBuildWireAndNext}
              onExit={() => setLens("workbench")}
            />
          )}
        </div>

        {checklistOpen && (
          <WireChecklist
            versionButton={updates?.button}
            computed={computed}
            orderedWires={buildOrderedWires}
            wireGroups={buildGroups}
            lens={lens}
            selectedBoard={inspectedBoard}
            selectedCount={selectedBoardIds.size}
            simPowered={simPowered}
            simInput={simInput}
            simulation={simulation}
            probeMode={probeMode}
            probeRedPin={probeRedPin}
            probeBlackPin={probeBlackPin}
            multimeterReading={multimeterReading}
            visibleWireIds={visibleWireIds}
            selectedWireId={lens === "build" ? buildActiveWireId : selectedWireId}
            wiredKeys={wiredKeys}
            colorOverrides={colorOverrides}
            theme={theme}
            activeTab={sidebarTab}
            onChangeTab={setSidebarTab}
            onToggleWired={checkWire}
            onSelectWire={selectWire}
            onTraceConnection={ref => { clearConnectionView(); startTrace(ref, "net"); }}
            onHoverWire={setHoveredWireId}
            onOpenColorPicker={setColorPickerWireId}
            onFocusBoard={(boardId) => {
              if (lens === "build") connectionSelection.selectBoards(new Set([boardId]));
              setFocusBoardRequest(prev => ({ boardId, seq: (prev?.seq ?? 0) + 1 }));
            }}
            onSelectBoard={handleSelectSingleBoard}
            onClearBoardSelection={() => setSelectedBoardIds(new Set())}
            onClearChecklist={() => { clearChecklist(); if (lens === "build") setBuildStepIndex(0); }}
            onToggleSimSwitch={toggleSimSwitch}
            onSetSimPotPosition={setSimPotPosition}
            onSetSimGpioDrive={setSimGpioDrive}
            onToggleProbeMode={handleToggleProbeMode}
            onClearProbes={clearSimProbes}
            onResetSimControls={resetSimControls}
            onEditBoardInline={(boardId, patch) => editBoard(boardId, patch, { silent: true })}
            onChangePreset={changePreset}
            onRestoreGeometry={restoreGeometry}
            onSaveBoardToLibrary={saveNormalizedBoardToLibrary}
            onAddPin={(boardId, side, pin) => addPin(boardId, side, pin)}
            onEditPin={(boardId, pinId) => setEditingPinRef({ boardId, pinId })}
            onReorderPin={(boardId, pinId, targetSide, targetIndex) =>
              reorderPin(boardId, pinId, targetSide, targetIndex)
            }
            onOpenBoardInfo={setInfoBoardId}
            onFlipBoard={flipBoard}
            onDeleteBoard={deleteBoard}
          />
        )}
      </main>
      {updates?.dialog}

      <SheetTabBar
        onOpenCode={() => { setCodeMounted(true); if (!codeOpen) setChecklistOpen(false); setCodeOpen((value) => !value); }}
        codeOpen={codeOpen}
        tabs={sheetTabs}
        activeTabId={activeSheetId}
        onSelectTab={selectSheetTab}
        onCreateBlankTab={createBlankTab}
        onRenameTab={renameSheetTab}
        onDuplicateTab={duplicateSheetTab}
        onCloseTab={closeSheetTab}
      />

      {lens === "workbench" && groupDraft?.sheetId === activeSheetId && <CanvasGroupModal key={groupDraft.group.id}
        initial={groupDraft.group} boards={computed.diagram.boards} groups={computed.diagram.canvasGroups ?? []}
        onSave={saveCanvasGroup} onRemove={removeCanvasGroup} onClose={() => setGroupDraft(null)} />}

      {pickerWire && (() => {
        const fp = computed.diagram.pinMap.get(pickerWire.fromRef);
        const tp = computed.diagram.pinMap.get(pickerWire.toRef);
        const wireTitle = `${fp ? `${pickerWire.fromBoardId}.${fp.label}` : pickerWire.fromRef} → ${tp ? `${pickerWire.toBoardId}.${tp.label}` : pickerWire.toRef}`;
        return (
          <ColorPopover
            wire={pickerWire}
            wireTitle={wireTitle}
            wireIndex={pickerWireIndex}
            isWired={wiredKeys.has(pickerWire.stableKey)}
            currentOverride={colorOverrides[pickerWire.stableKey]}
            theme={theme}
            allowDisconnect={lens === "workbench"}
            onToggleWired={() => checkWire(pickerWire.stableKey)}
            onSelectColor={(colorVal) =>
              setWireColorOverride(pickerWire.stableKey, colorVal)
            }
            onUpdateNote={(note) => editWireNote(pickerWire.id, note)}
            onUpdateElectrical={electrical => editWireElectrical(pickerWire.id, electrical)}
            onBreakWire={() => { if (lens === "workbench") breakWire(pickerWire.id); }}
            onClose={() => setColorPickerWireId(null)}
          />
        );
      })()}

      {infoBoard && infoBoardProfile && (
        <BoardInfoModal
          board={infoBoard}
          profile={infoBoardProfile}
          onEditBoard={(id) => {
            setInfoBoardId(null);
            handleSelectSingleBoard(id);
          }}
          onClose={() => setInfoBoardId(null)}
        />
      )}

      {infoBoard && infoPartGuide && (
        <PartInfoModal
          board={infoBoard}
          guide={infoPartGuide}
          onEditBoard={(id) => {
            setInfoBoardId(null);
            handleSelectSingleBoard(id);
          }}
          onClose={() => setInfoBoardId(null)}
        />
      )}

      {shortcutsOpen && (
        <ShortcutsModal onClose={() => setShortcutsOpen(false)} onGuide={mode => {
          setShortcutsOpen(false);
          setGuide(mode);
        }} />
      )}

      <WorkbenchGuide bridge={bridge} mode={guide} setMode={setGuide}
        paused={shortcutsOpen || assemblyOpen || addPartOpen || savedCircuitsOpen || deviceFirmwareOpen || firmwareOpen} />

      {deviceFirmwareOpen && <DeviceFirmwareModal bridge={bridge} diagramId={spec.id ?? computed.diagram.id} onClose={() => setDeviceFirmwareOpen(false)} />}
      {firmwareOpen && (
        <FirmwareModal
          computed={computed}
          onClose={() => setFirmwareOpen(false)}
          onCopied={showToast}
        />
      )}

      {editingPin && editingPinBoard && (
        <PinEditorModal
          board={editingPinBoard}
          pin={editingPin}
          nestedInBoardEditor={editingBoardId === editingPinBoard.id}
          onSave={(patch) => editPin(editingPinBoard.id, editingPin.id, patch)}
          onDelete={() => deletePin(editingPinBoard.id, editingPin.id)}
          onClose={() => setEditingPinRef(null)}
        />
      )}

      {addPartOpen && (
        <AddPartModal
          userLibrary={userLibrary}
          onAddPart={(boardSpec) => {
            const boardId = addPart(boardSpec, pendingDropPos ?? undefined);
            if (boardId && !pendingDropPos) {
              setFocusBoardRequest(prev => ({ boardId, seq: (prev?.seq ?? 0) + 1, revealOnly: true }));
            }
            rememberPart(boardSpec, userLibrary);
            setPendingDropPos(null);
          }}
          onSaveSpecToLibrary={(board, label) => {
            const entry = saveBoardSpecToLibrary(board, label);
            rememberPart(board, [entry]);
          }}
          onDeleteLibraryItem={deleteLibraryItem}
          onImportLibraryJson={importLibraryJson}
          onClose={() => {
            setPendingDropPos(null);
            setAddPartOpen(false);
          }}
        />
      )}

      {savedCircuitsOpen && <SavedCircuitsPanel bridge={bridge}
        openDiagramIds={sheetTabs.map((tab) => tab.sourceDiagramId ?? tab.spec.id ?? "")}
        busyDiagramIds={busySavedDiagramIds}
        onDeleted={removeDeletedCircuitTabs} onCount={setSavedCircuitCount}
        onClose={() => setSavedCircuitsOpen(false)} />}

      {toast && (
        <div class="jb-toast" role="status">
          <IconCheck size={14} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
