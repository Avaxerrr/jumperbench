import { getPartDefinition } from "./parts/registry.js";
import { getAllComponentTemplates, isFramelessComponentKind } from "./components.js";
import { formatValueFromProps, getComponentGuide, getComponentPropertyPatch, resolveComponentProps } from "./componentSpecs.js";
import { parseVoltageRange, type NormalizedBoard } from "./schema.js";

/** The family policy authorizes two-terminal slot swaps without renaming electrodes. */
export function canSwapComponentPolarity(board: Pick<NormalizedBoard, "kind" | "polarized" | "props" | "pins"> & { template?: string }): boolean {
  if (board.pins.length !== 2) return false;
  return getPartDefinition(board)?.terminals?.canSwapPolarity?.(board) === true;
}

/** Physical parts have fixed pinouts. Mirroring is available only for custom logical boards. */
export function canFlipBoardPins(board: Pick<NormalizedBoard, "kind" | "props" | "pins"> & Partial<Pick<NormalizedBoard, "template" | "catalogId">>): boolean {
  const catalogPart = board.catalogId && getAllComponentTemplates().some((part) => part.templateId === board.catalogId);
  return !board.template && !catalogPart && !getPartDefinition(board)?.terminals?.fixed &&
    !isFramelessComponentKind(board.kind) && board.props?.benchPsu !== true &&
    board.pins.some((pin) => pin.side === "left" || pin.side === "right");
}

/** Reset electrical settings only; placement, pin orientation, names and wires are preserved. */
export function getDefaultComponentSettings(board: NormalizedBoard) {
  const templates = getAllComponentTemplates();
  const model = templates.find((item) => item.templateId === board.catalogId && item.spec.kind === board.kind)
    ?? templates.find(item => board.template && item.spec.template === board.template)
    ?? (board.kind === "battery" ? templates.find((item) => item.templateId ===
      (board.pins.some((pin) => pin.side === "top") ? "battery-9v" : "battery-lipo")) : undefined)
    ?? templates.find((item) => item.spec.kind === board.kind &&
      (board.kind !== "psu" || item.spec.props?.benchPsu === board.props?.benchPsu));
  const defaults = resolveComponentProps({
    kind: board.kind, template: board.template, value: model?.spec.value, voltage: parseVoltageRange(model?.spec.voltage), props: model?.spec.props,
  });
  const props = { ...board.props, ...defaults };
  // Keep non-electrical extension metadata; replace all standard electrical settings.
  for (const def of getComponentGuide(board)?.properties ?? []) {
    props[def.key] = defaults[def.key] ?? def.defaultValue;
  }
  const propertyPatch = getComponentPropertyPatch(board, props);
  const voltage = propertyPatch.voltage ?? model?.spec.voltage;
  return {
    ...propertyPatch,
    props,
    value: formatValueFromProps(board, props, model?.spec.value ?? ""),
    ...(voltage ? { voltage } : {}),
  };
}
