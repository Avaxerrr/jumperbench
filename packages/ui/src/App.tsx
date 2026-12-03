import { useState } from "preact/hooks";
import type { Point, SafetyIssue } from "@jumperbench/core";
import { getBoardProfile, getComponentGuide, renderDiagramSvg, resolveWireColor } from "@jumperbench/core";
import { useDiagramState } from "./state/useDiagramState.js";
import { TopBar } from "./components/TopBar.js";
import { FilterTabs } from "./components/FilterTabs.js";
import { SafetyBanner } from "./components/SafetyBanner.js";
import { DiagramCanvas } from "./components/DiagramCanvas.js";
import { WireChecklist } from "./components/WireChecklist.js";
import { ColorPopover } from "./components/ColorPopover.js";
import { PinEditorModal } from "./components/PinEditorModal.js";
import { BoardEditorModal } from "./components/BoardEditorModal.js";
import { BoardInfoModal } from "./components/BoardInfoModal.js";
import { PartInfoModal } from "./components/PartInfoModal.js";
import { ShortcutsModal } from "./components/ShortcutsModal.js";
import { FirmwareModal } from "./components/FirmwareModal.js";
import { AddPartModal } from "./components/AddPartModal.js";
import { BuildModeBar } from "./components/BuildModeBar.js";
import { SimulateBar } from "./components/SimulateBar.js";
import { SheetTabBar } from "./components/SheetTabBar.js";
import { IconCheck } from "./components/Icons.js";

