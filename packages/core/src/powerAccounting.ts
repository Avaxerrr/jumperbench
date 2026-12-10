import type { NormalizedBoard, NormalizedDiagram } from "./schema.js";
import type { SimulationInputState } from "./simulate.js";
import { getBoardDatabaseEntry } from "./boardDatabase.js";
import { resolveComponentProps } from "./parts/properties.js";
import { getPsuChannel } from "./powerSupply.js";
import { getPowerProfileLoads, getPowerProfileConverters, getPowerProfileConverter, resolvePowerProfile, type PowerProfile } from "./powerProfiles.js";
import { batteryOpenCircuitVoltage, converterEfficiencyAtCurrent, converterInputCurrentMa } from "./powerPhysics.js";
import { getPartBonds, getPartDefinition, getPartPowerSources, getPartSimulation, hasPartControl, isPartController, isPartGpioPin } from "./parts/registry.js";
import { getControllerRailConnections, getPartCableReturn, getPartPowerConnections, getPartPowerLoads, partHasUsbPower, resolvePartPowerSource } from "./parts/power.js";
import {resolveManagedDiagram,managedSource} from './powerRuntime.js';

export type PowerDataBasis = "documented" | "measured" | "configured" | "estimate";
export interface AvailablePowerSource {
  id: string;
  boardId: string;
  boardName: string;
  pinId: string;
  returnPinId: string;
  pinRef: string;
  returnRef: string;
  voltageV: number;
  kind: "source" | "converter" | "charger" | "logic-output" | "dependent-output" | "legacy-rail";
  primary: boolean;
  limitMa?: number;
  basis: PowerDataBasis;
}

type Edge = { ref: string; wireId?: string; approximate?: boolean };
/** An explicitly declared host fixture, never an inferred regulator or battery.
 * A wired USB port cannot acquire a second invisible source. External rail feeds
 * suppress the automatic default; an explicit user toggle can request USB too. */
export function usesProfileUsbSource(diagram: NormalizedDiagram,board:NormalizedBoard,input:SimulationInputState):boolean {
  const profile=resolvePowerProfile(board);
  if(profile?.kind!=="system"||!profile.usbSource||input.mcuUsbPower?.[board.id]===false)return false;
  if(diagram.wires.some(w=>[w.fromRef,w.toRef].some(ref=>diagram.pinMap.get(ref)?.boardId===board.id&&['usb_power','barrel_power'].includes(diagram.pinMap.get(ref)?.role??''))))return false;
  if(input.mcuUsbPower?.[board.id]===true)return true;
  if(input.requireExplicitPowerSource)return false;
  // Inspect physical feed intent without recursively enabling any host fixtures.
  const sources=diagram.boards.filter(other=>other.id!==board.id).flatMap(other=>other.pins.flatMap(pin=>{
    const source=resolvePartPowerSource(other,pin.id);if(!source)return [];
    return [{boardId:other.id,pinRef:pin.ref,returnRef:getPartCableReturn(other,pin.id)?.ref??`${other.id}.$RETURN`}];
  }));
  const feeds=externalProfilePowerInputs(diagram,board,input,sources,true);
  return !board.pins.some(pin=>(pin.role.startsWith('power_')||pin.role==='barrel_power')&&feeds.has(pin.id));
}
/** Checks declared assembly restrictions against external feeds, not an input
 * reached internally through its own USB diode/regulator. */
