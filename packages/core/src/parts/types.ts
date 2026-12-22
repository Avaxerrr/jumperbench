import type { BoardKind, BoardSpec, NormalizedBoard, NormalizedDiagram, NormalizedPin } from "../schema.js";
import type { PositionedBoard } from "../layout.js";
import type { ThemeMode } from "../presets.js";
import type { ComponentGuide, ComponentPropsMap } from "./propertyUtils.js";
import type { SafetyIssue, SafetyRule } from "../safety.js";
import type { SimulationInputState, SimulatedBoardState, SimulationAlert } from "../simulate.js";
import type { CadReference } from "../cadReference.js";
import type { PowerProfileInput } from "../powerProfiles.js";
export type PartCategory = "mcu" | "sensor" | "display" | "actuator" | "module" | "passive" | "active" | "power" | "connector" | "ic";
export interface ComponentTemplate {
    manufacturer?: string;
    datasheetUrl?: string;
    templateId: string;
    category: PartCategory | "board";
    label: string;
    shortDesc: string;
    searchTerms?: readonly string[];
    defaultValue?: string;
    spec: Omit<BoardSpec, "id">;
}
export type PropertySource = Pick<NormalizedBoard, "kind" | "value" | "voltage" | "props"> & {
    template?: string;
};
export type PartConnections = ReadonlyArray<readonly [string, string]>;
export interface PartIcon { viewBox?: string; paths: readonly string[] }
export interface PartIconSource {
    kind?: string;
    template?: string;
    iconId?: string;
    value?: string;
    props?: ComponentPropsMap;
}
export interface PartSourceOptions {
    /** Optional explicit positive constant-current limit with CV recovery. */
    currentLimitMa?: number;
    /** Dependent sources (regulators/drivers) must set primary: false to avoid counting upstream power twice. */
    primary?: boolean;
    driving?: boolean;
    shortCircuitMa?: number;
}
export interface PartPowerRail {
    pinId: string;
    voltageV: number;
    /** Supported selectable/negotiated range; not a promise of the active contract. */
    voltageRange?: {min:number;max:number};
    /** Exact union of selectable fixed points / adjustable intervals. This takes
     * precedence over the legacy envelope and never implies voltages in gaps. */
    voltageRanges?: readonly {min:number;max:number}[];
    maxCurrentMa?: number;
    label?: string;
    enabled?: boolean;
    /** Outputs are independent by default. Set the same ID only for electrically shared outputs. */
    railId?: string;
}
export interface PartDependentPowerSource {
    pinId:string; returnPinId:string; supplyPinId:string; supplyReturnPinId:string;
    voltageV:number; maxCurrentMa?:number;
}
export interface PartPowerLoad { pinId: string; typicalMa: number; peakMa: number }
export interface PartPower {
    /** Electrical support scope for a family whose implemented circuit may be passive-only. */
    support?: {scope:"dc"|"partial-dc"|"passive-only"|"ratings-only"|"reference";detail:string;sources?:readonly string[]};
    /** True only when every configured own-load contribution is supplied. */
    characterized?: (board: NormalizedBoard) => boolean;
    /** Optional reusable declarative profile; instance powerProfile and stock spec take precedence. */
    profile?: PowerProfileInput | null | ((board: NormalizedBoard) => PowerProfileInput | null | undefined);
    /** Header terminals that may power the shared MCU model. Omitted preserves legacy inference. */
    inputPins?: readonly string[];
    /** Physical USB power capability, independent of current-draw ratings. */
    usb?: boolean;
    draw?: (board: NormalizedBoard) => { typicalMa: number; peakMa: number };
    /** Optional per-input ratings for parts using multiple independent supply rails. Replaces draw. */
    loads?: (board: NormalizedBoard) => readonly PartPowerLoad[];
    sources?: (board: NormalizedBoard,input?:SimulationInputState,context?:{terminalConnected:(pinId:string,options?:{direct?:boolean})=>boolean}) => readonly PartPowerRail[];
    /** Live controlled output boundaries, never copper bonds or primary sources.
     * Advertise only actively supplied HIGH/differential outputs. */
    dependentSources?: (board:NormalizedBoard,input:SimulationInputState,voltage:(pinId:string)=>number|null,context:{terminalConnected:(pinId:string,options?:{direct?:boolean})=>boolean})=>readonly PartDependentPowerSource[];
    /** Enabled live conduction paths for controlled sinks/contacts. These are
     * not permanent copper bonds and do not enter static short detection. */
    liveConnections?: (board:NormalizedBoard,input:SimulationInputState,voltage:(pinId:string)=>number|null,context:{terminalConnected:(pinId:string,options?:{direct?:boolean})=>boolean})=>PartConnections;
    /** Conductive supply paths for static budgets; independent of visual trace and structural simulation. */
    connections?: (board: NormalizedBoard, input: SimulationInputState) => PartConnections;
    /** Copper/contact paths for source-short detection; excludes consuming loads and meter-only resistance continuity. */
    shortConnections?: (board: NormalizedBoard, input: SimulationInputState) => PartConnections;
    /** Reference return for any terminal (signals and bundled power ports).
     * Defaults to the first ground. Return null for a signal requiring no common ground.
     */
    returnPin?: (board: NormalizedBoard, portId: string) => string | null;
}
export interface TerminalPolicy {
    /** Local terminal coordinates for sockets/grids; every physical ID must be present. */
    positions?: (board: NormalizedBoard, size: { width: number; height: number; headerHeight: number }) => Readonly<Record<string, { x: number; y: number; dx: number; dy: number }>>;
    /** Dense grids draw row/column legends in their artwork; IDs remain accessible. */
    hideLabels?: boolean;
    canSwapPolarity?: (board: Pick<NormalizedBoard, "kind" | "polarized" | "props" | "pins"> & { template?: string }) => boolean;
    fixed?: boolean;
    order?: (board: NormalizedBoard) => string[] | null;
    layout?: "three-lead" | "two-lead" | "servo-connector";
    pitch?: number;
    label?: (pinId: string) => string;
}
export interface PartSimulationContext {
    board: NormalizedBoard;
    /** Per-simulation scratch state, never persisted into saved circuits. */
    state: ComponentPropsMap;
    input: SimulationInputState;
    iteration: number;
    /** Stateful model data from the previous operating point, never solver scratch. */
    runtimeState?: unknown;
    terminalConnected?: (pinId: string, options?: {direct?:boolean}) => boolean;
    /** Host USB fixture selected by the circuit's explicit/implicit supply policy. */
    implicitUsbSource?: boolean;
    conflictingPowerInputs?: string[];
    voltage: (pinId: string) => number;
    findPin: (pattern: RegExp, fallbackIndex?: number) => NormalizedPin | undefined;
    numberProp: (key: string, fallback: number) => number;
    stringProp: (key: string, fallback: string) => string;
    resistor: (a: string, b: string, ohms: number, conducting?: boolean) => void;
    /** Positive amperes flow from a to b; an ideal current sink, not a voltage source. */
    current: (a: string, b: string, amps: number) => void;
    /** Closed external supply/return path, excluding the aggregate load itself. */
    supplyConnected: (positivePinId: string, returnPinId: string) => boolean;
    diode: (a: string, b: string, forwardV: number, ohms: number) => void;
    source: (positive: string, negative: string, volts: number, ohms?: number, options?: boolean | PartSourceOptions) => void;
}
export interface PartReadoutContext {
    board: NormalizedBoard;
    /** Per-simulation scratch state, never persisted into saved circuits. */
    state: ComponentPropsMap;
    input: SimulationInputState;
    runtimeState?: unknown;
    terminalConnected?: (pinId: string, options?: {direct?:boolean}) => boolean;
    voltage: (pinId: string) => number | null;
    /** Live primary output current, including loads behind a bundled MCU cable. */
    sourceCurrentMa: (pinId: string) => number;
    /** Signed primary-source current: positive delivery, negative absorption. */
    sourceSignedCurrentMa?: (pinId: string) => number;
    numberProp: (key: string, fallback: number) => number;
    alerts: SimulationAlert[];
    driven: (pinId: string) => boolean;
    conflictingPowerInputs?: string[];
    findPin: PartSimulationContext["findPin"];
    stringProp: PartSimulationContext["stringProp"];
}
/** An explicit model replaces shared kind behavior, including automatic ground/rail ties.
 * Declare common grounds in connections, stamp and continuity when required.
 * Source stamps are primary unless marked dependent.
 */