export function App() {
  const [focusBoardRequest, setFocusBoardRequest] = useState<{
    boardId: string;
    seq: number;
  } | null>(null);
  const [pendingDropPos, setPendingDropPos] = useState<Point | null>(null);
  const [infoBoardId, setInfoBoardId] = useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [firmwareOpen, setFirmwareOpen] = useState(false);

  const {
    bridge,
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
    buildStepIndex,
    setBuildStepIndex,
    markCurrentBuildWireAndNext,
    setTracedPinRef,
    traceThroughPassives,
    setTraceThroughPassives,
    activeTrace,
    simInput,
    simulation,
    probeMode,
    probeRedPin,
    probeBlackPin,
    multimeterReading,
    toggleSimPower,
    toggleSimSwitch,
    setSimPotPosition,
    cycleSimGpio,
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
    flipBoard,
    deleteBoard,
    deleteBoards,
    addPin,
    editPin,
    deletePin,
    reorderPin,
    connectPins,
    breakWire,
    breakWires,
    editWireNote,
    moveBoards,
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
  } = useDiagramState();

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

  const editingBoard = editingBoardId
    ? computed.diagram.boardMap.get(editingBoardId) ?? null
    : null;
  const infoBoard = infoBoardId
    ? computed.diagram.boardMap.get(infoBoardId) ?? null
    : null;
  const infoBoardProfile = infoBoard ? getBoardProfile(infoBoard) : null;
  const infoPartGuide = infoBoard && !infoBoardProfile ? getComponentGuide(infoBoard.kind) : null;
  const editingPinBoard = editingPinRef
    ? computed.diagram.boardMap.get(editingPinRef.boardId) ?? null
    : null;
  const editingPin =
    editingPinRef && editingPinBoard
      ? computed.diagram.pinMap.get(`${editingPinRef.boardId}.${editingPinRef.pinId}`) ?? null
      : null;

  const buildActiveWireId =
    lens === "build" ? buildOrderedWires[buildStepIndex]?.wire.id ?? null : null;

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
    const summary = `JumperBench desk state for "${computed.diagram.title}" (${wiredCount}/${computed.wires.length} wired, ${computed.boards.length} parts):\n${colorLines.join("\n")}`;
    const ok = await bridge.syncContextToAi(summary);
    if (ok) showToast("Synced bench edits & desk colors to AI context");
  };

  const handleSelectInspectorTab = (tab: "checklist" | "bom") => {
    if (checklistOpen && sidebarTab === tab) {
      setChecklistOpen(false);
    } else {
      setSidebarTab(tab);
      setChecklistOpen(true);
    }
  };

  return (
    <div class="jb-shell">
      <TopBar
        computed={computed}
        theme={theme}
        palette={palette}
        lens={lens}
        wiredCount={wiredCount}
        checklistOpen={checklistOpen}
        sidebarTab={sidebarTab}
        allowUnsafeWiring={allowUnsafeWiring}
        canUpdateContext={caps.canUpdateContext}
        onChangeLens={setLens}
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
        onSelectInspectorTab={handleSelectInspectorTab}
        onToggleSafety={() => setSafetyExpanded((v) => !v)}
        onExportSvg={handleExportSvg}
        onExportJson={handleExportJson}
        onExportFirmware={() => setFirmwareOpen(true)}
        onImportJson={(raw) => importSpecJson(raw)}
        onSyncContext={() => void handleSyncContext()}
      />

      <SafetyBanner
        issues={computed.issues}
        expanded={safetyExpanded && lens !== "build" && lens !== "simulate"}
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
        <div style={{ flex: 1, position: "relative", minWidth: 0, display: "flex" }}>
          <DiagramCanvas
            sheetId={activeSheetId}
            savedViewport={activeViewport}
            onViewportChange={setActiveViewport}
            computed={computed}
            lens={lens}
            buildActiveWireId={buildActiveWireId}
            activeTrace={activeTrace}
            traceThroughPassives={traceThroughPassives}
            simulation={simulation}
            simInput={simInput}
            probeMode={probeMode}
            probeRedPin={probeRedPin}
            probeBlackPin={probeBlackPin}
            activeTab={canvasActiveTab}
            visibleWireIds={canvasVisibleWireIds}
            hoveredWireId={hoveredWireId}
            selectedWireId={selectedWireId}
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
            onSelectWire={setSelectedWireId}
            onOpenWireActions={setColorPickerWireId}
            onQuickToggleWired={toggleWireChecked}
            onMoveBoards={moveBoards}
            onDeleteBoards={deleteBoards}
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
            onQuickAddPartAt={(boardSpec, worldPos) => addPart(boardSpec, worldPos)}
            onEditBoard={setEditingBoardId}
            onOpenBoardInfo={setInfoBoardId}
            onEditPin={(boardId, pinId) => setEditingPinRef({ boardId, pinId })}
            onConnectPins={connectPins}
            onTracePin={setTracedPinRef}
            onToggleTraceThroughPassives={() => setTraceThroughPassives((v) => !v)}
            onToggleSimSwitch={toggleSimSwitch}
            onCycleSimGpio={cycleSimGpio}
            onPlaceSimProbePin={placeSimProbePin}
          />

          {lens === "simulate" && simulation && (
            <SimulateBar
              computed={computed}
              simInput={simInput}
              simulation={simulation}
              probeMode={probeMode}
              probeRedPin={probeRedPin}
              probeBlackPin={probeBlackPin}
              multimeterReading={multimeterReading}
              onTogglePower={toggleSimPower}
              onToggleMcuUsb={toggleSimMcuUsb}
              onToggleProbeMode={toggleProbeMode}
              onClearProbes={clearSimProbes}
              onSetPotPosition={setSimPotPosition}
              onResetControls={resetSimControls}
            />
          )}

          {lens === "workbench" && (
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
              onClearSelection={() => setSelectedWireId(null)}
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
            computed={computed}
            visibleWireIds={visibleWireIds}
            selectedWireId={lens === "build" ? buildActiveWireId : selectedWireId}
            wiredKeys={wiredKeys}
            colorOverrides={colorOverrides}
            theme={theme}
            activeTab={sidebarTab}
            onChangeTab={setSidebarTab}
            onToggleWired={toggleWireChecked}
            onSelectWire={(wireId) => {
              if (lens === "build" && wireId) {
                const idx = buildOrderedWires.findIndex((w) => w.wire.id === wireId);
                if (idx >= 0) setBuildStepIndex(idx);
              } else {
                setSelectedWireId(wireId);
              }
            }}
            onHoverWire={setHoveredWireId}
            onOpenColorPicker={setColorPickerWireId}
            onFocusBoard={(boardId) =>
              setFocusBoardRequest((prev) => ({
                boardId,
                seq: (prev?.seq ?? 0) + 1,
              }))
            }
            onClearChecklist={clearChecklist}
          />
        )}
      </main>

      <SheetTabBar
        tabs={sheetTabs}
        activeTabId={activeSheetId}
        onSelectTab={selectSheetTab}
        onCreateBlankTab={createBlankTab}
        onRenameTab={renameSheetTab}
        onDuplicateTab={duplicateSheetTab}
        onCloseTab={closeSheetTab}
      />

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
            onToggleWired={() => toggleWireChecked(pickerWire.stableKey)}
            onSelectColor={(colorVal) =>
              setWireColorOverride(pickerWire.stableKey, colorVal)
            }
            onUpdateNote={(note) => editWireNote(pickerWire.id, note)}
            onBreakWire={() => breakWire(pickerWire.id)}
            onClose={() => setColorPickerWireId(null)}
          />
        );
      })()}

      {editingBoard && (
        <BoardEditorModal
          board={editingBoard}
          canDeleteBoard={true}
          onSaveBoard={(patch) => editBoard(editingBoard.id, patch)}
          onSaveToLibrary={() => saveNormalizedBoardToLibrary(editingBoard)}
          onFlipBoard={() => flipBoard(editingBoard.id)}
          onAddPin={(side, pin) => addPin(editingBoard.id, side, pin)}
          onEditPin={(pinId) => {
            // Keep BoardEditorModal mounted underneath so closing PinEditorModal returns straight to Pinout!
            setEditingPinRef({ boardId: editingBoard.id, pinId });
          }}
          onReorderPin={(pinId, targetSide, targetIndex) =>
            reorderPin(editingBoard.id, pinId, targetSide, targetIndex)
          }
          onDeleteBoard={() => deleteBoard(editingBoard.id)}
          onClose={() => setEditingBoardId(null)}
        />
      )}

      {infoBoard && infoBoardProfile && (
        <BoardInfoModal
          board={infoBoard}
          profile={infoBoardProfile}
          onEditBoard={setEditingBoardId}
          onClose={() => setInfoBoardId(null)}
        />
      )}

      {infoBoard && infoPartGuide && (
        <PartInfoModal
          board={infoBoard}
          guide={infoPartGuide}
          onEditBoard={setEditingBoardId}
          onClose={() => setInfoBoardId(null)}
        />
      )}

      {shortcutsOpen && (
        <ShortcutsModal onClose={() => setShortcutsOpen(false)} />
      )}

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
            addPart(boardSpec, pendingDropPos ?? undefined);
            setPendingDropPos(null);
          }}
          onSaveSpecToLibrary={saveBoardSpecToLibrary}
          onDeleteLibraryItem={deleteLibraryItem}
          onImportLibraryJson={importLibraryJson}
          onClose={() => {
            setPendingDropPos(null);
            setAddPartOpen(false);
          }}
        />
      )}

      {toast && (
        <div class="jb-toast" role="status">
          <IconCheck size={14} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
