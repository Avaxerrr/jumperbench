import { CANVAS_GROUP_HEADER, getCanvasDrawingBounds, getCanvasGroupBounds } from "./canvasGroups.js";
import type { ThemeMode } from "./presets.js";
import { resolveBoardAccent, resolveWireColor } from "./presets.js";
import type { ComputedDiagram } from "./router.js";
import { isFramelessComponentKind } from "./components.js";
import {
  getBoardSilhouetteStyle,
  renderBoardSilhouetteMarkup,
} from "./boardSilhouettes.js";
import {
  renderComponentGlyphMarkup,
  renderFramelessComponentMarkup,
} from "./componentGlyphs.js";
import { renderSvgMaterialDefs } from "./svgDefs.js";

export interface SvgRenderOptions {
  theme?: ThemeMode;
  colorOverrides?: Record<string, string>;
  wiredKeys?: Set<string> | string[];
  includeBackground?: boolean;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Generates a standalone, self-contained SVG string for headless CLI export
 * and browser "Download SVG". Uses the exact same geometry & presets as the interactive UI.
 */
export function renderDiagramSvg(
  computed: ComputedDiagram,
  options: SvgRenderOptions = {},
): string {
  const theme: ThemeMode = options.theme ?? "light";
  const colorOverrides = options.colorOverrides ?? {};
  const wiredSet =
    options.wiredKeys instanceof Set
      ? options.wiredKeys
      : new Set(options.wiredKeys ?? []);
  const includeBg = options.includeBackground ?? true;

  const bg = theme === "light" ? "#F8FAFC" : "#0B1120";
  const gridDot = theme === "light" ? "#CBD5E1" : "#1E293B";
  const textPrimary = theme === "light" ? "#0F172A" : "#F1F5F9";
  const textMuted = theme === "light" ? "#64748B" : "#94A3B8";
  const pinHoleBg = theme === "light" ? "#FFFFFF" : "#0F172A";
  const pinRing = theme === "light" ? "#475569" : "#94A3B8";
  const rowBadgeBg = theme === "light" ? "#F1F5F9" : "#1E293B";
  const rowBadgeText = theme === "light" ? "#475569" : "#CBD5E1";

  const errorWireIds = new Set<string>();
  const warnWireIds = new Set<string>();
  for (const issue of computed.issues) {
    for (const wid of issue.wireIds) {
      if (issue.severity === "error") errorWireIds.add(wid);
      else if (issue.severity === "warning") warnWireIds.add(wid);
    }
  }

  const bounds = getCanvasDrawingBounds(computed.boards, computed.wires, computed.diagram.canvasGroups);
  const width = Math.ceil(Math.max(640, bounds.width + 128));
  const height = Math.ceil(Math.max(420, bounds.height + 160));
  const originX = Math.floor(bounds.x - (width - bounds.width) / 2);
  const originY = Math.floor(bounds.y - (height - bounds.height) / 2 - 16);

  const lines: string[] = [];
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${originX} ${originY} ${width} ${height}" width="${width}" height="${height}" font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif">`,
  );
  lines.push("  <defs>");
  lines.push(
    `    <pattern id="jb-grid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="${gridDot}" opacity="0.7" /></pattern>`,
  );
  lines.push(
    '    <filter id="jb-shadow" x="-8%" y="-8%" width="116%" height="120%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000000" flood-opacity="0.12" /></filter>',
  );
  lines.push(renderSvgMaterialDefs(theme));
  lines.push("  </defs>");

  if (includeBg) {
    lines.push(`  <rect x="${originX}" y="${originY}" width="${width}" height="${height}" fill="${bg}" />`);
    lines.push(
      `  <rect x="${originX}" y="${originY}" width="${width}" height="${height}" fill="url(#jb-grid)" />`,
    );
  }

  // Title header inside SVG
  lines.push(
    `  <text x="${originX + 20}" y="${originY + 28}" fill="${textPrimary}" font-size="16" font-weight="700">${escapeXml(computed.diagram.title)}</text>`,
  );

