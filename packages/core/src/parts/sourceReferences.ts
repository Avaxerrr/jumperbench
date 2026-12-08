import type { NormalizedDiagram } from "../schema.js";
import type { SimulationInputState } from "../simulate.js";
import { buildContinuityGraph } from "./connectivity.js";
import { getPartCableReturn, resolvePartPowerSource } from "./power.js";

/** Nominal voltage offsets between declared local returns, without assuming global ground. */
export function buildSourceReferences(diagram: NormalizedDiagram, input: SimulationInputState, proposed?: readonly [string, string]) {
  const outputs = new Map<string, { returnRef: string; voltageV: number }>();
  const references = new Set<string>();
  for (const board of diagram.boards) for (const pin of board.pins) {
    const reference = getPartCableReturn(board, pin.id);
    if (reference) references.add(reference.ref);
    const output = resolvePartPowerSource(board, pin.id);
    if (output && reference) outputs.set(pin.ref, { returnRef: reference.ref, voltageV: output.voltageV });
  }
  const parents = new Map<string, string>(), offsets = new Map<string, number>();
  const find = (ref: string): { root: string; volts: number } => {
    const parent = parents.get(ref);
    if (!parent) { parents.set(ref, ref); offsets.set(ref, 0); return { root: ref, volts: 0 }; }
    if (parent === ref) return { root: ref, volts: 0 };
    const result = find(parent), volts = (offsets.get(ref) ?? 0) + result.volts;
    parents.set(ref, result.root); offsets.set(ref, volts);
    return { root: result.root, volts };
  };
  // V(b) - V(a) = delta. Conflicting zero-voltage paths can be resistive loads,
  // so they never override the declared source constraints.
  const join = (a: string, b: string, delta: number) => {
    const left = find(a), right = find(b);
    if (left.root === right.root) return Math.abs(right.volts - left.volts - delta) < 1e-7;
    parents.set(right.root, left.root); offsets.set(right.root, delta + left.volts - right.volts);
    return true;
  };
  const continuity = buildContinuityGraph(diagram, input);
  if (proposed) continuity.connect(proposed[0], proposed[1]);
  const visited = new Set<string>();
  for (const reference of references) {
    if (visited.has(reference) || outputs.has(reference)) continue;
    const path = continuity.walk([reference], ref => !outputs.has(ref));
    for (const ref of path.refs) { visited.add(ref); join(reference, ref, 0); }
  }
  for (const [ref, source] of outputs) join(source.returnRef, ref, source.voltageV);
  const wires = diagram.wires.map(wire => [wire.fromRef, wire.toRef] as const);
  if (proposed) wires.push(proposed);
  // Explicit output-to-return links establish series stacks before load paths.
  const priority = ([a, b]: readonly [string, string]) =>
    outputs.has(a) && references.has(b) || outputs.has(b) && references.has(a) ? 0 : 1;
  wires.sort((a, b) => priority(a) - priority(b));
  for (const [a, b] of wires) join(a, b, 0);
  const difference = (a: string, b: string): number | null => {
    const left = find(a), right = find(b);
    return left.root === right.root ? left.volts - right.volts : null;
  };
  const sourceReturns = new Set([...outputs.values()].map(source => source.returnRef));
  const isSeriesConnection = (outputRef: string, returnRef: string): boolean => {
    const source = outputs.get(outputRef);
    if (!source || !sourceReturns.has(returnRef) || source.returnRef === returnRef) return false;
    const offset = difference(source.returnRef, returnRef), contact = difference(outputRef, returnRef);
    return offset !== null && Math.abs(offset) > 1e-7 && contact !== null && Math.abs(contact) < 1e-7;
  };
  return { difference, isSeriesConnection };
}
