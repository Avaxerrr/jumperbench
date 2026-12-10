import { attachEspressifBoardPower } from "./espressifBoardPower.js";
// PCB appearance (coarse reference color, not a footprint): https://docs.espressif.com/projects/esp8266-rtos-sdk/en/latest/_images/esp8266-devkitc-functional-overview.jpg
import { controllerCatalog, type ControllerHeaderPin as H } from "./controllerCatalogProfile.js";
// Exact official V1 archive schematic 2018-08-10 + PCB 2018-05-28, not NodeMCU/Wemos.
// https://documentation.espressif.com/api/resource/doc/file/Kz79kD1G/FILE/ESP8266-DevKitC-V1.0_reference_design_0.zip
// https://documentation.espressif.com/ESP8266-DevKitC_getting_started_guide__en.pdf
// https://documentation.espressif.com/esp-wroom-02u_esp-wroom-02d_datasheet_en.pdf (v2.3, NRND)
// Header ADC is TOUT_EX through R29=220k / R12=82k divider, not bare-chip 1V TOUT.
const j2=["GND","3V3","3V3","EN","GND","14","12","13","15","2","0","GND","5V","GND","GND"];
const j3=["GND","16","GND","TX","RX","GND","4","RST","5","ADC","GND","GND","GND","GND","GND"];
const headers=(names:string[],c:string): H[]=>names.map((label,i)=>{
 const b={id:`${c}_${i+1}`,label,row:`${c}.${i+1}`};
 if(label==="GND")return {...b,role:"gnd",aliases:c==="J2"&&i===0?["GND"]:[]};
 if(label==="3V3")return {...b,role:"power_3v3",voltage:"3.3V",aliases:i===1?["3V3"]:[]};
 if(label==="5V")return {...b,role:"power_5v",voltage:"5V",aliases:["5V"],note:"EXT_5V net. Use only one of USB, external 5V or external 3.3V as specified by Espressif."};
 if(label==="EN"||label==="RST")return {...b,role:"other",voltage:"3.3V",aliases:[label],note:label==="EN"?"Chip enable, active high; pulled up by fitted R11. EN button pulls enable low; this is not GPIO.":"Active-low module reset, separate from EN; R28 pull-up and C4 are not fitted in the reference BOM. Do not use as a GPIO."};
 if(label==="ADC")return {...b,role:"analog",voltage:"3.3V",aliases:["ADC","A0","TOUT_EX"],adc:true,inputOnly:true,gpioOutput:false,note:"Board-level TOUT_EX ADC input, conservative 0–3.3V planning range. Fitted R29=220k series / R12=82k to ground scales 3.3V to about 0.896V at bare-module TOUT (0–1V). It is not a digital GPIO, and divider loading/ADC conversion are not simulated."};
 const n=label==="TX"?1:label==="RX"?3:Number(label);let role:H["role"]=n===1?"uart_tx":n===3?"uart_rx":n===14?"spi_sck":n===12?"spi_miso":n===13?"spi_mosi":n===15?"spi_cs":"gpio";
 const aliases=[String(n),`GPIO${n}`,`IO${n}`,...label==="TX"?["TX","TXD","U0TXD"]:label==="RX"?["RX","RXD","U0RXD"]:[]];
 if(n===12)aliases.push("MISO","HSPI_MISO");if(n===13)aliases.push("MOSI","HSPI_MOSI");if(n===14)aliases.push("SCK","HSPI_CLK");if(n===15)aliases.push("CS","HSPI_CS");
 return {...b,role,voltage:"3.3V",aliases,strapping:[0,2,15].includes(n),note:n===0?"Boot strap: must be high for normal flash boot; Boot button drives low for UART download. Auto-download circuitry also shares this net.":n===2?"Boot strap: preserve high state for normal flash boot; external load must not pull it low at reset.":n===15?"Boot strap: fitted R30=10k pull-down; preserve low state at reset. Also default HSPI CS.":n===13?"Default HSPI MOSI; dial-switch flow-control position also routes UART CTS here.":n===16?"RTC-domain GPIO16, with different peripheral/interrupt behavior from ordinary GPIO; not an ADC. Deep-sleep wake requires a documented external connection to RST.":n===1||n===3?"UART0 shared with fitted CP2102 USB-UART bridge. Avoid opposing external transmitters; ROM boot messages may use UART0.":undefined};
});
export const board=controllerCatalog({ color: "#242629",id:"espressif/esp8266-devkitc-v1-02d-f",manufacturer:"Espressif",model:"ESP8266-DevKitC",revision:"V1 reference schematic 2018-08-10 · ESP-WROOM-02D",sku:"ESP8266-DevKitC-02D-F",chip:"ESP8266EX · Tensilica L106 · up to 160MHz · ESP-WROOM-02D PCB antenna",memory:"2MB SPI flash in the currently documented module; archival BOM has no flash suffix, so verify fitted module",voltage:"3.3V",inputVoltage:"Micro-USB 5V, EXT_5V or external 3.3V; power options mutually exclusive",usb:"Micro-B via CP2102 UART bridge; not native ESP8266 USB",visual:"controller-micro-usb",source:"https://docs.espressif.com/projects/esp8266-rtos-sdk/en/latest/get-started/get-started-devkitc.html",inputPins:["J2_2","J2_3","J2_13","USB"],
 notes:["Legacy compatibility entry: current ESP-WROOM-02D/02U datasheet v2.3 marks the modules not recommended for new designs and recommends ESP8684-WROOM-02C/02UC. The archived DevKitC BOM identifies the module family without an exact flash suffix; do not assume every historical module replacement has identical flash.","Scope: complete J2/J3 15-position female headers and USB power connector from the V1 reference design. No unverified V2 or NodeMCU silkscreen/ADC mapping is substituted.","The reference archive pairs a schematic dated 2018-08-10 with PCB artwork dated 2018-05-28. The separate online guide also pictures a V2-marked board; this catalog ID intentionally selects the audited V1 archive.","Header ADC is divided by fitted 220k/82k resistors; the internal bare-module TOUT 0–1V limit must not be confused with the external ADC header. Profile uses a conservative 3.3V external planning ceiling.","Dial switch: bit1 OFF/bit2 ON for auto download, bit1 ON/bit2 OFF for flow control; never enable both. GPIO13/15 sharing and boot straps constrain wiring.","GPIO6–GPIO11 belong to module flash and are not header contacts. No flash GPIO, NodeMCU D-number mapping, Wi-Fi emulation or hardware/flashing adapter is implied.","The guide's 800mA LDO rating is not an available safe peripheral budget; no whole-board draw or regulator output-load budget is invented."],headers:{left:headers(j2,"J2"),right:headers(j3,"J3"),bottom:[{id:"USB",label:"USB",role:"usb_power",row:"J1",voltage:"5V",aliases:["USB"]}]}});

attachEspressifBoardPower(board, {"exclusiveHeaderSupply": true,
  "source": "https://docs.espressif.com/projects/esp8266-rtos-sdk/en/latest/get-started/get-started-devkitc.html",
  "regulatorName": "Documented800mA5V-to3V3 LDO",
  "regulatorMaxMa": 800,
  "main5v": "J2_13",
  "logic3v3": "J2_2",
  "ground": "J2_1",
  "conditions": "Official V1 carrier profile. USB, EXT_5V and external3V3 are mutually exclusive.800mA is the guide total regulator rating; module/bridge/indicator demand and thermal derating remain unknown.",
  "regulator": "linear"
});