  // Visual frames sit behind cables and boards; XML-escape all user content.
  lines.push('  <g id="jb-canvas-groups">');
  const groupHeaders: string[] = [];
  for (const group of computed.diagram.canvasGroups ?? []) {
    const rect = getCanvasGroupBounds(group, computed.boards);
    if (!rect) continue;
    const color = group.color ?? "#3B82F6";
    const maxLabel = Math.max(5, Math.floor((rect.width - 35) / 7));
    const label = group.name.length > maxLabel ? group.name.slice(0, maxLabel - 1) + "…" : group.name;
    lines.push(`<g data-canvas-group-id="${escapeXml(group.id)}"><title>${escapeXml(group.name)}</title><rect x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${rect.height}" rx="12" fill="${color}" fill-opacity="0.045" stroke="${color}" stroke-opacity="0.65" /></g>`);
    groupHeaders.push(`<g data-canvas-group-header-id="${escapeXml(group.id)}"><rect x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${CANVAS_GROUP_HEADER}" rx="8" fill="${bg}" /><rect x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${CANVAS_GROUP_HEADER}" rx="8" fill="${color}" fill-opacity="0.2" /><text x="${rect.x + 12}" y="${rect.y + 20}" fill="${textPrimary}" font-size="13" font-weight="650">${escapeXml(label)}</text></g>`);
  }
  lines.push('  </g>');

  // Layer 1: Wires (casing stroke underneath + core stroke on top)
  lines.push('  <g id="jb-wires">');
  computed.wires.forEach((rw, idx) => {
    const fromRole = computed.diagram.pinMap.get(rw.wire.fromRef)?.role;
    const toRole = computed.diagram.pinMap.get(rw.wire.toRef)?.role;
    const cable = fromRole === toRole && (fromRole === "usb_power" || fromRole === "barrel_power");
    const override = colorOverrides[rw.wire.stableKey];
    const resolved = resolveWireColor(
      override ?? rw.wire.color ?? (cable ? fromRole === "usb_power" ? "usb" : "barrel" : undefined),
      [rw.wire.inferredPresetId ?? "", rw.wire.fromPinId, rw.wire.toPinId],
      theme,
      idx,
    );
    const isError = errorWireIds.has(rw.wire.id);
    const isWarn = warnWireIds.has(rw.wire.id);
    const isWired = wiredSet.has(rw.wire.stableKey);

    lines.push(`    <g data-wire-id="${escapeXml(rw.wire.id)}">`);
    // Subtle background halo to make perpendicular crossings cleanly legible
    lines.push(
      `      <path d="${rw.pathD}" fill="none" stroke="${bg}" stroke-width="${cable ? 10.5 : 7.5}" stroke-linecap="round" stroke-linejoin="round" />`,
    );
    // Outer wire casing
    lines.push(
      `      <path d="${rw.pathD}" fill="none" stroke="${resolved.casing}" stroke-width="${cable ? 7.5 : 5}" stroke-linecap="round" stroke-linejoin="round" />`,
    );
    // Inner wire core
    lines.push(
      `      <path d="${rw.pathD}" fill="none" stroke="${resolved.stroke}" stroke-width="${cable ? 4.8 : 3.2}" stroke-linecap="round" stroke-linejoin="round"${isError ? ' stroke-dasharray="8 4"' : ""} />`,
    );
    lines.push("    </g>");
  });

  // Junction dots for multi-wire pin fan-out
  for (const j of computed.junctions) {
    lines.push(
      `    <circle cx="${j.x}" cy="${j.y}" r="4.2" fill="${textPrimary}" stroke="${bg}" stroke-width="1.5" />`,
    );
  }

  // Status badges overlay (rendered on top of all wires so crossings never slice badges)
  for (const rw of computed.wires) {
    const isError = errorWireIds.has(rw.wire.id);
    const isWarn = warnWireIds.has(rw.wire.id);
    const isWired = wiredSet.has(rw.wire.stableKey);

    if (isError || isWarn) {
      const badgeFill = isError ? "#DC2626" : "#D97706";
      lines.push(
        `    <circle cx="${rw.labelPoint.x.toFixed(1)}" cy="${rw.labelPoint.y.toFixed(1)}" r="8" fill="${badgeFill}" stroke="${bg}" stroke-width="2" />`,
      );
      lines.push(
        `    <text x="${rw.labelPoint.x.toFixed(1)}" y="${(rw.labelPoint.y + 3.5).toFixed(1)}" text-anchor="middle" fill="#FFFFFF" font-size="10" font-weight="700">!</text>`,
      );
    } else if (isWired) {
      lines.push(
        `    <circle cx="${rw.labelPoint.x.toFixed(1)}" cy="${rw.labelPoint.y.toFixed(1)}" r="7" fill="#16A34A" stroke="${bg}" stroke-width="1.5" />`,
      );
      lines.push(
        `    <text x="${rw.labelPoint.x.toFixed(1)}" y="${(rw.labelPoint.y + 3).toFixed(1)}" text-anchor="middle" fill="#FFFFFF" font-size="9" font-weight="700">✓</text>`,
      );
    }
  }
  lines.push("  </g>");