function externalProfilePowerInputs(diagram:NormalizedDiagram,board:NormalizedBoard,input:SimulationInputState,supplies:Pick<AvailablePowerSource,'boardId'|'pinRef'|'returnRef'>[],feedIntent=false):Set<string>{
  const p=resolvePowerProfile(board);if(p?.kind!=="system")return new Set();
  const sources=supplies.filter(source=>source.boardId!==board.id);
  const graph=new Map<string,string[]>(),connect=(a:string,b:string)=>{graph.set(a,[...(graph.get(a)??[]),b]);graph.set(b,[...(graph.get(b)??[]),a]);};
  for(const wire of diagram.wires){
    const a=diagram.pinMap.get(wire.fromRef)!,b=diagram.pinMap.get(wire.toRef)!;
    const bundled=a.role===b.role&&(a.role==='usb_power'||a.role==='barrel_power');
    if(bundled&&a.role==='usb_power'&&[a,b].some(pin=>hasPartControl(diagram.boardMap.get(pin.boardId)!,'usbPower')&&input.mcuUsbPower?.[pin.boardId]===false))continue;
    connect(a.ref,b.ref);
    if(bundled){
      const ret=(pin:typeof a)=>getPartCableReturn(diagram.boardMap.get(pin.boardId)!,pin.id)?.ref??sources.find(source=>source.pinRef===pin.ref)?.returnRef;
      const ar=ret(a),br=ret(b);if(ar&&br)connect(ar,br);
    }
  }
  for(const other of diagram.boards){
    const pairs=other.id===board.id?p.connections.filter(c=>{
      const a=board.pins.find(pin=>pin.id===c.fromPinId)!,b=board.pins.find(pin=>pin.id===c.toPinId)!;
      return a.role==='gnd'&&b.role==='gnd'||(p.exclusiveInputs??[]).some(group=>group.includes(a.id)&&group.includes(b.id))||a.role===b.role&&a.role.startsWith('power_');
    }).map(c=>[c.fromPinId,c.toPinId] as const):getPartPowerConnections(other,input);
    for(const[a,b]of pairs)connect(`${other.id}.${a}`,`${other.id}.${b}`);
    if(feedIntent&&other.id!==board.id&&getPartDefinition(other)?.controls?.switch)for(const closed of [false,true])for(const[a,b]of getPartSimulation(other)?.connections(other,{...input,switchClosed:{...input.switchClosed,[other.id]:closed}})??[])connect(`${other.id}.${a}`,`${other.id}.${b}`);
  }
  const grounded=new Set(diagram.boards.flatMap(b=>b.pins.filter(pin=>pin.role==='gnd').map(pin=>pin.ref)));
  const powered=new Set(diagram.boards.flatMap(b=>b.pins.filter(pin=>pin.role.startsWith('power_')||pin.role==='usb_power'||pin.role==='barrel_power').map(pin=>pin.ref)));
  const reaches=(from:string,to:string,blocked:Set<string>)=>{
    const seen=new Set<string>(),queue=[from];for(let i=0;i<queue.length;i++){const ref=queue[i]!;if(seen.has(ref)||blocked.has(ref)&&ref!==from&&ref!==to)continue;if(ref===to)return true;seen.add(ref);queue.push(...(graph.get(ref)??[]));}return false;
  };
  const returnRef=`${board.id}.${p.usbSource?.returnPinId??p.logic?.returnPinId??board.pins.find(pin=>pin.role==='gnd')?.id}`;
  return new Set(board.pins.filter(pin=>sources.some(source=>reaches(source.pinRef,pin.ref,grounded)&&(feedIntent||reaches(source.returnRef,returnRef,powered)))).map(pin=>pin.id));
}
export function conflictingProfilePowerInputs(diagram:NormalizedDiagram,board:NormalizedBoard,input:SimulationInputState,supplies?:AvailablePowerSource[]):string[]{
  const p=resolvePowerProfile(board);if(p?.kind!=="system"||!p.exclusiveInputs)return [];
  const feeds=externalProfilePowerInputs(diagram,board,input,supplies??buildPowerAvailability(diagram,input).sources);
  if(p.usbSource&&usesProfileUsbSource(diagram,board,input))feeds.add(p.usbSource.pinId);
  const active=p.exclusiveInputs.filter(group=>group.some(id=>feeds.has(id)));
  return active.length>1?active.flat():[];
}
/** Conductive paths only. Consuming load ports and converter input/output are not bonds. */
export function buildPowerAvailability(diagram: NormalizedDiagram, input: SimulationInputState,
  voltage?: (pinRef:string)=>number|null, terminalConnected?: (board:NormalizedBoard,pinId:string,options?:{direct?:boolean})=>boolean) {
  diagram=resolveManagedDiagram(diagram,input);
  const adjacency = new Map<string, Edge[]>();
  const connect = (a: string, b: string, wireId?: string, approximate = false) => {
    adjacency.set(a, [...(adjacency.get(a) ?? []), { ref: b, wireId, approximate }]);
    adjacency.set(b, [...(adjacency.get(b) ?? []), { ref: a, wireId, approximate }]);
  };
  const candidates: AvailablePowerSource[] = [];
  const addSource = (board: NormalizedBoard, pinId: string, returnPinId: string, voltageV: number,
    kind: AvailablePowerSource["kind"], primary: boolean, limitMa: number | undefined, basis: PowerDataBasis, railId = pinId) => {
    if (!Number.isFinite(voltageV) || voltageV <= 0) return;
    const id = `${board.id}:${railId}`;
    if (candidates.some(source => source.id === id)) return;
    candidates.push({ id, boardId: board.id, boardName: board.name, pinId, returnPinId,
      pinRef: `${board.id}.${pinId}`, returnRef: `${board.id}.${returnPinId}`, voltageV, kind, primary, limitMa, basis });
  };
  const firstGround = (board: NormalizedBoard) => board.pins.find(pin => pin.role === "gnd");
  const usbRequested = (board: NormalizedBoard): boolean => {
    if (resolvePowerProfile(board) || !partHasUsbPower(board)) return false;
    const override = input.mcuUsbPower?.[board.id];
    if (override !== undefined) return override;
    if (diagram.wires.some(w => [w.fromRef, w.toRef].some(ref => diagram.pinMap.get(ref)?.boardId === board.id && diagram.pinMap.get(ref)?.role === "usb_power"))) return true;
    if (input.requireExplicitPowerSource) return false;
    return !diagram.wires.some(w => {
      const own = w.fromBoardId === board.id ? w.fromRef : w.toBoardId === board.id ? w.toRef : null;
      if (!own) return false;
      const p = diagram.pinMap.get(own)!, otherRef = own === w.fromRef ? w.toRef : w.fromRef;
      return ["power_vin", "power_5v", "power_3v3"].includes(p.role) && resolvePartPowerSource(diagram.boardMap.get(diagram.pinMap.get(otherRef)!.boardId)!, diagram.pinMap.get(otherRef)!.id) !== null;
    });
  };
  for (const board of diagram.boards) {
    const profile = resolvePowerProfile(board), gnd = firstGround(board);
    if(profile?.kind === "battery") {
      const soc=input.batterySoc?.[board.id]??profile.model.initialSoc;
      if(soc>profile.model.minSoc)addSource(board,profile.positivePinId,profile.negativePinId,batteryOpenCircuitVoltage(profile.model,soc),"source",true,profile.model.maxDischargeMa,profile.evidence?.basis??"configured","battery");
      continue;
    }
    if (profile?.kind === "converter" || profile?.kind === "system") {
      if(profile.kind==='system'&&profile.charger)addSource(board,profile.charger.batteryPinId,profile.charger.returnPinId,profile.charger.model.regulationVoltageV,'charger',false,profile.charger.model.fastChargeMa,profile.evidence?.basis??'configured','charger-output');
      const managed=managedSource(board,input);if(managed?.enabled&&managed.voltageV>0)addSource(board,managed.pinId,managed.returnPinId,managed.voltageV,'source',true,managed.maxCurrentMa,'configured','managed-source');
      if(profile.kind==="system"&&profile.usbSource&&usesProfileUsbSource(diagram,board,input)){
        const usb=profile.usbSource;addSource(board,usb.pinId,usb.returnPinId,usb.voltageV,"source",true,usb.maxCurrentMa,"configured","profile-usb");
      }
      for(const stage of getPowerProfileConverters(board)) if (stage.enabled) addSource(board, stage.output.pinId, stage.output.returnPinId, stage.output.voltageV, "converter", false,
        stage.output.maxCurrentMa, stage.evidence?.basis??profile.evidence?.basis ?? "configured", stage.id);
      if(profile.kind==="system"&&profile.logic)for(const pin of board.pins)if(isPartGpioPin(board,pin)&&input.gpioDrive[pin.ref]==="high") {
        const logic=profile.logic, nominal=profile.converters.find(stage=>stage.output.pinId===logic.supplyPinId)?.output.voltageV??getPowerProfileLoads(board).find(load=>load.pinId===logic.supplyPinId)?.nominalVoltageV??(logic.minVoltageV+logic.maxVoltageV)/2;
        addSource(board,pin.id,logic.returnPinId,nominal,"logic-output",false,undefined,profile.evidence?.basis??"configured",`gpio:${pin.id}`);
      }
      continue;
    }
    if (profile) continue;
    const declared = getPartPowerSources(board,input,{terminalConnected:(id,options)=>terminalConnected?.(board,id,options)??diagram.wires.some(w=>w.fromRef===`${board.id}.${id}`||w.toRef===`${board.id}.${id}`)});
    if (getPartDefinition(board)?.power?.sources) {
      for (const source of declared) {
        if (source.enabled === false) continue;
        const ret = getPartCableReturn(board, source.pinId);
        addSource(board, source.pinId, ret?.id ?? "$RETURN", source.voltageV,
          isPartController(board) || board.kind === "regulator" ? "legacy-rail" : "source",
          !isPartController(board) && board.kind !== "regulator", source.maxCurrentMa, "configured", source.railId ?? source.pinId);
      }
      continue;
    }
    if (board.kind === "regulator" && gnd) {
      const pin = board.pins.find(pin => /out/i.test(pin.id));
      if (pin) { const source = resolvePartPowerSource(board, pin.id); if (source) addSource(board, pin.id, gnd.id, source.voltageV, "legacy-rail", false, source.maxCurrentMa, "estimate"); }
      continue;
    }
    if (getPartSimulation(board)) continue;
    if (board.kind === "psu" || board.kind === "battery") {
      for (const pin of board.pins) {
        if (!pin.role.startsWith("power_") && pin.role !== "usb_power" && pin.role !== "barrel_power") continue;
        const channel = getPsuChannel(board, pin.id);
        if (channel && !channel.enabled) continue;
        const source = resolvePartPowerSource(board, pin.id);
        const props = resolveComponentProps(board);
        const voltage = channel?.voltageV ?? source?.voltageV ?? (board.kind === "battery" ? Number(props.nominalVoltageV) || board.voltage?.min : Number(props.outputVoltageV) || pin.voltage?.min || board.voltage?.min) ?? 5;
        const returnPin = getPartCableReturn(board, pin.id)?.id ?? gnd?.id ?? "$RETURN";
        const configuredBatteryLimit = board.kind === "battery" && Number(props.maxCurrentMa) > 0 ? Number(props.maxCurrentMa) : undefined;
        addSource(board, pin.id, returnPin, voltage, "source", true,
          board.kind === "battery" ? configuredBatteryLimit : channel ? channel.maxCurrentA * 1000 : source?.maxCurrentMa,
          configuredBatteryLimit !== undefined || channel || board.kind === "psu" && Number(props.maxCurrentA) > 0 ? "configured" : "estimate", channel?.id ?? source?.railId ?? pin.id);
      }
    } else if (isPartController(board) && gnd) {
      const five = board.pins.find(pin => pin.role === "power_5v"), db = getBoardDatabaseEntry(board.template);
      if (usbRequested(board) && !diagram.wires.some(w => [w.fromRef, w.toRef].some(ref => diagram.pinMap.get(ref)?.boardId === board.id && diagram.pinMap.get(ref)?.role === "usb_power"))) {
        addSource(board, five?.id ?? "$USB", gnd.id, 5, "source", true, db?.electrical?.railOutputMaxMa?.["5v"] ?? 500, "estimate", "implicit-usb");
      }
      for (const role of ["power_3v3", "power_5v"] as const) {
        const pin = board.pins.find(pin => pin.role === role);
        if (!pin) continue;
        // The ordinary 5V contact is a conductor when USB supplies it; otherwise it may be a legacy regulated rail.
        if (role === "power_5v" && usbRequested(board)) continue;
        addSource(board, pin.id, gnd.id, role === "power_3v3" ? 3.3 : 5, "legacy-rail", false,
          db?.electrical?.railOutputMaxMa?.[role === "power_3v3" ? "3v3" : "5v"], db?.electrical?.railOutputMaxMa?.[role === "power_3v3" ? "3v3" : "5v"]!==undefined?db.electrical.ratingBasis??"documented":"estimate", role);
      }
      for (const pin of board.pins) if (isPartGpioPin(board, pin) && input.gpioDrive[pin.ref] === "high") {
        addSource(board, pin.id, gnd.id, board.voltage?.min || 3.3, "legacy-rail", false, undefined, "estimate", `gpio:${pin.id}`);
      }
    }
  }
  const controlledRequirements=new Map<string,{positive:string;negative:string}>();
  if(voltage)for(const board of diagram.boards){
    const outputs=getPartDefinition(board)?.power?.dependentSources?.(board,input,id=>voltage(`${board.id}.${id}`),{terminalConnected:(id,options)=>terminalConnected?.(board,id,options)??diagram.wires.some(w=>w.fromRef===`${board.id}.${id}`||w.toRef===`${board.id}.${id}`)})??[];
    for(const [index,output]of outputs.entries()){
      if(![output.pinId,output.returnPinId,output.supplyPinId,output.supplyReturnPinId].every(id=>board.pins.some(pin=>pin.id===id&&!pin.unused))||output.pinId===output.returnPinId||output.supplyPinId===output.supplyReturnPinId||!Number.isFinite(output.voltageV)||output.voltageV<=0||output.maxCurrentMa!==undefined&&(!Number.isFinite(output.maxCurrentMa)||output.maxCurrentMa<0))throw new Error(`Invalid controlled output boundary on ${board.id}.`);
      const railId=`controlled:${output.pinId}:${output.returnPinId}:${index}`;
      addSource(board,output.pinId,output.returnPinId,output.voltageV,'dependent-output',false,output.maxCurrentMa,'configured',railId);
      controlledRequirements.set(`${board.id}:${railId}`,{positive:`${board.id}.${output.supplyPinId}`,negative:`${board.id}.${output.supplyReturnPinId}`});
    }
  }
  const sourceForPort = (boardId: string, pinId: string) => candidates.find(source => source.boardId === boardId && source.pinId === pinId);
  for (const wire of diagram.wires) {
    const a = diagram.pinMap.get(wire.fromRef)!, b = diagram.pinMap.get(wire.toRef)!;
    const bundled = a.role === b.role && (a.role === "usb_power" || a.role === "barrel_power");
    const disabledUsb = bundled && a.role === "usb_power" && [a, b].some(pin => {
      const board = diagram.boardMap.get(pin.boardId)!;
      return hasPartControl(board,"usbPower") && input.mcuUsbPower?.[board.id] === false;
    });
    if (disabledUsb) continue;
    connect(a.ref, b.ref, wire.id);
    if (bundled) {
      const ar = getPartCableReturn(diagram.boardMap.get(a.boardId)!, a.id)?.ref ?? sourceForPort(a.boardId, a.id)?.returnRef;
      const br = getPartCableReturn(diagram.boardMap.get(b.boardId)!, b.id)?.ref ?? sourceForPort(b.boardId, b.id)?.returnRef;
      if (ar && br) connect(ar, br, wire.id);
    }
  }
  for (const board of diagram.boards) {
    const profile = resolvePowerProfile(board);
    const pairs = profile ? [...getPartBonds(board),...(profile.kind==="system"?profile.connections.map(c=>[c.fromPinId,c.toPinId]as const):[])] : getPartPowerConnections(board, input);
    const approximate = !profile && getPartDefinition(board)?.category === "passive" && !getPartDefinition(board)?.controls?.switch;
    for (const [a, b] of pairs) connect(`${board.id}.${a}`, `${board.id}.${b}`, undefined, approximate);
    if(voltage)for(const [a,b]of getPartDefinition(board)?.power?.liveConnections?.(board,input,id=>voltage(`${board.id}.${id}`),{terminalConnected:(id,options)=>terminalConnected?.(board,id,options)??diagram.wires.some(w=>w.fromRef===`${board.id}.${id}`||w.toRef===`${board.id}.${id}`)})??[]){
      if(a===b||![a,b].every(id=>board.pins.some(pin=>pin.id===id&&!pin.unused)))throw new Error(`Invalid live conduction path on ${board.id}.`);
      connect(`${board.id}.${a}`,`${board.id}.${b}`);
    }
    // Nominal availability follows the forward direction only. Actual diode drop
    // and selector thresholds are solved by the live model; planning is provisional.
    if(profile?.kind==="system")for(const path of profile.inputPaths??[]){
      const from=`${board.id}.${path.fromPinId}`,to=`${board.id}.${path.toPinId}`;
      adjacency.set(from,[...(adjacency.get(from)??[]),{ref:to,approximate:true}]);
    }
    if (!profile && !getPartSimulation(board)) {
      const gnds = board.pins.filter(pin => pin.role === "gnd");
      for (const pin of gnds.slice(1)) connect(gnds[0]!.ref, pin.ref);
      for (const [a, b] of getControllerRailConnections(board)) connect(`${board.id}.${a}`, `${board.id}.${b}`);
    }
    if (!profile && isPartController(board) && usbRequested(board)) {
      const usb = board.pins.find(pin => pin.role === "usb_power"), five = board.pins.find(pin => pin.role === "power_5v");
      if (usb && five) connect(usb.ref, five.ref);
    }
  }
  const enabled = new Set(candidates.filter(source => source.primary).map(source => source.id));
  const positiveBlock = new Set(diagram.boards.flatMap(board => {
    const profile = resolvePowerProfile(board);
    return [...board.pins.filter(pin => pin.role === "gnd").map(pin => pin.ref),
      ...getPowerProfileLoads(board).map(load=>`${board.id}.${load.returnPinId}`),...getPowerProfileConverters(board).flatMap(stage=>[`${board.id}.${stage.input.returnPinId}`,`${board.id}.${stage.output.returnPinId}`])];
  }));
  const returnBlock = new Set(diagram.boards.flatMap(board => {
    const profile = resolvePowerProfile(board);
    return [...board.pins.filter(pin => pin.role.startsWith("power_") || pin.role === "usb_power" || pin.role === "barrel_power").map(pin => pin.ref),
      ...getPowerProfileLoads(board).map(load=>`${board.id}.${load.pinId}`),...getPowerProfileConverters(board).flatMap(stage=>[`${board.id}.${stage.input.pinId}`,`${board.id}.${stage.output.pinId}`])];
  }));
  const walk = (start: string, blocked: Set<string>, includeSources = false) => {
    const refs = new Set<string>(), wireIds = new Set<string>(), queue = [start];
    for (let i = 0; i < queue.length; i++) {
      const ref = queue[i]!;
      if (refs.has(ref) || blocked.has(ref)) continue;
      refs.add(ref);
      for (const edge of adjacency.get(ref) ?? []) { if (edge.wireId) wireIds.add(edge.wireId); if (!refs.has(edge.ref)) queue.push(edge.ref); }
      if (includeSources) for (const source of candidates) {
        if (!enabled.has(source.id)) continue;
        if (source.pinRef === ref) queue.push(source.returnRef);
        if (source.returnRef === ref) queue.push(source.pinRef);
      }
    }
    return { refs, wireIds };
  };
  const matches = (pinRef: string, returnRef: string, exclude: Set<string>) => candidates.filter(source => {
    if (exclude.has(source.id) || !enabled.has(source.id)) return false;
    const blockedPositive = new Set([...positiveBlock, source.returnRef, returnRef]);
    const blockedReturn = new Set([...returnBlock, source.pinRef, pinRef]);
    blockedPositive.delete(source.pinRef); blockedPositive.delete(pinRef);
    blockedReturn.delete(source.returnRef); blockedReturn.delete(returnRef);
    return walk(source.pinRef, blockedPositive).refs.has(pinRef) && walk(source.returnRef, blockedReturn).refs.has(returnRef);
  });
  function canEnable(source: AvailablePowerSource): boolean {
    const requirement=controlledRequirements.get(source.id);
    if(requirement)return matches(requirement.positive,requirement.negative,new Set([source.id])).length>0;
    const board = diagram.boardMap.get(source.boardId)!;
    const profile = resolvePowerProfile(board);
    const stage=getPowerProfileConverter(board,source.id.slice(board.id.length+1));
    if(source.kind==='charger'&&profile?.kind==='system'&&profile.charger){const p=profile.charger;return matches(`${board.id}.${p.inputPinId}`,`${board.id}.${p.returnPinId}`,new Set([source.id])).some(s=>s.voltageV>=p.model.inputStartV&&s.voltageV<=p.model.maxInputV);}
    if (source.kind === "converter" && stage) {
      const inputSource = matches(`${board.id}.${stage.input.pinId}`, `${board.id}.${stage.input.returnPinId}`, new Set([source.id]))[0];
      return Boolean(inputSource && inputSource.voltageV >= stage.input.minVoltageV && inputSource.voltageV <= stage.input.maxVoltageV &&
        (stage.dropoutBehavior==="track-input"&&inputSource.voltageV>stage.dropoutV || stage.topology!=="linear"&&stage.dropoutV <= 0 || inputSource.voltageV >= stage.output.voltageV + stage.dropoutV));
    }
    if(source.kind==="logic-output"&&profile?.kind==="system"&&profile.logic){const logic=profile.logic;return matches(`${board.id}.${logic.supplyPinId}`,`${board.id}.${logic.returnPinId}`,new Set([source.id])).some(upstream=>upstream.voltageV>=logic.minVoltageV&&upstream.voltageV<=logic.maxVoltageV);}
    if (isPartController(board) && usbRequested(board)) {
      // An explicit wired USB source still needs to be enabled.
      const usb = board.pins.find(pin => pin.role === "usb_power");
      if (!usb || !diagram.wires.some(w => w.fromRef === usb.ref || w.toRef === usb.ref)) return true;
      const ground = firstGround(board);
      if (ground && matches(usb.ref, ground.ref, new Set([source.id])).length) return true;
    }
    const ground = firstGround(board);
    if (!ground) return false;
    const allowed = getPartDefinition(board)?.power?.inputPins;
    return board.pins.some(pin => (allowed ? allowed.includes(pin.id) : ["power_vin", "power_5v", "power_3v3", "barrel_power"].includes(pin.role)) &&
      matches(pin.ref, ground.ref, new Set(candidates.filter(s => s.boardId === board.id && !s.primary).map(s => s.id))).length > 0);
  }
  // Monotone activation prevents a chain of converters from generating power from itself.
  for (let pass = 0; pass < candidates.length; pass++) {
    let changed = false;
    for (const source of candidates) if (!enabled.has(source.id) && canEnable(source)) { enabled.add(source.id); changed = true; }
    if (!changed) break;
  }
  const activeSources = () => candidates.filter(source => enabled.has(source.id));
  const findSupplies = (pinRef: string, returnRef: string, excludeIds: readonly string[] = []) => {
    const found = matches(pinRef, returnRef, new Set(excludeIds));
    // A primary supply directly feeding a same-voltage legacy rail is the actual source.
    return found.some(source => source.primary) ? found.filter(source => source.primary) : found;
  };
  const findSupply = (pinRef: string, returnRef: string, excludeIds: readonly string[] = []) => {
    const found = findSupplies(pinRef, returnRef, excludeIds);
    return found.length === 1 ? found[0]! : null;
  };
  const supplyPath = (sourceId: string, pinRef: string, returnRef: string) => {
    const source = candidates.find(item => item.id === sourceId);
    const trace = (start: string, target: string, blocked: Set<string>) => {
      const queue = [start], seen = new Set<string>(), previous = new Map<string, { from: string; edge: Edge }>();
      for (let i = 0; i < queue.length; i++) {
        const ref = queue[i]!; if (seen.has(ref) || blocked.has(ref)) continue; seen.add(ref);
        if (ref === target) break;
        for (const edge of adjacency.get(ref) ?? []) if (!seen.has(edge.ref) && !blocked.has(edge.ref) && !previous.has(edge.ref)) { previous.set(edge.ref, { from: ref, edge }); queue.push(edge.ref); }
      }
      const wireIds: string[] = []; let approximate = false, cursor = target;
      if (!seen.has(target)) return { wireIds, approximate, connected: false };
      while (cursor !== start) { const step = previous.get(cursor); if (!step) break; if (step.edge.wireId) wireIds.push(step.edge.wireId); approximate ||= Boolean(step.edge.approximate); cursor = step.from; }
      return { wireIds, approximate, connected: true };
    };
    if (!source) return { wireIds: [] as string[], approximate: false };
    const bp = new Set([...positiveBlock, source.returnRef, returnRef]), br = new Set([...returnBlock, source.pinRef, pinRef]);
    bp.delete(source.pinRef); bp.delete(pinRef); br.delete(source.returnRef); br.delete(returnRef);
    const a = trace(source.pinRef, pinRef, bp), b = trace(source.returnRef, returnRef, br);
    return { wireIds: [...new Set([...a.wireIds, ...b.wireIds])], approximate: a.approximate || b.approximate };
  };
  const hasClosedSupplyPath = (pinRef: string, returnRef: string) => {
    const activeNow = activeSources();
    if (!activeNow.length) return false;
    if(matches(pinRef,returnRef,new Set()).length)return true;
    const reached = walk(pinRef, new Set(), true);
    return reached.refs.has(returnRef) && activeNow.some(source => reached.refs.has(source.pinRef) && reached.refs.has(source.returnRef));
  };
  return { sources: activeSources(), findSupply, findSupplies, hasClosedSupplyPath, supplyPath, walk: (ref: string, blocked: readonly string[] = []) => walk(ref, new Set(blocked)) };
}

