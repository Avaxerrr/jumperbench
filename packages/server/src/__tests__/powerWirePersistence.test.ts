import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createJumperBenchMcpServer } from "../mcpServer.js";

it("validates electrical wire edits atomically, preserves history and restores after server restart",async()=>{
 const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),"jumperbench-wire-physics-"));
 let server=createJumperBenchMcpServer({dataDir}).server,client=new Client({name:"wire-physics",version:"1"});
 const connect=async()=>{const[a,b]=InMemoryTransport.createLinkedPair();await Promise.all([server.connect(b),client.connect(a)]);};
 const call=async(name:string,args:Record<string,unknown>)=>{const r=await client.callTool({name,arguments:args});expect(r.isError,JSON.stringify(r.content)).toBeFalsy();return r.structuredContent as Record<string,any>;};
 const read=()=>call("read_wiring_diagram",{diagramId:"wire-physics"});
 try{
  await connect();await call("render_wiring_diagram",{spec:{id:"wire-physics",title:"Wire physics",boards:[{id:"s",kind:"psu"},{id:"r",kind:"resistor",value:"100Ω"}],wires:[{id:"feed",from:"s.V5",to:"r.A"},{id:"return",from:"r.B",to:"s.GND"}]}});
  await call("edit_wiring_diagram",{diagramId:"wire-physics",expectedRevision:1,updateWires:[{id:"feed",electrical:{resistanceOhms:.2},note:"Measured lead assumption"}]});
  expect((await read()).spec.wires[0]).toMatchObject({electrical:{resistanceOhms:.2},note:"Measured lead assumption"});
  const invalid=await client.callTool({name:"edit_wiring_diagram",arguments:{diagramId:"wire-physics",expectedRevision:2,title:"Must not commit",updateWires:[{id:"feed",electrical:{resistanceOhms:0}}]}});
  expect(invalid.isError).toBe(true);expect((await read()).revision).toBe(2);expect((await read()).spec.title).toBe("Wire physics");
  const missing=await client.callTool({name:"edit_wiring_diagram",arguments:{diagramId:"wire-physics",expectedRevision:2,updateWires:[{id:"missing",electrical:{resistanceOhms:1}}]}});expect(missing.isError).toBe(true);expect((await read()).revision).toBe(2);
  await call("edit_wiring_diagram",{diagramId:"wire-physics",expectedRevision:2,updateWires:[{id:"feed",electrical:null}]});expect((await read()).spec.wires[0].electrical).toBeUndefined();
  await call("change_diagram_history",{diagramId:"wire-physics",expectedRevision:3,direction:"undo",requestId:"restore-wire"});expect((await read()).spec.wires[0].electrical).toEqual({resistanceOhms:.2,temperatureC:20,contactResistanceOhms:0});
  await client.close();await server.close();server=createJumperBenchMcpServer({dataDir}).server;client=new Client({name:"wire-physics-reload",version:"1"});await connect();
  expect((await read()).spec.wires[0].electrical).toEqual({resistanceOhms:.2,temperatureC:20,contactResistanceOhms:0});expect((await read()).revision).toBe(4);
 }finally{await client.close();await server.close();await fs.rm(dataDir,{recursive:true,force:true});}
});
