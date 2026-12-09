import { describe,expect,it } from "vitest";
import { computeDiagram,evaluateProposedWire,extractFirmwarePinMap,getBoardConnectors,getBoardDatabaseEntry,isPartGpioPin,lookupPinProfile,normalizeWiringSpec,resolveBoardPin } from "../index.js";
const records=[
  {id:"espressif/esp32-c5-devkitc-1-v1-2-n8r8",left:["3V3","RST","2","3","0","1","6","7","8","9","10","26","25","5V","GND","NC"],right:["GND","11","12","24","23","NC (PSRAM15)","27","4","5","NC","28","GND","14","13","GND","NC"],adc:[1,2,3,4,5,6],straps:[2,3,7,25,26,27,28],rx:12,reserved:15},
  {id:"espressif/esp32-c61-devkitc-1-v2-0-n8r2",left:["3V3","RST","4","5","6","7","0","1","8","29","NC (PSRAM14)","2","3","5V","GND","NC"],right:["GND","11","10","24","23","22","28","27","26","25","9","GND","13","12","GND","NC"],adc:[1,3,4,5],straps:[3,4,7,8,9],rx:10,reserved:14},
];
describe.each(records)("$id",(c)=>{
  const diagram=()=>normalizeWiringSpec({title:"Current Espressif headers",boards:[{id:"m",template:c.id}]});
  it("preserves both official16-position header tables and two distinct USB connectors",()=>{
    const d=diagram(),b=d.boards[0]!;
    for(const[side,expected,header]of [["left",c.left,"J1"],["right",c.right,"J3"]] as const){
      const pins=b.pins.filter(p=>p.side===side);expect(pins.map(p=>p.label)).toEqual(expected);
      expect(pins.map(p=>p.row)).toEqual(expected.map((_,i)=>`${header}.${i+1}`));
    }
    expect(b.pins).toHaveLength(34);
    const placed=computeDiagram(d).boards[0]!,ports=getBoardConnectors(placed);
    expect(ports.map(p=>p.pinId)).toEqual(["USB_UART","USB_NATIVE"]);expect(new Set(ports.map(p=>p.x)).size).toBe(2);
    for(const p of ports){const terminal=placed.pins.find(x=>x.pin.id===p.pinId)!;expect([terminal.x,terminal.y]).toEqual([p.x,p.y]);expect(terminal.connector?.type).toBe("usb-c");}
  });
  it("keeps numeric aliases, UART directions, all current-chip straps and ADC roles exact",()=>{
    const b=diagram().boards[0]!;
    expect(resolveBoardPin(b,"TX")?.id).toBe("GPIO11");expect(resolveBoardPin(b,"TX")?.role).toBe("uart_tx");
    expect(resolveBoardPin(b,"RX")?.id).toBe(`GPIO${c.rx}`);expect(resolveBoardPin(b,"RX")?.role).toBe("uart_rx");
    const gpio=b.pins.filter(p=>/^GPIO/.test(p.id));
    for(const p of gpio)expect(resolveBoardPin(b,p.id.slice(4))?.id).toBe(p.id);
    expect(gpio.filter(p=>lookupPinProfile(b,p)?.strapping).map(p=>Number(p.id.slice(4))).sort((a,b)=>a-b)).toEqual(c.straps);
    expect(gpio.filter(p=>lookupPinProfile(b,p)?.tags.some(t=>t.category==="adc")).map(p=>Number(p.id.slice(4))).sort((a,b)=>a-b)).toEqual(c.adc);
    expect(resolveBoardPin(b,`GPIO${c.reserved}`)).toBeUndefined();
  });
  it("excludes reserved/reset terminals and unsupported language/runtime claims",()=>{
    const d=diagram(),b=d.boards[0]!;
    for(const p of b.pins.filter(p=>p.unused||p.id==="RST"))expect(isPartGpioPin(b,p)).toBe(false);
    expect(getBoardDatabaseEntry(c.id)?.definition?.firmwareExport).toBe(false);
    expect(getBoardDatabaseEntry(c.id)?.hardware).toBeUndefined();
    const wired=normalizeWiringSpec({title:"No unverified export",boards:[{id:"m",template:c.id},{id:"r",kind:"resistor"}],wires:[{from:"m.GPIO0",to:"r.A"}]});
    expect(extractFirmwarePinMap(wired)).toEqual([]);
    expect(evaluateProposedWire(d,"m.5V","m.GPIO0").status).toBe("block");
  });
});
