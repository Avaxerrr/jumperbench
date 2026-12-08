import type { PositionedBoard } from "../../layout.js";
import type { ThemeMode } from "../../presets.js";
import { renderPhysicalComponent } from "../physicalPackages.js";
export function renderArtwork(pb: PositionedBoard, theme: ThemeMode): string { return renderPhysicalComponent(pb, theme) ?? ""; }