export interface PartSimulationModel {
    runtime?: {
      initialState: (board: NormalizedBoard) => unknown;
      advance: (context: PartRuntimeContext) => unknown;
      /** Validate a command payload against this component's configured capabilities. */
      validateCommands?: (board:NormalizedBoard,commands:unknown)=>void;
      /** Positive time from this operating point to the next state boundary. */
      nextEventSeconds?: (context: PartRuntimeContext) => number | undefined;
    };
    /** Pairs join circuit islands, independently of whether current can flow. */
    connections: (board: NormalizedBoard, input: SimulationInputState) => ReadonlyArray<readonly [
        string,
        string
    ]>;
    stamp: (context: PartSimulationContext) => void;
    readout?: (context: PartReadoutContext) => SimulatedBoardState;
    continuity?: (board: NormalizedBoard, input: SimulationInputState) => ReadonlyArray<readonly [
        string,
        string
    ]>;
}
export interface PartRuntimeContext {
    board: NormalizedBoard;
    input: SimulationInputState;
    state: unknown;
    elapsedSeconds: number;
    timeSeconds: number;
    voltage: (pinId: string) => number | null;
    terminalConnected: (pinId: string, options?: {direct?:boolean}) => boolean;
    boardState: SimulatedBoardState | undefined;
    sourceCurrentMa: (pinId: string) => number;
}
/** Illustrative mechanical envelope in millimetres, independent of SVG dimensions. */
export interface MechanicalPreset extends CadReference {
    model: "module" | "controller" | "display" | "resistor" | "diode" | "fuse" | "led" |
      "capacitor" | "ceramic" | "transistor" | "button" | "header" | "box" |
      "brushless" | "barrel-jack" | "to220" | "rotary" | "trimmer";
    width: number;
    depth: number;
    height: number;
    lift?: number;
}

