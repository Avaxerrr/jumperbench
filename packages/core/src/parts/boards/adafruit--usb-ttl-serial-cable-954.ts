import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";
import {usbTtlModel} from './deviceSoftwareModels.js';
import {installDeviceSoftwareModel,numeric} from './installDeviceSoftwareModel.js';
import {usbTtlControlledOutputs} from './controlledOutputSources.js';

/** Primary references:
 * https://www.adafruit.com/product/954
 */
export const board: BoardDatabaseEntry = {
  powerSupport: {"scope": "reference", "detail": "The exposed red lead is a USB-derived5V output,not the cable input. HostUSBpower,serialbridge variant/outputload and protection path require a source/pass-through model; no implicit power is injected from a reference-only cable.", "sources": ["https://www.adafruit.com/product/954"]},
    id: "adafruit/usb-ttl-serial-cable-954", manufacturer: "Adafruit", model: "USB–TTL Serial Cable #954 (3.3V logic)", sku: "954",
    revision: "PID954 four separate color-coded leads", silkscreenModel: "USB–UART 3.3V", datasheetUrl: "https://www.adafruit.com/product/954",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "package-reference",
        name: "USB–TTL Serial Cable #954 (3.3V logic)", subtitle: "Configured USB boundary and UART levels", kind: "module", voltage: "3.3V",
        pins: {
            left: [
                pin("GND", "GND", {"role":"gnd","row":"BLACK","aliases":["BLACK"]}),
                pin("USB_5V_OUT", "USB_5V_OUT", {"role":"other","row":"RED","voltage":"5V","aliases":["RED"],"note":"USB-derived 5V power OUTPUT, not the UART logic supply. Leave disconnected when powering target separately."}),
                pin("RX", "RX", {"role":"uart_rx","row":"WHITE","voltage":"0V-3.3V","aliases":["WHITE"],"note":"Cable RX input, into USB adapter: connect to target TX."}),
                pin("TX", "TX", {"role":"uart_tx","row":"GREEN","voltage":"0V-3.3V","aliases":["GREEN"],"note":"Cable TX output, out of USB adapter: connect to target RX."}),
            ],
            top: [
                pin("USB", "USB", {"role":"other","row":"USB-A","aliases":["USB_A"],"note":"Physical host USB-A boundary; power is an explicit configured fixture or external feed. UART levels are software stimuli; no physical host connection is made."}),
            ],
        },
    },
    profile: {
        id: "adafruit/usb-ttl-serial-cable-954", name: "USB–TTL Serial Cable #954 (3.3V logic)", manufacturer: "Adafruit", revision: "PID954 four separate color-coded leads",
        mcu: "USB–UART 3.3V", logicVoltage: "3.3V UART; red power wire carries 5V USB, not 3.3V", inputVoltage: "3.3V profile; see individual supply and bus domains",
        memory: "No simulated protocol memory or registers", usb: "Physical USB-A cable; explicit host power fixture and configured UART levels; no automatic host source",
        gpioMaxCurrent: "No board current estimate or guaranteed rail budget; consult the exact circuit and datasheet", strappingPins: [],
        notes: ["Exact Adafruit PID954 four separate socket leads. Black is ground, red USB-derived 5V output, white RX into the adapter, and green TX out of the adapter. Lead placement is an illustrative color-keyed overview, not a fixed four-pin connector.","UART logic is 3.3V CMOS, not RS-232 ±voltage levels and not a 5V UART interface. Cross adapter TX to target RX and adapter RX to target TX; share the appropriate ground.","Red is a 5V output: do not connect it to a target 3.3V pin. Leave it disconnected for a separately powered target unless the exact power arrangement permits it; available current depends on the host USB path.","No DTR/RTS leads are exposed, so this cable does not supply automatic bootloader-reset wiring. Converter chip/driver revisions can vary; no chip or physical device adapter is claimed.","An explicitly configured host USB source or actual wired USB feed powers the software output model. No physical serial console, protocol forwarding, enumeration, firmware flashing or hardware operation is performed.","Schematic overview preserves the declared interface order; dimensions and placement are illustrative. No hardware adapter is supplied."],
        pins: [
            {"keys":["GND","BLACK"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["USB_5V_OUT","RED"],"tags":[{"label":"USB_5V_OUT","category":"system"}],"gpioOutput":false,"note":"USB-derived 5V power OUTPUT, not the UART logic supply. Leave disconnected when powering target separately."},
            {"keys":["RX","WHITE"],"tags":[{"label":"RX","category":"uart"}],"gpioOutput":false,"note":"Cable RX input, into USB adapter: connect to target TX."},
            {"keys":["TX","GREEN"],"tags":[{"label":"TX","category":"uart"}],"gpioOutput":false,"note":"Cable TX output, out of USB adapter: connect to target RX."},
            {"keys":["USB","USB_A"],"tags":[{"label":"USB","category":"system"}],"gpioOutput":false,"note":"Physical host USB-A boundary; power is an explicit configured fixture or external feed. UART levels are software stimuli; no physical host connection is made."},
        ],
    },
};
installDeviceSoftwareModel(board,usbTtlModel,'Explicit host-USB fixture or wired USB-pin boundary, passive red-lead5V path and configured3.3V UART TX idle/logic load with conserved input current.',[
 {key:'hostConnected',label:'Host USB fixture',type:'select',defaultValue:false,options:[{value:'false',label:'Disconnected'},{value:'true',label:'Connected configured host'}],hint:'Explicit host fixture only; a physical USB input feed replaces it.'},numeric('hostVoltageV','Host fixture voltage',5,.001,5.5,'V'),numeric('hostResistanceOhms','Host source resistance',.2,.001,1e6,'Ω'),numeric('cableResistanceOhms','Cable conductor resistance',.1,.001,1e6,'Ω'),{key:'currentData',label:'Bridge current data',type:'select',defaultValue:'unknown',options:[{value:'unknown',label:'Unspecified current'},{value:'configured',label:'Use configured bridge current'}]},numeric('bridgeCurrentMa','Configured own bridge current',10,0,1e6,'mA'),{key:'txLevel',label:'Configured UART TX level',type:'select',defaultValue:'high',options:[{value:'high',label:'High / idle'},{value:'low',label:'Low'},{value:'hi-z',label:'High impedance'}]},numeric('txResistanceOhms','TX output resistance',100,.001,1e9,'Ω')]);
board.powerSupport={scope:'partial-dc',detail:'USB boundary,5V red output and3.3V TX load are modeled. The exact bridge revision/own current is unknown until configured; UART traffic is an explicit software stimulus, not a physical host session.',sources:[board.datasheetUrl!]};
board.definition!.power={usb:false,dependentSources:usbTtlControlledOutputs,characterized:b=>b.props?.currentData==='configured'&&Number.isFinite(Number(b.props.bridgeCurrentMa??10))&&Number(b.props.bridgeCurrentMa??10)>=0,returnPin:()=>"GND",connections:()=>[['USB','USB_5V_OUT']],sources:(b,_input,context)=>['USB','USB_5V_OUT'].map(pinId=>({pinId,railId:'host-usb',voltageV:Number(b.props?.hostVoltageV??5),enabled:(b.props?.hostConnected===true||b.props?.hostConnected==='true')&&context?.terminalConnected('USB',{direct:true})!==true}))};
