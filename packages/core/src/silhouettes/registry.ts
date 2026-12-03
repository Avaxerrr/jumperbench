import type { PositionedBoard } from "../layout.js";
import type { ThemeMode } from "../presets.js";
import type { NormalizedBoard } from "../schema.js";

export interface SilhouetteStyleInfo {
  silhouette: string;
  /** Whether pin text on the board body should use light (white) text on a dark/colored PCB */
  darkSurface: boolean;
  headerText: string;
  badgeBg: string;
  badgeText: string;
  pinLabelColor: string;
}

export interface BoardSilhouetteProportions {
  /** Authentic target physical width in SVG units (e.g. narrow for Nano/S3, wide for Uno) */
  width: number;
  /** Authentic minimum physical height in SVG units (e.g. tall for ESP32-S3, compact/boxy for XIAO) */
  minHeight: number;
  /** Preferred pin spacing when rendered in silhouette proportion mode */
  pinPitch?: number;
}

export interface BoardSilhouetteDefinition {
  id: string;
  label: string;
  /** Higher priority runs earlier during auto-detection (default: 0) */
  priority?: number;
  /** Optional physical form-factor proportions decoupled from pin count */
  proportions?: BoardSilhouetteProportions;
  /** Returns true when this silhouette should auto-match a board's name/kind */
  match?: (board: NormalizedBoard, searchText: string) => boolean;
  style: (board: NormalizedBoard, theme: ThemeMode) => Omit<SilhouetteStyleInfo, "silhouette">;
  render: (pb: PositionedBoard, theme: ThemeMode) => string;
}

const REGISTRY = new Map<string, BoardSilhouetteDefinition>();

/**
 * Registers a physical board PCB silhouette into the global open registry.
 * Contributors and plugins can call this to add custom boards (e.g. Teensy, D1 Mini)
 * without editing any core switch statements!
 */
export function registerBoardSilhouette(def: BoardSilhouetteDefinition): void {
  REGISTRY.set(def.id, def);
}

export function getBoardSilhouette(id: string): BoardSilhouetteDefinition | undefined {
  return REGISTRY.get(id);
}

export function getBoardSilhouetteOptions(): Array<{ value: string; label: string }> {
  return [
    { value: "auto", label: "Auto-detect from name" },
    ...Array.from(REGISTRY.values()).map((def) => ({
      value: def.id,
      label: def.label,
    })),
  ];
}

export function resolveBoardSilhouette(board: NormalizedBoard): string {
  if (board.visual && board.visual !== "auto" && REGISTRY.has(board.visual)) {
    return board.visual;
  }

  const searchText = `${board.name} ${board.subtitle ?? ""}`.toLowerCase();
  const candidates = Array.from(REGISTRY.values())
    .filter((d) => d.id !== "generic" && typeof d.match === "function")
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));

  for (const def of candidates) {
    if (def.match!(board, searchText)) {
      return def.id;
    }
  }

  return "generic";
}

export function getBoardSilhouetteStyle(
  board: NormalizedBoard,
  theme: ThemeMode,
): SilhouetteStyleInfo {
  const id = resolveBoardSilhouette(board);
  const def = REGISTRY.get(id) ?? REGISTRY.get("generic");
  if (!def) {
    return {
      silhouette: "generic",
      darkSurface: theme === "dark",
      headerText: "#FFFFFF",
      badgeBg: "#334155",
      badgeText: "#F8FAFC",
      pinLabelColor: theme === "light" ? "#0F172A" : "#F1F5F9",
    };
  }
  return { silhouette: id, ...def.style(board, theme) };
}

export function renderBoardSilhouetteMarkup(
  pb: PositionedBoard,
  theme: ThemeMode,
): string {
  const id = resolveBoardSilhouette(pb.board);
  const def = REGISTRY.get(id) ?? REGISTRY.get("generic");
  return def ? def.render(pb, theme) : "";
}