export interface PowerAccountingIssue { boardId?: string; code: string; message: string }
export interface UnknownAccountingLoad { boardId: string; boardName: string; reason: string }
export interface PowerLoadAccount {
  id: string; boardId: string; boardName: string; pinId: string; returnPinId: string;
  sourceId?: string; status: "connected" | "disconnected" | "invalid" | "unknown";
  voltageV?: number; typicalMa?: number; peakMa?: number; typicalMw?: number; peakMw?: number;
  basis: PowerDataBasis; modeId?: string; modelType?: string; evidence?: PowerProfile["evidence"];
  wireIds?: string[];
}
export interface PowerSourceAccount extends AvailablePowerSource {
  typicalMa: number; peakMa: number; typicalMw: number; peakMw: number;
  complete: boolean; loadIds: string[]; evidence?: PowerProfile["evidence"];
  wireIds?: string[]; unknownLoadIds?: string[];
  upstreamSourceId?: string; dependentSourceIds?: string[];
}
export interface PowerAccountingReport {
  sources: PowerSourceAccount[]; loads: PowerLoadAccount[]; unknownLoads: UnknownAccountingLoad[];
  issues: PowerAccountingIssue[]; typicalInputMw: number; peakInputMw: number; complete: boolean;
}

/** Nominal rating-based scenarios. Distinct from the live nodal operating point. */
export function computePowerAccounting(diagram: NormalizedDiagram, input: SimulationInputState): PowerAccountingReport {
  diagram=resolveManagedDiagram(diagram,input);
  const available = buildPowerAvailability(diagram, input);
  const sources: PowerSourceAccount[] = available.sources.map(source => ({ ...source,
    typicalMa: 0, peakMa: 0, typicalMw: 0, peakMw: 0, complete: source.kind !== "legacy-rail", loadIds: [],
    evidence: resolvePowerProfile(diagram.boardMap.get(source.boardId)!)?.evidence,
  }));
  const byId = new Map(sources.map(source => [source.id, source]));
  const loads: PowerLoadAccount[] = [], unknownLoads: UnknownAccountingLoad[] = [], issues: PowerAccountingIssue[] = [];
  const unknown = (board: NormalizedBoard, reason: string) => {
    if (!unknownLoads.some(load => load.boardId === board.id && load.reason === reason)) unknownLoads.push({ boardId: board.id, boardName: board.name, reason });
  };
  const issue = (boardId: string, code: string, message: string) => {
    if (!issues.some(item => item.boardId === boardId && item.code === code && item.message === message)) issues.push({ boardId, code, message });
  };
  const allocate = (board: NormalizedBoard, account: PowerLoadAccount, calculate: (volts: number) => { typicalMa: number; peakMa: number },
    range?: { minVoltageV: number; maxVoltageV: number }) => {
    const pinRef = `${board.id}.${account.pinId}`, returnRef = `${board.id}.${account.returnPinId}`;
    const supply = available.findSupply(pinRef, returnRef);
    if (!available.hasClosedSupplyPath(pinRef, returnRef)) { account.status = "disconnected"; loads.push(account); return; }
    if (!supply) {
      account.status = "invalid"; loads.push(account); unknown(board, "Supply allocation is ambiguous or requires an unsupported series/source topology.");
      issue(board.id, "ambiguous-supply", `Cannot allocate ${board.name}.${account.pinId} to a unique nominal source/return pair.`); return;
    }
    account.sourceId = supply.id; account.voltageV = supply.voltageV;
    const sourceAccount = byId.get(supply.id)!;
    sourceAccount.loadIds.push(account.id);
    const path = available.supplyPath(supply.id, pinRef, returnRef);
    account.wireIds = path.wireIds;
    sourceAccount.wireIds = [...new Set([...(sourceAccount.wireIds ?? []), ...account.wireIds])];
    if (path.approximate) {
      sourceAccount.complete = false;
      issue(board.id, "nominal-path-drop", `The nominal planning voltage at ${board.name}.${account.pinId} crosses a resistive path; use the live DC result for its actual voltage/current.`);
    }
    if (range && (supply.voltageV < range.minVoltageV || supply.voltageV > range.maxVoltageV)) {
      account.status = "invalid"; loads.push(account); unknown(board, "Supply voltage is outside the declared profile operating range.");
      byId.get(supply.id)!.complete = false;
      sourceAccount.unknownLoadIds = [...new Set([...(sourceAccount.unknownLoadIds ?? []), board.id])];
      issue(board.id, "profile-voltage-range", `${supply.voltageV}V at ${board.name}.${account.pinId} is outside ${range.minVoltageV}–${range.maxVoltageV}V.`); return;
    }
    const current = calculate(supply.voltageV);
    account.status = "connected";
    Object.assign(account, current, { typicalMw: current.typicalMa * supply.voltageV, peakMw: current.peakMa * supply.voltageV });
    loads.push(account);
  };
  for (const board of diagram.boards) {
    const profile = resolvePowerProfile(board), def = getPartDefinition(board), db = getBoardDatabaseEntry(board.template);
    if(profile?.kind==='system'&&(profile.charger||profile.protection)){
      unknown(board,'Stateful charging/protection current requires the live operating point and timed scenario; zero nominal demand is not inferred.');
      issue(board.id,'dynamic-power-model','Use live source currents and a timed scenario for charging/protection behavior.');
    }
    if(def?.power?.dependentSources||def?.power?.liveConnections){unknown(board,'Controlled output loading requires the live operating point; a zero nominal output demand is not inferred.');issue(board.id,'dynamic-power-model','Use live source watts or a timed scenario for controlled output loading.');}
    const conflicts=conflictingProfilePowerInputs(diagram,board,input,available.sources);
    if(conflicts.length){unknown(board,`Mutually exclusive supply inputs are simultaneously connected: ${conflicts.join(', ')}.`);issue(board.id,'exclusive-power-inputs','This assembly requires a single selected supply method. Multiple external feeds are outside its modeled conditions.');}
    if (profile?.kind === "converter") continue;
    if (profile?.kind === "reference") {
      unknown(board, profile.reason ?? "Reference-only: consumption and DC behavior are unspecified.");
      loads.push({ id: `${board.id}:reference`, boardId: board.id, boardName: board.name, pinId: "", returnPinId: "", status: "unknown", basis: profile.evidence?.basis ?? "configured", evidence: profile.evidence });
      continue;
    }
    if (profile?.kind === "load" || profile?.kind === "system") {
      for (const load of getPowerProfileLoads(board)) {
        const account:PowerLoadAccount={
        id: `${board.id}:${load.id}`, boardId: board.id, boardName: board.name, pinId: load.pinId, returnPinId: load.returnPinId,
        status: "disconnected", basis: profile.evidence?.basis ?? "configured", evidence: profile.evidence, modeId: profile.selectedMode, modelType: load.model.type,
        };
        allocate(board,account, volts => {
        const model = load.model;
        if(model.type==="unknown")return {typicalMa:0,peakMa:0};
        return model.type === "constant-current" ? { typicalMa: model.typicalMa, peakMa: model.peakMa }
          : model.type === "resistance" ? { typicalMa: volts / model.resistanceOhms * 1000, peakMa: volts / model.resistanceOhms * 1000 }
            : { typicalMa: model.typicalMw / volts, peakMa: model.peakMw / volts };
      }, load);
        if(load.model.type==="unknown"&&account.status==="connected") {account.status="unknown";delete account.typicalMa;delete account.peakMa;delete account.typicalMw;delete account.peakMw;unknown(board,load.model.reason);if(account.sourceId)byId.get(account.sourceId)!.complete=false;}
      }
      continue;
    }
    // Sources and ideal contacts carry other loads; they do not acquire a fabricated self-load.
    if (sources.some(source => source.boardId === board.id && source.primary) && !isPartController(board) || def?.category === "connector" || def?.controls?.switch) continue;
    const declared = getPartPowerLoads(board);
    if (def?.power?.loads) {
      for (const [index, load] of declared.entries()) {
        const ret = getPartCableReturn(board, load.pinId);
        if (!ret) { unknown(board, `No return was declared for planning load ${load.pinId}.`); continue; }
        allocate(board, { id: `${board.id}:declared:${index}`, boardId: board.id, boardName: board.name,
          pinId: load.pinId, returnPinId: ret.id, status: "disconnected", basis: "configured", modelType: "declared-current" }, () => load);
      }
      continue;
    }
    const draw = def?.power?.draw?.(board) ?? (typeof db?.electrical?.typicalMa === "number" && typeof db.electrical.peakMa === "number"
      ? { typicalMa: db.electrical.typicalMa, peakMa: db.electrical.peakMa } : null);
    if (draw) {
      const allowed = def?.power?.inputPins;
      const inputs = board.pins.filter(pin => !pin.unused && (allowed ? allowed.includes(pin.id) || pin.role === "usb_power" || pin.role === "barrel_power" :
        ["power_vcc", "power_vin", "power_5v", "power_3v3", "usb_power", "barrel_power"].includes(pin.role) &&
        !sources.some(source => source.boardId === board.id && !source.primary && source.pinRef === pin.ref)));
      const valid = inputs.flatMap(pin => { const ret = getPartCableReturn(board, pin.id); return ret && available.findSupply(pin.ref, ret.ref) ? [{ pin, ret }] : []; });
      // A single whole-board number cannot be charged independently to several supplies.
      const unique = new Map(valid.map(port => [available.findSupply(port.pin.ref, port.ret.ref)!.id, port]));
      if (unique.size !== 1) {
        if (unique.size > 1) { unknown(board, "Whole-board current has no per-input allocation across multiple supplied rails."); issue(board.id, "legacy-multi-input", `Declare per-input loads for ${board.name}.`); }
        else loads.push({ id: `${board.id}:legacy`, boardId: board.id, boardName: board.name, pinId: inputs[0]?.id ?? "", returnPinId: "", status: "disconnected", basis: db?.electrical?.ratingBasis ?? "configured" });
        continue;
      }
      const { pin, ret } = [...unique.values()][0]!;
      allocate(board, { id: `${board.id}:legacy`, boardId: board.id, boardName: board.name, pinId: pin.id,
        returnPinId: ret.id, status: "disconnected", basis: db?.electrical?.ratingBasis ?? "configured", modelType: "legacy-current-rating" }, () => draw);
      continue;
    }
    if (getPartSimulation(board) || def?.sharedSimulation) unknown(board, "No rating-based planning data; the live DC model covers this component separately.");
    else unknown(board, "No consumption profile or declared current data; electrical demand is unspecified.");
  }

  const childConverters = new Map<string, string[]>();
  for (const source of sources) {
    const board = diagram.boardMap.get(source.boardId)!, profile = resolvePowerProfile(board);
    if (source.kind === "legacy-rail") issue(board.id, "legacy-conversion", `The conversion/own-consumption model behind ${board.name}.${source.pinId} is unspecified; its output is excluded from system-input totals.`);
    const converter=getPowerProfileConverter(board,source.id.slice(board.id.length+1));
    const logic=source.kind==="logic-output"&&profile?.kind==="system"?profile.logic:undefined;
    const input=converter?.input??(logic?{pinId:logic.supplyPinId,returnPinId:logic.returnPinId}:undefined);
    if(!input)continue;
    const upstream = available.findSupply(`${board.id}.${input.pinId}`, `${board.id}.${input.returnPinId}`, [source.id]);
    if (!upstream) { source.complete = false; unknown(board, "Converter input cannot be allocated to a unique source."); continue; }
    source.upstreamSourceId = upstream.id;
    const upstreamAccount = byId.get(upstream.id)!;
    upstreamAccount.dependentSourceIds = [...(upstreamAccount.dependentSourceIds ?? []), source.id];
    const path = available.supplyPath(upstream.id, `${board.id}.${input.pinId}`, `${board.id}.${input.returnPinId}`);
    source.wireIds = [...new Set([...(source.wireIds ?? []), ...path.wireIds])];
    upstreamAccount.wireIds = [...new Set([...(upstreamAccount.wireIds ?? []), ...path.wireIds])];
    if (path.approximate) { source.complete = false; upstreamAccount.complete = false; issue(board.id, "nominal-path-drop", `Converter ${board.name} input crosses a resistive path; nominal planning omits its voltage drop.`); }
    childConverters.set(upstream.id, [...(childConverters.get(upstream.id) ?? []), source.id]);
  }
  // Unknown loads are attached conservatively to rails reaching a declared supply/return pair.
  for (const item of unknownLoads) {
    const board = diagram.boardMap.get(item.boardId)!;
    const ports = board.pins.filter(pin => ["power_vcc", "power_vin", "power_5v", "power_3v3", "usb_power", "barrel_power"].includes(pin.role));
    for (const port of ports) {
      const ret = getPartCableReturn(board, port.id);
      if (!ret) continue;
      for (const source of available.findSupplies(port.ref, ret.ref)) {
        const account = byId.get(source.id)!; account.complete = false;
        account.unknownLoadIds = [...new Set([...(account.unknownLoadIds ?? []), item.boardId])];
      }
    }
  }
  const completed = new Set<string>();
  const total = (source: PowerSourceAccount, trail = new Set<string>()) => {
    if (completed.has(source.id)) return;
    if (trail.has(source.id)) { source.complete = false; issue(source.boardId, "conversion-cycle", "Converter supply cycle has no independently resolved power balance."); return; }
    const next = new Set(trail).add(source.id);
    for (const id of source.loadIds) { const load = loads.find(load => load.id === id)!; source.typicalMw += load.typicalMw ?? 0; source.peakMw += load.peakMw ?? 0; }
    for (const childId of childConverters.get(source.id) ?? []) {
      const child = byId.get(childId)!; total(child, next);
      const board=diagram.boardMap.get(child.boardId)!;
      const converter=getPowerProfileConverter(board,child.id.slice(board.id.length+1));
      if(converter){
        const typicalEfficiency=converterEfficiencyAtCurrent(converter.characteristics,child.typicalMa,converter.efficiency),peakEfficiency=converterEfficiencyAtCurrent(converter.characteristics,child.peakMa,converter.efficiency);
        source.typicalMw += source.voltageV*converterInputCurrentMa(source.voltageV,child.voltageV,child.typicalMa,typicalEfficiency.efficiency,converter.quiescentMa,converter.topology);
        source.peakMw += source.voltageV*converterInputCurrentMa(source.voltageV,child.voltageV,child.peakMa,peakEfficiency.efficiency,converter.quiescentMa,converter.topology);
        if(child.typicalMa>.01&&!typicalEfficiency.withinRange||child.peakMa>.01&&!peakEfficiency.withinRange){source.complete=false;issue(board.id,"efficiency-curve-range","Nominal demand is outside the supplied efficiency curve.");}
      }else if(child.kind==="logic-output"){source.typicalMw+=child.typicalMw;source.peakMw+=child.peakMw;source.complete=false;issue(board.id,"gpio-driver-approximation","Nominal GPIO planning uses logic-rail voltage; the live DC driver includes its configured output resistance.");}
      source.complete &&= child.complete;
      source.wireIds = [...new Set([...(source.wireIds ?? []), ...(child.wireIds ?? [])])];
      source.unknownLoadIds = [...new Set([...(source.unknownLoadIds ?? []), ...(child.unknownLoadIds ?? [])])];
    }
    source.typicalMa = source.typicalMw / source.voltageV; source.peakMa = source.peakMw / source.voltageV;
    if (source.limitMa !== undefined && source.peakMa > source.limitMa) issue(source.boardId, "source-current-limit", `${source.boardName}.${source.pinId} nominal peak ${source.peakMa.toFixed(2)}mA exceeds the declared ${source.limitMa}mA limit.`);
    completed.add(source.id);
  };
  for (const source of sources) total(source);
  const primary = sources.filter(source => source.primary);
  return { sources, loads, unknownLoads, issues, typicalInputMw: primary.reduce((sum, source) => sum + source.typicalMw, 0),
    peakInputMw: primary.reduce((sum, source) => sum + source.peakMw, 0), complete: !unknownLoads.length && !issues.length && sources.every(source => source.complete) };
}
