import { getAllComponentTemplates, isFramelessComponentKind } from "./components.js";
import { formatValueFromProps, getComponentGuide, resolveComponentProps } from "./componentSpecs.js";
import type { NormalizedBoard } from "./schema.js";

/** Only known, polarized two-terminal parts support a polarity orientation swap. */
export function canSwapComponentPolarity(board: Pick<NormalizedBoard, "kind" | "polarized" | "props" | "pins">): boolean {
  if (board.pins.length !== 2) return false;
  if (board.kind === "capacitor") {
    if (board.props?.capType === "ceramic") return false;
    if (!board.polarized && board.props?.capType !== "electrolytic") return false;
  } else if (!["battery", "led", "diode", "buzzer"].includes(board.kind)) return false;
  const ids = new Set(board.pins.map((pin) => pin.id.toUpperCase()));
  return (ids.has("A") && ids.has("K")) || (ids.has("POS") && ids.has("NEG"));
}

/** Physical parts have fixed pinouts. Mirroring is available only for custom logical boards. */
export function canFlipBoardPins(board: Pick<NormalizedBoard, "kind" | "props" | "pins"> & Partial<Pick<NormalizedBoard, "template" | "catalogId">>): boolean {
  const catalogPart = board.catalogId && getAllComponentTemplates().some((part) => part.templateId === board.catalogId);
  return !board.template && !catalogPart && !["servo", "psu", "rail"].includes(board.kind) &&
    !isFramelessComponentKind(board.kind) && board.props?.benchPsu !== true &&
    board.pins.some((pin) => pin.side === "left" || pin.side === "right");
}

/** Reset electrical settings only; placement, pin orientation, names and wires are preserved. */
export function getDefaultComponentSettings(board: NormalizedBoard) {
  const templates = getAllComponentTemplates();
  const model = templates.find((item) => item.templateId === board.catalogId && item.spec.kind === board.kind)
    ?? (board.kind === "battery" ? templates.find((item) => item.templateId ===
      (board.pins.some((pin) => pin.side === "top") ? "battery-9v" : "battery-lipo")) : undefined)
    ?? templates.find((item) => item.spec.kind === board.kind &&
      (board.kind !== "psu" || item.spec.props?.benchPsu === board.props?.benchPsu));
  const defaults = resolveComponentProps({
    kind: board.kind, value: model?.spec.value, voltage: null, props: model?.spec.props,
  });
  if (board.kind === "battery" && model?.templateId === "battery-lipo") defaults.chemistry = "lipo";
  if (board.kind === "led") defaults.color = model?.spec.props?.color ?? model?.spec.value ?? "Red";
  if (board.kind === "regulator" && !model?.spec.props?.partNumber) {
    defaults.partNumber = getComponentGuide(board.kind)?.properties.find((def) => def.key === "partNumber")?.defaultValue ?? "AMS1117-3.3";
  }
  const props = { ...board.props, ...defaults };
  // Keep non-electrical extension metadata; replace all standard electrical settings.
  for (const def of getComponentGuide(board.kind)?.properties ?? []) {
    props[def.key] = defaults[def.key] ?? def.defaultValue;
  }
  const voltage = board.kind === "battery" ? `${props.nominalVoltageV}V`
    : board.kind === "psu" || board.kind === "regulator" ? `${props.outputVoltageV}V` : undefined;
  return {
    props,
    value: formatValueFromProps(board.kind, props, model?.spec.value ?? ""),
    ...(voltage ? { voltage } : {}),
    ...(board.kind === "capacitor" ? { polarized: props.capType === "electrolytic" } : {}),
  };
}
