import type { ThemeMode } from "./presets.js";

/**
 * Shared SVG `<defs>` material gradients & subtle lighting filters used by BOTH
 * the interactive `<DiagramCanvas>` and static `renderDiagramSvg()` export.
 * Keeping every ID namespaced with `jb-` guarantees zero collisions and identical visuals.
 */
export function renderSvgMaterialDefs(theme: ThemeMode): string {
  const shadowOpacity = theme === "light" ? "0.18" : "0.38";
  const partShadowOpacity = theme === "light" ? "0.22" : "0.42";

  return [
    // Brushed aluminum / tin metal (vertical sweep — RF shield cans, heatsinks, switch bezels)
    `<linearGradient id="jb-metal-v" x1="0%" y1="0%" x2="0%" y2="100%">`,
    `  <stop offset="0%" stop-color="#F1F5F9" />`,
    `  <stop offset="22%" stop-color="#CBD5E1" />`,
    `  <stop offset="52%" stop-color="#E2E8F0" />`,
    `  <stop offset="82%" stop-color="#94A3B8" />`,
    `  <stop offset="100%" stop-color="#64748B" />`,
    `</linearGradient>`,

    // Brushed metal (horizontal sweep — vertical USB connectors, battery end caps)
    `<linearGradient id="jb-metal-h" x1="0%" y1="0%" x2="100%" y2="0%">`,
    `  <stop offset="0%" stop-color="#94A3B8" />`,
    `  <stop offset="25%" stop-color="#E2E8F0" />`,
    `  <stop offset="55%" stop-color="#CBD5E1" />`,
    `  <stop offset="85%" stop-color="#94A3B8" />`,
    `  <stop offset="100%" stop-color="#64748B" />`,
    `</linearGradient>`,

    // ENIG gold pad / castellated edge / mounting ring finish
    `<linearGradient id="jb-gold-pad" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `  <stop offset="0%" stop-color="#FEF08A" />`,
    `  <stop offset="45%" stop-color="#EAB308" />`,
    `  <stop offset="100%" stop-color="#A16207" />`,
    `</linearGradient>`,

    // Copper-bronze metallic sheen (9V battery crown, FPC ribbons)
    `<linearGradient id="jb-copper-top" x1="0%" y1="0%" x2="100%" y2="0%">`,
    `  <stop offset="0%" stop-color="#92400E" />`,
    `  <stop offset="28%" stop-color="#F59E0B" />`,
    `  <stop offset="58%" stop-color="#D97706" />`,
    `  <stop offset="100%" stop-color="#78350F" />`,
    `</linearGradient>`,

    // Satin matte-black epoxy IC package (QFN, DIP, TO-92, TO-220)
    `<linearGradient id="jb-ic-pkg" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `  <stop offset="0%" stop-color="#333B48" />`,
    `  <stop offset="45%" stop-color="#151921" />`,
    `  <stop offset="100%" stop-color="#090C10" />`,
    `</linearGradient>`,

    // Subtle PCB satin solder-mask top-left sheen overlay
    `<linearGradient id="jb-pcb-sheen" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `  <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.10" />`,
    `  <stop offset="40%" stop-color="#FFFFFF" stop-opacity="0.01" />`,
    `  <stop offset="100%" stop-color="#000000" stop-opacity="0.16" />`,
    `</linearGradient>`,

    // Axial ceramic resistor cylindrical tan shading
    `<linearGradient id="jb-resistor-ceramic" x1="0%" y1="0%" x2="0%" y2="100%">`,
    `  <stop offset="0%" stop-color="#F6E3C5" />`,
    `  <stop offset="26%" stop-color="#E7C694" />`,
    `  <stop offset="72%" stop-color="#C79B5E" />`,
    `  <stop offset="100%" stop-color="#8C622B" />`,
    `</linearGradient>`,

    // Axial electrolytic capacitor metallic-blue cylindrical wrap
    `<linearGradient id="jb-cap-blue" x1="0%" y1="0%" x2="0%" y2="100%">`,
    `  <stop offset="0%" stop-color="#60A5FA" />`,
    `  <stop offset="28%" stop-color="#2563EB" />`,
    `  <stop offset="75%" stop-color="#1D4ED8" />`,
    `  <stop offset="100%" stop-color="#1E3A8A" />`,
    `</linearGradient>`,

    // Dipped ceramic disc capacitor 3D radial dome
    `<radialGradient id="jb-cap-ceramic" cx="35%" cy="32%" r="68%">`,
    `  <stop offset="0%" stop-color="#FDBA74" />`,
    `  <stop offset="48%" stop-color="#EA580C" />`,
    `  <stop offset="100%" stop-color="#9A3412" />`,
    `</radialGradient>`,

    // Axial DO-41 glossy black diode body
    `<linearGradient id="jb-diode-body" x1="0%" y1="0%" x2="0%" y2="100%">`,
    `  <stop offset="0%" stop-color="#52525B" />`,
    `  <stop offset="24%" stop-color="#27272A" />`,
    `  <stop offset="68%" stop-color="#141417" />`,
    `  <stop offset="100%" stop-color="#09090B" />`,
    `</linearGradient>`,

    // Cylindrical dark graphite battery jacket (9V lower body / 18650 negative side)
    `<linearGradient id="jb-batt-dark" x1="0%" y1="0%" x2="0%" y2="100%">`,
    `  <stop offset="0%" stop-color="#3F4856" />`,
    `  <stop offset="25%" stop-color="#1E242E" />`,
    `  <stop offset="78%" stop-color="#11151C" />`,
    `  <stop offset="100%" stop-color="#090B0F" />`,
    `</linearGradient>`,

    // Glossy red Li-ion positive wrap
    `<linearGradient id="jb-batt-red" x1="0%" y1="0%" x2="0%" y2="100%">`,
    `  <stop offset="0%" stop-color="#F87171" />`,
    `  <stop offset="28%" stop-color="#DC2626" />`,
    `  <stop offset="76%" stop-color="#B91C1C" />`,
    `  <stop offset="100%" stop-color="#7F1D1D" />`,
    `</linearGradient>`,

    // OLED / TFT glass display reflection
    `<linearGradient id="jb-oled-glass" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `  <stop offset="0%" stop-color="#1E293B" />`,
    `  <stop offset="35%" stop-color="#050814" />`,
    `  <stop offset="100%" stop-color="#02040A" />`,
    `</linearGradient>`,

    // Glossy specular glass sheen for LED domes & rotary caps
    `<radialGradient id="jb-led-highlight" cx="30%" cy="28%" r="60%">`,
    `  <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.72" />`,
    `  <stop offset="45%" stop-color="#FFFFFF" stop-opacity="0.16" />`,
    `  <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0" />`,
    `</radialGradient>`,

    // Soft elevated shadow for boards and discrete parts
    `<filter id="jb-board-shadow" x="-10%" y="-10%" width="120%" height="124%">`,
    `  <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000000" flood-opacity="${shadowOpacity}" />`,
    `</filter>`,
    `<filter id="jb-part-shadow" x="-18%" y="-18%" width="136%" height="142%">`,
    `  <feDropShadow dx="0" dy="1.8" stdDeviation="2.1" flood-color="#000000" flood-opacity="${partShadowOpacity}" />`,
    `</filter>`,
  ].join("\n");
}
