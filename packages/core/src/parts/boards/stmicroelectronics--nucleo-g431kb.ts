import { withControllerPowerModel, linearRail, diodePath } from "./controllerPowerModels.js";
// PCB appearance (coarse reference color, not a footprint): https://www.st.com/resource/en/user_manual/um2397-stm32g4-nucleo32-board-mb1430-stmicroelectronics.pdf
import { controllerCatalog, type ControllerHeaderPin as H } from "./controllerCatalogProfile.js";
// Exact stock MB1430-G431KBT6-A02: UM2397 Rev2 plus schematic bridge populations.
// https://www.st.com/resource/en/schematic_pack/mb1430-g431kbt6-a02_schematic_internal.pdf
const s = (c: string,n: number,label: string,pad: string,role: H["role"]="gpio",note?: string): H => ({id:`${c}_${n}`,label,role,row:`${c}.${n}`,voltage:"3.3V",aliases:[label,pad],note});
const nc = (c: string,n: number,label: string,note: string): H => ({id:`${c}_${n}`,label,role:"other",row:`${c}.${n}`,aliases:[label],unused:true,note});
const reset = (c: string): H => ({id:`${c}_3`,label:"RESET",role:"other",row:`${c}.3`,voltage:"3.3V",aliases:[`${c}_RESET`,"NRST"],note:"PG10-NRST target reset. Both reset header positions are the same physical net; not a GPIO."});
const left: H[] = [s("CN4",1,"D1","PA9","uart_tx"),s("CN4",2,"D0","PA10","uart_rx"),reset("CN4"),{id:"CN4_4",label:"GND",role:"gnd",row:"CN4.4",aliases:["GND"]},s("CN4",5,"D2","PA12"),s("CN4",6,"D3","PB0"),s("CN4",7,"D4","PB7","i2c_sda","Stock SB2 ties D4/PB7 to A4/PA5. Configure PA5 floating input when using I2C SDA; these are not independent signals."),s("CN4",8,"D5","PA15","i2c_scl","Stock SB3 ties D5/PA15 to A5/PA6. Configure PA6 floating input when using I2C SCL."),s("CN4",9,"D6","PB6"),nc("CN4",10,"D7","Factory SB8 open: physical header position disconnected from PF0; HSE/GPIO rework configurations are outside this profile."),nc("CN4",11,"D8","Factory SB11 open: physical header position disconnected from PF1; no PF1 alias in stock profile."),s("CN4",12,"D9","PA8"),s("CN4",13,"D10","PA11"),s("CN4",14,"D11","PB5","spi_mosi"),s("CN4",15,"D12","PB4","spi_miso")];
const right: H[] = [
 {id:"CN3_1",label:"VIN",role:"power_vin",row:"CN3.1",voltage:"7V-12V",aliases:["VIN"]}, {id:"CN3_2",label:"GND",role:"gnd",row:"CN3.2"},reset("CN3"),{id:"CN3_4",label:"5V",role:"power_5v",row:"CN3.4",voltage:"5V",aliases:["5V"]},
 {...s("CN3",5,"A7","PA2","analog","Also ST-LINK virtual COM USART2 TX through SB1; do not treat as an unshared analog input."),adc:true},
 {...s("CN3",6,"A6","PA7","analog"),adc:true},
 {...s("CN3",7,"A5","PA6","analog","Stock SB3 also joins PA15/D5/I2C SCL to this terminal. Keep the unused processor pad floating."),adc:true},
 {...s("CN3",8,"A4","PA5","analog","Stock SB2 also joins PB7/D4/I2C SDA to this terminal. Keep the unused processor pad floating."),adc:true},
 {...s("CN3",9,"A3","PA4","analog"),adc:true},nc("CN3",10,"A2","Factory SB14 open: A2 disconnected from PA3, which is shared with ST-LINK virtual COM RX. No PA3 alias in the stock assembly."),
 {...s("CN3",11,"A1","PA1","analog"),adc:true},{...s("CN3",12,"A0","PA0","analog"),adc:true},
 {id:"CN3_13",label:"AREF",role:"other",row:"CN3.13",voltage:"3.3V",aliases:["AREF","AVDD"],note:"VDDA supplied from 3.3V through fitted L1 ferrite; external reference injection requires board modification."},
 {id:"CN3_14",label:"3V3",role:"power_3v3",row:"CN3.14",voltage:"3.3V",aliases:["3V3"]},s("CN3",15,"D13","PB3","spi_sck","Stock user LED LD2 is PB8 via SB7, not this PB3 header pin. SB6 reroutes the LED only after modification; PB3 can also share SWO.")
];
left[0]!.aliases!.push("TX");left[1]!.aliases!.push("RX");left[6]!.aliases!.push("SDA");left[7]!.aliases!.push("SCL");
left[13]!.aliases!.push("MOSI","SPI3_MOSI");left[14]!.aliases!.push("MISO","SPI3_MISO");right[14]!.aliases!.push("SCK","SPI3_SCK");
const baseBoard = controllerCatalog({ color: "#F2F1E9",id:"stmicroelectronics/nucleo-g431kb-mb1430-a02",manufacturer:"STMicroelectronics",model:"STM32 NUCLEO-G431KB",revision:"MB1430-G431KBT6-A02 · stock solder bridges",sku:"NUCLEO-G431KB",chip:"STM32G431KBT6U · Arm Cortex-M4F · 170MHz",memory:"128KB flash · 32KB SRAM",voltage:"3.3V",inputVoltage:"USB 5V or documented external supply; VIN planning range 7–12V",usb:"STLINK-V3E Micro-B; UART bridge is USART2 PA2/PA3, not header D0/D1 USART1",visual:"controller-micro-usb",source:"https://www.st.com/resource/en/user_manual/um2397-stm32g4-nucleo32-board-mb1430-stmicroelectronics.pdf",referenceOnly:true,
 ties:[["CN3_3","CN4_3"],["CN3_7","CN4_8"],["CN3_8","CN4_7"],["CN3_13","CN3_14"]],
 notes:["Scope: two 15-position Arduino Nano headers plus USB connector reference; ST-LINK, jumpers and other pads are omitted.","Factory HSI clock configuration leaves SB8/SB11 open, so D7/D8 are disconnected; SB14 leaves A2 disconnected. The bare MCU alternate-function table does not describe these stock header connections.","SB2/SB3 fitted: A4/PA5 is physically tied to D4/PB7 and A5/PA6 to D5/PA15. This reference model preserves the passive ties without generating conflicting processor outputs.","Stock user LED route is PB8/SB7. D13 is PB3 on the physical header. Do not assume Arduino Nano LED or pin mapping from the board outline."],headers:{left,right,bottom:[{id:"USB",label:"USB",role:"usb_power",row:"CN1",voltage:"5V",aliases:["USB"]}]}});

export const board = withControllerPowerModel(baseBoard, {
 source:"https://www.st.com/resource/en/user_manual/um2397-stm32g4-nucleo32-board-mb1430-stmicroelectronics.pdf",
 detail:"NUCLEO-G431KB MB1430: stock USB power feeding5V and LD39050 target3V3 path. External VIN/5V/3V3 power and ST-LINK supply require the documented solder-bridge/source procedure; the VIN stage is supplied as a disabled configurable path, not an automatic jumper assumption. Target plus STLINK-V3E assembly current is unknown; enabling physical alternate supply paths requires matching model edits.",
 loadPin:"CN3_14",ground:"CN3_2",nominalV:3.3,range:[3,3.6],connections:[["CN3_3","CN4_3"],["CN3_7","CN4_8"],["CN3_8","CN4_7"],["CN3_13","CN3_14"]],
 converters:[{...linearRail("vin-5v-external-config","CN3_1","CN3_4","CN3_2",5,7,12,1.2),enabled:false,allowExternalSupply:true},linearRail("ld39050-target","CN3_4","CN3_14","CN3_2",3.3,4.75,5.25,.3)],paths:[diodePath("usb-5v-path","USB","CN3_4",0)]
});
