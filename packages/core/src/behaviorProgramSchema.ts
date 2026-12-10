import {z} from "zod";
import {ChargerCommandSchema,ProtectionCommandSchema} from "./chargingSimulation.js";
import {PowerManagementCommandSchema} from "./powerManagement.js";
const name=z.string().trim().min(1).max(128),number=z.number().finite().min(-1e12).max(1e12);
const commandValue=z.union([ChargerCommandSchema,ProtectionCommandSchema,PowerManagementCommandSchema]);
const operand=z.union([number,z.object({register:name}).strict()]);
export const BehaviorInstructionSchema=z.discriminatedUnion('op',[
 z.object({op:z.literal('set'),register:name,value:operand}).strict(),
 z.object({op:z.literal('math'),register:name,left:operand,right:operand,operator:z.enum(['add','subtract','multiply','divide','min','max'])}).strict(),
 z.object({op:z.literal('read'),pinId:name,returnPinId:name.optional(),register:name,mode:z.enum(['voltage','digital']).default('digital'),thresholdV:z.number().finite().nonnegative().max(1e6).optional()}).strict(),
 z.object({op:z.literal('input'),boardId:name.optional(),key:name,register:name}).strict(),
 z.object({op:z.literal('write'),pinId:name,value:z.enum(['high','low','toggle'])}).strict(),
 z.object({op:z.literal('mode'),modeId:name}).strict(),
 z.object({op:z.literal('property'),boardId:name.optional(),key:name,value:z.union([number,z.string().max(4096),z.boolean()])}).strict(),
 z.object({op:z.literal('command'),boardId:name.optional(),domain:z.enum(['charger','protection','management']),value:commandValue}).strict().superRefine((i,c)=>{const schema=i.domain==='charger'?ChargerCommandSchema:i.domain==='protection'?ProtectionCommandSchema:PowerManagementCommandSchema;if(!schema.safeParse(i.value).success)c.addIssue({code:'custom',path:['value'],message:'Command does not match its target domain.'});}),
 z.object({op:z.literal('wait'),seconds:z.number().finite().min(1e-9).max(31*86400)}).strict(),
 z.object({op:z.literal('branch'),register:name,operator:z.enum(['eq','ne','lt','le','gt','ge']),value:number,target:z.number().int().nonnegative().max(511)}).strict(),
 z.object({op:z.literal('jump'),target:z.number().int().nonnegative().max(511)}).strict(),
 z.object({op:z.literal('halt')}).strict(),
]);
export const BehaviorProgramSchema=z.object({version:z.literal(1),label:z.string().max(256).optional(),enabled:z.boolean().default(true),resetOnPowerLoss:z.boolean().default(true),registers:z.record(name,number).default({}),instructions:z.array(BehaviorInstructionSchema).min(1).max(512)}).strict().superRefine((p,c)=>{
 if(Object.keys(p.registers).length>128)c.addIssue({code:'custom',path:['registers'],message:'Programs support at most128 registers.'});
 p.instructions.forEach((instruction,i)=>{if(('target'in instruction)&&instruction.target>=p.instructions.length)c.addIssue({code:'custom',path:['instructions',i,'target'],message:'Jump target is outside the program.'});});
 const registers=[...Object.keys(p.registers),...p.instructions.flatMap(i=>[...('register'in i?[i.register]:[]),...('value'in i&&typeof i.value==='object'&&i.value&&'register'in i.value?[i.value.register]:[]),...('left'in i&&typeof i.left==='object'?[i.left.register]:[]),...('right'in i&&typeof i.right==='object'?[i.right.register]:[])])];if(registers.some(id=>['__proto__','constructor','prototype'].includes(id))||p.instructions.some(i=>(i.op==='property'||i.op==='input')&&['__proto__','constructor','prototype'].includes(i.key)))c.addIssue({code:'custom',message:'Reserved register name.'});
});
export type BehaviorProgram=z.output<typeof BehaviorProgramSchema>;
export type BehaviorProgramInput=z.input<typeof BehaviorProgramSchema>;