  lines.push(...groupHeaders);

  // Layer 2: Boards (Distinct Physical Silhouettes) & Frameless Discrete Components
  lines.push('  <g id="jb-boards">');
  for (const pb of computed.boards) {
    const { rect, board } = pb;
    const isFrameless = isFramelessComponentKind(board.kind);
    const silStyle = getBoardSilhouetteStyle(board, theme);

    lines.push(`    <g data-board-id="${escapeXml(board.id)}">`);
    if (isFrameless) {
      lines.push(`      <g class="jb-component-glyph">${renderFramelessComponentMarkup(pb, theme)}</g>`);
    } else {
      lines.push(`      <g filter="url(#jb-shadow)">${renderBoardSilhouetteMarkup(pb, theme)}</g>`);
      const badgeLabel = board.value ?? board.voltage?.raw;
      const bw = badgeLabel ? Math.max(36, badgeLabel.length * 7 + 12) : 0;
      const bx = rect.x + rect.width - bw - 10;
      const availTitleW = Math.max(40, (badgeLabel ? bx : rect.x + rect.width - 10) - (rect.x + 12) - 6);
      const isNarrow = rect.width < 215;
      const titleFontSize = isNarrow ? 11.5 : 13;
      const maxTitleChars = Math.max(6, Math.floor(availTitleW / (isNarrow ? 6.9 : 7.8)));
      const titleText =
        board.name.length > maxTitleChars
          ? `${board.name.slice(0, maxTitleChars - 1).trimEnd()}…`
          : board.name;
      lines.push(
        `      <text x="${rect.x + 12}" y="${rect.y + 22}" fill="${silStyle.headerText}" font-size="${titleFontSize}" font-weight="700">${escapeXml(titleText)}</text>`,
      );
      if (board.subtitle) {
        const maxSubChars = Math.max(8, Math.floor((rect.width - 24) / 5.8));
        const subText =
          board.subtitle.length > maxSubChars
            ? `${board.subtitle.slice(0, maxSubChars - 1).trimEnd()}…`
            : board.subtitle;
        lines.push(
          `      <text x="${rect.x + 12}" y="${rect.y + 39}" fill="${silStyle.headerText}" opacity="0.85" font-size="10">${escapeXml(subText)}</text>`,
        );
      }
      if (badgeLabel) {
        const by = rect.y + 9;
        lines.push(
          `      <rect x="${bx}" y="${by}" width="${bw}" height="18" rx="9" fill="${silStyle.badgeBg}" />`,
        );
        lines.push(
          `      <text x="${bx + bw / 2}" y="${by + 12.5}" text-anchor="middle" fill="${silStyle.badgeText}" font-size="10" font-weight="700">${escapeXml(badgeLabel)}</text>`,
        );
      }

      const glyphCx = rect.x + rect.width / 2;
      const glyphCy = rect.y + rect.height - 24;
      const glyphMarkup = renderComponentGlyphMarkup(board, glyphCx, glyphCy, theme);
      if (glyphMarkup) {
        lines.push(`      <g class="jb-component-glyph">${glyphMarkup}</g>`);
      }
    }

    // Pins & Labels
    const boardPinTextColor = isFrameless ? textPrimary : silStyle.pinLabelColor;
    for (const pp of pb.pins) {
      const isUnused = pp.pin.unused;
      const pinOpacity = isUnused ? ' opacity="0.5"' : "";
      const roleDot =
        pp.pin.role === "power_5v" || pp.pin.role === "power_vin"
          ? "#DC2626"
          : pp.pin.role === "power_3v3"
            ? "#EA580C"
            : pp.pin.role === "gnd"
              ? silStyle.darkSurface && !isFrameless
                ? "#94A3B8"
                : theme === "light"
                  ? "#18181B"
                  : "#94A3B8"
              : pinRing;

      lines.push(`      <g${pinOpacity}>`);
      if (!pp.connector) lines.push(
        `        <circle cx="${pp.x}" cy="${pp.y}" r="5" fill="${pinHoleBg}" stroke="${roleDot}" stroke-width="2.2" />`,
      );

      const labelText = pp.pin.row ? `${pp.pin.label} [${pp.pin.row}]` : pp.pin.label;
      if (pp.connector || pb.hidePinLabels) {
        lines.push(`        <title>${escapeXml(labelText)}</title>`, "      </g>");
        continue;
      }
      if (isFrameless || pb.terminalLayout === "servo-connector") {
        const bottomPins = pb.pins.filter((p) => p.pin.side === "bottom");
        const bottomIdx = pp.pin.side === "bottom" ? bottomPins.findIndex((p) => p.pin.id === pp.pin.id) : -1;
        let lx = pp.pin.side === "left" ? pp.x + 8 : pp.pin.side === "right" ? pp.x - 8 : pp.x;
        let ly = pp.pin.side === "top" ? pp.y - 10 : pp.y - 8;
        let anchor = pp.pin.side === "left" ? "start" : pp.pin.side === "right" ? "end" : "middle";
        if (pb.terminalLayout) {
          lx = pp.x;
          ly = pp.y + 18;
          anchor = "middle";
        } else if (pp.pin.side === "bottom" && bottomPins.length >= 2) {
          if (bottomIdx === 0) {
            lx = pp.x - 9;
            ly = pp.y + 3;
            anchor = "end";
          } else if (bottomIdx === bottomPins.length - 1) {
            lx = pp.x + 9;
            ly = pp.y + 3;
            anchor = "start";
          } else {
            ly = pp.y + 15;
          }
        }
        lines.push(
          `        <text x="${lx}" y="${ly}" text-anchor="${anchor}" fill="${isUnused ? textMuted : boardPinTextColor}" font-size="9.5" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-weight="700">${escapeXml(labelText)}</text>`,
        );
      } else if (pp.pin.side === "left") {
        lines.push(
          `        <text x="${pp.x + 11}" y="${pp.y + 4}" text-anchor="start" fill="${isUnused ? textMuted : boardPinTextColor}" font-size="11.5" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-weight="600">${escapeXml(labelText)}</text>`,
        );
      } else if (pp.pin.side === "right") {
        lines.push(
          `        <text x="${pp.x - 11}" y="${pp.y + 4}" text-anchor="end" fill="${isUnused ? textMuted : boardPinTextColor}" font-size="11.5" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-weight="600">${escapeXml(labelText)}</text>`,
        );
      } else if (pp.pin.side === "top") {
        lines.push(
          `        <text x="${pp.x}" y="${pp.y + 18}" text-anchor="middle" fill="${isUnused ? textMuted : boardPinTextColor}" font-size="10.5" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-weight="600">${escapeXml(labelText)}</text>`,
        );
      } else {
        lines.push(
          `        <text x="${pp.x}" y="${pp.y - 11}" text-anchor="middle" fill="${isUnused ? textMuted : boardPinTextColor}" font-size="10.5" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-weight="600">${escapeXml(labelText)}</text>`,
        );
      }

      if (pp.pin.row && (pp.pin.side === "top" || pp.pin.side === "bottom")) {
        lines.push(
          `        <rect x="${pp.x - 14}" y="${pp.y + (pp.pin.side === "top" ? 22 : -32)}" width="28" height="13" rx="4" fill="${rowBadgeBg}" />`,
        );
        lines.push(
          `        <text x="${pp.x}" y="${pp.y + (pp.pin.side === "top" ? 31.5 : -22.5)}" text-anchor="middle" fill="${rowBadgeText}" font-size="8.5">${escapeXml(pp.pin.row)}</text>`,
        );
      }

      lines.push("      </g>");
    }

    lines.push("    </g>");
  }
  lines.push("  </g>");
  lines.push("</svg>");

  return lines.join("\n");
}
