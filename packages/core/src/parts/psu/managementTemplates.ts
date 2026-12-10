import type {ComponentTemplate} from '../types.js';

/** Fictional configured power boundaries; no connector or compliance is inferred. */
export const managedSourceTemplates:readonly ComponentTemplate[]=[{
 templateId:'supply-usb-pd-configured',category:'power',label:'USB-PD negotiated source (configured)',
 searchTerms:['usb-c','type-c','power delivery','pps','pd contract'],
 shortDesc:'Executable fixed/PPS contract model · explicit DC boundary · configurable cable/budgets',
 spec:{kind:'module',name:'Configured USB-PD source boundary',subtitle:'Logical negotiation; VOUT is the modeled DC boundary',voltage:'5V-20V',
  pins:{right:[{id:'VOUT',label:'VBUS boundary',role:'power_vcc',voltage:'0V-20V'},{id:'GND',label:'Return',role:'gnd'}]},
  powerProfile:{version:1,kind:'system',label:'Configured USB-PD power policy',selectedMode:'managed',modes:[{id:'managed',loads:[]}],converters:[],connections:[],
   evidence:{basis:'configured',source:'https://www.usb.org/sites/default/files/D2T2-1%20-%20USB%20Power%20Delivery.pdf',
    conditions:'Synthetic logical source/sink negotiation boundary. Fixed/PPS offers, cable current and all timing values are editable assumptions. Default attached source supplies5V/500mA until a valid request is accepted and PS_RDY completes.',
    notes:'This fixture is not a physical USB connector, PD-controller chip, cable or USB-IF compliance result. VOUT/GND denote the DC boundary after logical negotiation. Source budget/fault timing does not establish hardware safe-current behavior; configure exact voltage/current/timing and measure the selected assembly.'},
   management:{kind:'usb-pd',pinId:'VOUT',returnPinId:'GND',resistanceOhms:.1,initialAttached:true,defaultCurrentMa:500,cableMaxCurrentMa:3000,cableMaxVoltageV:20,
    offers:[{id:'fixed5',type:'fixed',voltageV:5,maxCurrentMa:3000},{id:'fixed9',type:'fixed',voltageV:9,maxCurrentMa:3000},
     {id:'fixed15',type:'fixed',voltageV:15,maxCurrentMa:3000},{id:'fixed20',type:'fixed',voltageV:20,maxCurrentMa:3000},
     {id:'pps',type:'adjustable',minVoltageV:3.3,maxVoltageV:11,voltageStepV:.02,currentStepMa:50,maxCurrentMa:3000}]},
  },
 },
},{
 templateId:'supply-poe-configured',category:'power',label:'PoE negotiated source (configured)',searchTerms:['power over ethernet','pse','pd','mps','802.3'],
 shortDesc:'Detection/classification/inrush/MPS state model · explicit rectified DC boundary',
 spec:{kind:'module',name:'Configured PoE source boundary',subtitle:'Attach/classify in a timed scenario; no Ethernet PHY',voltage:'48V',
  pins:{right:[{id:'VOUT',label:'Rectified boundary',role:'power_vcc',voltage:'0V-57V'},{id:'RTN',label:'Return',role:'gnd'}]},
  powerProfile:{version:1,kind:'system',label:'Configured PoE delivery policy',selectedMode:'managed',modes:[{id:'managed',loads:[]}],converters:[],connections:[],
   evidence:{basis:'configured',source:'https://www.ti.com/lit/ds/symlink/tps2373.pdf',
    conditions:'Synthetic PSE/PD logical boundary:24.9kΩ signature, configured13/25/51/71W allocation examples at48V, declared inrush envelope and MPS pulse. Initially detached; attach and choose a configured class in a timed scenario.',
    notes:'VOUT/RTN are the rectified DC boundary, not an Ethernet/RJ45 connector pinout. Allocation includes only the selected configured budget; data transmission, cable-pair physics and compliance waveforms require separate characterized electrical inputs. AutomaticMPS pulse energy is charged to this same primary source.'},
   management:{kind:'poe',pinId:'VOUT',returnPinId:'RTN',voltageV:48,resistanceOhms:.3,maxCurrentMa:1800,signatureOhms:24900,
    classes:[{id:'type1',powerMw:13000},{id:'type2',powerMw:25000},{id:'type3',powerMw:51000},{id:'type4',powerMw:71000}],defaultClassId:'type1',automaticMps:true},
  },
 },
}];