export interface ComponentDefinition {
    /** Relative to parts/ when a shared implementation differs from <kind>/definition.ts. */
    modelSource?: string;
    mechanical?: MechanicalPreset | ((board: NormalizedBoard) => MechanicalPreset | undefined);
    kind: BoardKind;
    label: string;
    category?: PartCategory;
    /** Controller identity for discovery, firmware, bus checks and layout; independent of the DC model. */
    controller?: boolean;
    /** False for Linux/SBC controllers without an implemented firmware pin language. */
    firmwareExport?: boolean;
    /** Unconditional physical copper bonds. Distinct physical terminal IDs remain distinct. */
    bonds?: (board: NormalizedBoard) => PartConnections;
    icon?: PartIcon | ((board: PartIconSource) => PartIcon);
    power?: PartPower;
    frameless?: boolean;
    defaultPins?: BoardSpec["pins"];
    renderInlineGlyph?: (board: NormalizedBoard, cx: number, cy: number, theme: ThemeMode) => string | null;
    /** Existing source models are implemented by the shared DC engine. */
    sharedSimulation?: boolean;
    voltagePins?: (board: BoardSpec) => readonly string[];
    renderGlyph?: (board: PositionedBoard, theme: ThemeMode) => string;
    templates?: readonly ComponentTemplate[];
    guide?: ComponentGuide;
    hydrateProps?: (board: PropertySource) => ComponentPropsMap;
    formatValue?: (props: ComponentPropsMap, fallback: string) => string;
    propertyPatch?: (props: ComponentPropsMap) => Partial<Pick<BoardSpec, "voltage" | "polarized">>;
    terminals?: TerminalPolicy;
    /** Overrides default dimensions for any family or board; physical terminal bounds are a minimum. */
    measure?: (board: NormalizedBoard) => {
        width: number;
        height: number;
    } | null;
    minHeight?: (board: NormalizedBoard) => number;
    pinPitch?: number;
    /** Visual path walking is separate from DC and meter continuity. */
    trace?: "pair" | "role-bus" | ((board: NormalizedBoard) => PartConnections);
    /** true connects exactly two terminals; multi-channel parts declare their actual local pairs. */
    firmwarePassThrough?: boolean | ((board: NormalizedBoard) => PartConnections);
    firmwareTarget?: boolean;
    controls?: {
        switch?: boolean;
        potentiometer?: boolean;
        gpio?: boolean;
        usbPower?: boolean;
        ledColor?: boolean;
    };
    simulation?: PartSimulationModel;
    safetyRules?: readonly SafetyRule[];
    safety?: (board: NormalizedBoard, diagram: NormalizedDiagram) => SafetyIssue[];
}
