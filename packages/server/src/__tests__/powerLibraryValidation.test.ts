import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {expect,it} from "vitest";
import {Client} from "@modelcontextprotocol/client";
import {InMemoryTransport} from "@modelcontextprotocol/server";
import {DiagramStateStore} from "../store.js";
import {LiveViewerServer} from "../liveServer.js";
import {createJumperBenchMcpServer} from "../mcpServer.js";

it("rejects invalid power-library batches through store, MCP and HTTP without replacing valid manual library data",async()=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),"jumperbench-library-validation-"));
 const store=new DiagramStateStore(directory),viewer=new LiveViewerServer({store,port:0});
 const {server}=createJumperBenchMcpServer({dataDir:directory});const client=new Client({name:"library-validation",version:"1"});
 const item={id:"valid",label:"Stock template",savedAt:"2026-12-10T00:00:00Z",spec:{template:"arduino/uno-r3"}};
 const invalid={id:"invalid",label:"Invalid power mapping",savedAt:item.savedAt,spec:{kind:"module",pins:{left:["VCC","GND"]},powerProfile:{version:1,kind:"load",selectedMode:"run",modes:[{id:"run",loads:[{id:"own",pinId:"MISSING",returnPinId:"GND",nominalVoltageV:5,minVoltageV:4,maxVoltageV:6,model:{type:"constant-current",typicalMa:20,peakMa:30}}]}]}}};
 try{
  await store.saveUserLibrary([item]);
  expect((await store.getUserLibrary())[0]!.spec).toEqual({template:"arduino/uno-r3"});
  await expect(store.saveUserLibrary([item,invalid])).rejects.toThrow("missing terminal");expect(await store.getUserLibrary()).toEqual([item]);
  const[a,b]=InMemoryTransport.createLinkedPair();await Promise.all([server.connect(b),client.connect(a)]);
  const rejected=await client.callTool({name:"save_user_library",arguments:{items:[item,invalid]}});expect(rejected.isError).toBe(true);expect(await store.getUserLibrary()).toEqual([item]);
  const url=await viewer.start();const post=(body:unknown)=>fetch(`${url}/api/library`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  expect((await post({items:[item,invalid]})).status).toBe(400);expect(await store.getUserLibrary()).toEqual([item]);
  expect((await post({})).status).toBe(400);expect(await store.getUserLibrary()).toEqual([item]);
  expect((await post({items:[item,item]})).status).toBe(400);expect(await store.getUserLibrary()).toEqual([item]);
  expect((await post({items:[]})).status).toBe(200);expect(await store.getUserLibrary()).toEqual([]);
 }finally{await client.close();await server.close();await viewer.stop();await fs.rm(directory,{recursive:true,force:true});}
});
