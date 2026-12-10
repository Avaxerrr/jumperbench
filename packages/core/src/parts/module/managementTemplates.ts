import type {ComponentTemplate} from '../types.js';

export const managedModuleTemplates:readonly ComponentTemplate[]=[{
 templateId:'pmic-sequencer-configured',category:'power',label:'PMIC source priority and rail sequence (configured)',
 searchTerms:['powergood','power good','power sequence','source mux','pmic','soft start'],
 shortDesc:'Adapter/battery priority · break-before-make · dependent3V3/1V8 rails',
 spec:{kind:'module',name:'Configured PMIC sequence',subtitle:'Fictional DC boundary; actual regulator/jumper configuration required',voltage:'3.3V',
  pins:{left:[{id:'ADAPTER',label:'Adapter',role:'power_vin',voltage:'4.5V-5.5V'},{id:'BAT',label:'Battery input',role:'power_vin',voltage:'3.2V-4.4V'},{id:'GND',role:'gnd'}],
   right:[{id:'VSYS',label:'Selected supply',role:'other'},{id:'VCORE',label:'3V3',role:'power_3v3',voltage:'3.3V'},{id:'VIO',label:'1V8',role:'power_vcc',voltage:'1.8V'}]},
  powerProfile:{version:1,kind:'system',selectedMode:'managed',modes:[{id:'managed',loads:[]}],connections:[],
   evidence:{basis:'configured',source:'https://www.ti.com/lit/ds/symlink/tps65217.pdf',
    conditions:'Synthetic configured sequencer inspired by enable/power-good/strobe concepts. This is not a TPS65217 register image or any selected SBC factory sequence. Adapter-first priority,1ms break,10ms delay/10ms soft start and2ms dependent-rail delay are editable model inputs.',
    notes:'Execute a timed scenario to advance ordered rails. Both conversions and selector resistances are configured assumptions; no measured efficiency, safe external current, actual PMIC routing, charger or power-on-reset guarantee is asserted.'},
   inputPaths:[{id:'adapter-path',fromPinId:'ADAPTER',toPinId:'VSYS',forwardVoltageV:.1,resistanceOhms:.05},{id:'battery-path',fromPinId:'BAT',toPinId:'VSYS',forwardVoltageV:.1,resistanceOhms:.05}],
   converters:[{id:'core',input:{pinId:'VSYS',returnPinId:'GND',minVoltageV:3,maxVoltageV:5.5},output:{pinId:'VCORE',returnPinId:'GND',voltageV:3.3,maxCurrentMa:500},topology:'switching',efficiency:.9,quiescentMa:0,outputResistanceOhms:.05},
    {id:'io',input:{pinId:'VCORE',returnPinId:'GND',minVoltageV:3,maxVoltageV:3.6},output:{pinId:'VIO',returnPinId:'GND',voltageV:1.8,maxCurrentMa:300},topology:'linear',efficiency:1,quiescentMa:0,outputResistanceOhms:.05}],
   management:{kind:'sequencer',sourcePriority:[{id:'adapter',inputPathIds:['adapter-path'],sensePinId:'ADAPTER',returnPinId:'GND',minVoltageV:4.5,maxVoltageV:5.5},
    {id:'battery',inputPathIds:['battery-path'],sensePinId:'BAT',returnPinId:'GND',minVoltageV:3.2,maxVoltageV:4.4}],
    rails:[{id:'core',converterIds:['core'],delaySeconds:.01,riseSeconds:.01,powerGood:{pinId:'VCORE',returnPinId:'GND',minVoltageV:3.1,maxVoltageV:3.5}},
     {id:'io',converterIds:['io'],dependsOn:['core'],delaySeconds:.002}]},
  },
 },
}];
