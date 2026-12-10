import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
// KS0140 official motor page: 28BYJ-48,5V,50ohm±7% at25C. KS0208 corroborates.
// https://docs.keyestudio.com/projects/KS0140/en/latest/docs/KS0140.html
// https://wiki.keyestudio.com/Ks0208_keyestudio_ULN2003_Stepper_Motor_Driver
// KS0140 motor cable photo: https://docs.keyestudio.com/projects/KS0140/en/latest/_images/wps1-1768199196152-1.png
// Manufacturer's five-wire center-tap explanation (red common):
// https://docs.keyestudio.com/projects/KT0381/en/latest/doc/Lesson_21_Stepper_Motor.html
// Legacy color phase convention corroboration; later kit phase lettering differs:
// https://wiki.keyestudio.com/KS0327_Keyestudio_Stepper_Motor_Drive_Board_%2B_5V_Stepper_Motor_Kit_(3PCS)
const id="keyestudio/ks0140-28byj48-5v";
const revision="KS0140 documented5V motor · color-lead breakout";
const leads=[["A","Blue","BLUE"],["B","Pink","PINK"],["C","Yellow","YELLOW"],["D","Orange","ORANGE"]] as const;
export const board:BoardDatabaseEntry={
  powerSupport: {scope: "dc", detail: "Implemented four common-to-end nominal50Ω DC windings at25°C, editable through coilOhms. Current depends on the actual energized windings. No rotation, inductance, back-EMF, flyback, heating or driver sequencing is simulated.", sources: ["https://docs.keyestudio.com/projects/KS0140/en/latest/docs/KS0140.html"]},
 id,manufacturer:"Keyestudio",model:"KS0140 28BYJ-48 5V Stepper Motor",revision,sku:"KS0140",silkscreenModel:"28BYJ-48 5V",datasheetUrl:"https://docs.keyestudio.com/projects/KS0140/en/latest/docs/KS0140.html",
 definition:{controller:false,firmwareExport:false,terminals:{fixed:true},controls:{gpio:false,usbPower:false},power:{usb:false,sources:()=>[]}},
 spec:{
        // Neutral assembly/interface terminal overview; not a carrier PCB or physical footprint.
        name:"Keyestudio KS0140 28BYJ-48 5V",subtitle:"Five color leads · 50Ω static winding model · no motor motion",kind:"stepper",visual: "package-reference",voltage:"5V",props:{coilOhms:50},pins:{
  left:[pin("COM","Red common",{role:"other",row:"LEAD.RED",voltage:"0V-5V",aliases:["RED","COMMON"],note:"Red wire is the joined center taps/common positive excitation for unipolar drive. It is not ground. Use a suitable current-sinking driver and flyback protection."})],
  right:leads.map(([id,label,color])=>pin(id,label,{role:"other",row:`LEAD.${color}`,voltage:"0V-5V",aliases:[color],note:`${label} motor lead. ${id} is the catalog's logical winding-end ID; no universal connector pin number or rotation sequence is implied. Winding connects through the common red lead.`})),
 }},
 profile:{id,name:"Keyestudio KS0140 28BYJ-48 5V",manufacturer:"Keyestudio",revision,mcu:"Electromechanical5-wire unipolar motor; no MCU",memory:"No firmware memory",logicVoltage:"Not logic-level I/O;5V winding excitation",inputVoltage:"Selected5V motor variant;12V28BYJ variants are different parts",usb:"No USB; five colored motor leads",gpioMaxCurrent:"Do not drive windings directly from MCU GPIO. Driver/supply sizing requires actual winding resistance, energized-phase count and flyback design",strappingPins:[],
 notes:["KS0140 and KS0208 official specifications identify the5V28BYJ-48 and50Ω±7% DC resistance at25°C. The shared stepper model uses four nominal50Ω common-to-end resistors. This is a DC winding approximation, not a current regulator or a measured operating-current budget.","The manufacturer's five-wire description identifies the red wire as the joined center taps/common positive. The KS0140 product photo shows blue, pink, yellow, orange and red leads. This record exposes named color leads rather than inventing universal keyed-plug pin numbers or a mating-face view.","A/B/C/D are logical catalog IDs mapped to blue/pink/yellow/orange for wiring, consistent with Keyestudio's legacy KS0327 convention. Newer Keyestudio kit documentation reverses phase lettering. Use color aliases and the selected motor/driver documentation; do not infer rotation direction or drive sequence from these letters.","Use the documented5V assembly, a suitable driver such as a properly wired ULN2003, a common driver ground and flyback paths. The red motor common and a ULN2003 clamp COM have different component identities even when the circuit joins them to the same positive supply.","No steps, rotor angle, gear ratio accuracy, torque, speed, winding inductance, flyback transients, thermal behavior or mechanical simulation is claimed. The generic shared stepper resistance can be edited to actual measured resistance; firmware export and hardware operation remain disabled."],
 pins:[{keys:["COM"],tags:[tag("Red common","power")],maxVoltage:"5V",gpioOutput:false},...leads.map(([id,label])=>({keys:[id],tags:[tag(label,"system")],maxVoltage:"5V",gpioOutput:false}))]},
};
