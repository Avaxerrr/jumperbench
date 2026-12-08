// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { computeDiagram, DEFAULT_SIMULATION_INPUT, normalizeWiringSpec, registerComponent, registerBoardDatabaseEntry } from "@jumperbench/core";
import { moduleExample } from "../../../../core/src/parts/examples/module.example.js";
import { BoardLayer } from "../canvas/BoardLayer.js";
import { PartKindIcon } from "../Icons.js";
import { useSimulationInput } from "../../state/useSimulationInput.js";

const root = document.createElement("div");
document.body.append(root);
afterEach(() => render(null,root));
const iconPath="M2 12h20 M12 2v20";
beforeAll(() => {
  registerComponent({kind:"ui-contract-gpio",label:"Custom GPIO",defaultPins:{left:[{id:"GND",role:"gnd"}],right:[{id:"SIG",role:"gpio"}]},
    controls:{gpio:true,usbPower:true},icon:{paths:[iconPath]}});
  registerBoardDatabaseEntry({...moduleExample.boards![0]!,id:"ui-contract/disabled-mcu",electrical:{typicalMa:1,peakMa:2,hasUsbPower:true},
    spec:{name:"Disabled MCU",kind:"mcu",pins:{left:[{id:"GND",role:"gnd"}],right:[{id:"SIG",role:"gpio"}]}},
    definition:{controls:{gpio:false,usbPower:false},icon:{paths:["M4 4h16v16H4z"]}}});
});
const computed=()=>computeDiagram(normalizeWiringSpec({title:"Control contracts",boards:[{id:"custom",name:"Custom GPIO",kind:"ui-contract-gpio"},{id:"disabled",template:"ui-contract/disabled-mcu"}],wires:[]}));
function props(): Parameters<typeof BoardLayer>[0] {
  return {computed:computed(),lens:"workbench",traceMode:false,simPowered:true,activeTrace:null,simulation:null,simInput:DEFAULT_SIMULATION_INPUT,
    probeMode:false,probeRedPin:null,probeBlackPin:null,dragOffsets:null,activeFilterBoardIds:null,selectedBoardIds:new Set(),highlightedPins:new Set(),
    hoveredPinRef:null,wiringFromRef:null,proposedWireEval:null,allowUnsafeWiring:false,effectiveDragLocked:false,theme:"dark",textPrimary:"#FFFFFF",
    textMuted:"#999999",pinHoleBg:"#111111",pinRing:"#999999",onStartBoardDrag:vi.fn(),onEditBoard:vi.fn(),onOpenBoardInfo:vi.fn(),onEditPin:vi.fn(),
    onHoverPin:vi.fn(),onSetWiringFrom:vi.fn(),onConnectPins:vi.fn(()=>true),onTracePin:vi.fn(),onToggleSimSwitch:vi.fn(),onToggleSimMcuUsb:vi.fn(),
    onCycleSimGpio:vi.fn(),onPlaceSimProbePin:vi.fn()};
}

it("uses registered catalog icons for new families and per-board overrides",()=>{
  render(<PartKindIcon kind="ui-contract-gpio" />,root);
  expect(root.querySelector("path")?.getAttribute("d")).toBe(iconPath);
  render(<PartKindIcon part={{template:"ui-contract/disabled-mcu"}} />,root);
  expect(root.querySelector("path")?.getAttribute("d")).toBe("M4 4h16v16H4z");
});

it("honors GPIO capability flags on canvas clicks for both custom kinds and MCUs",()=>{
  const options=props();
  render(<svg><BoardLayer {...options}/></svg>,root);
  act(()=> { root.querySelector('[data-pin-ref="custom.SIG"]')!.dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:true})); });
  expect(options.onCycleSimGpio).toHaveBeenCalledWith("custom.SIG");
  expect(options.onSetWiringFrom).not.toHaveBeenCalled();
  act(()=> { root.querySelector('[data-pin-ref="disabled.SIG"]')!.dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:true})); });
  expect(options.onCycleSimGpio).toHaveBeenCalledTimes(1);
  expect(options.onSetWiringFrom).toHaveBeenCalledWith("disabled.SIG",expect.anything());
});

it("shows USB controls only when declared and supports mouse and keyboard activation",()=>{
  const options=props();
  render(<svg><BoardLayer {...options}/></svg>,root);
  const control=root.querySelector('[role="button"][aria-label="USB power for Custom GPIO"]')!;
  expect(control.getAttribute("aria-pressed")).toBe("false");
  expect(control.getAttribute("tabindex")).toBe("0");
  expect(root.querySelector('[aria-label="USB power for Disabled MCU"]')).toBeNull();
  act(()=> { control.dispatchEvent(new MouseEvent("click",{bubbles:true})); });
  act(()=> { control.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true})); });
  expect(options.onToggleSimMcuUsb).toHaveBeenCalledTimes(2);
  expect(options.onToggleSimMcuUsb).toHaveBeenCalledWith("custom");
});

it("toggles custom-kind USB overrides both on and off",()=>{
  let controls: ReturnType<typeof useSimulationInput>;
  const diagram=computed();
  function Harness() { controls=useSimulationInput(diagram);return null; }
  act(()=>render(<Harness/>,root));
  act(()=>controls.toggleSimMcuUsb("custom"));
  expect(controls!.simInput.mcuUsbPower?.custom).toBe(true);
  act(()=>controls.toggleSimMcuUsb("custom"));
  expect(controls!.simInput.mcuUsbPower?.custom).toBe(false);
});
