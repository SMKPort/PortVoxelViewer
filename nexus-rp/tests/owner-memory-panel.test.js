"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {Readable}=require("node:stream");
const {createClientRelay}=require("../client_relay.js");
const {checkAction,checkRows}=require("../owner_memory_editor.js");

function api(){
 const relay=createClientRelay({
   send:(res,code,data)=>{res.status=code;res.payload=data;res.end?.();},
   verifyUser:req=>req.headers["x-nexus-key"]==="owner-key",
   limit:()=>true
 });
 async function call(method,uri,headers={},data){
   const req=Readable.from(data===undefined?[]:[Buffer.from(JSON.stringify(data))]);
   req.method=method;req.headers=headers;const res={status:0,payload:null};
   const url=new URL(uri,"https://nexus.invalid");
   await relay.handle(req,res,url.pathname,url);
   return res;
 }
 return {call};
}
async function paired(call){
 const owner={"x-nexus-key":"owner-key"};
 const p=await call("POST","/api/client/pair/new",owner,{});
 const result=await call("POST","/api/client/pair/exchange",{},{
   code:p.payload.code,player:"Port"});
 return {owner,client:{"x-nexus-client":result.payload.token}};
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function nextJob(call,client,type){
 for(let i=0;i<60;i++){
   const r=await call("GET","/api/client/poll",client);
   const found=r.payload.jobs.find(j=>j.type===type);
   if(found)return found;
   await sleep(20);
 }
 throw Error("Job não encontrado: "+type);
}
test("only authenticated paired client can list and modify original owner memories",async()=>{
 const {call}=api(),{owner,client}=await paired(call);
 assert.equal((await call("GET","/api/client/memory/list")).status,401);
 assert.equal((await call("POST","/api/client/memory/edit",{},{
   action:"save",topic:"Conselho",text:"Memória do Port."})).status,401);
 const pending=call("GET","/api/client/memory/list?offset=0",owner);
 const job=await nextJob(call,client,"owner_memory_list");
 assert.deepEqual(job.payload,{offset:0,limit:40});
 await call("POST","/api/client/ack",client,{id:job.id,success:true,
   total:2,memories:[{id:1,topic:"Conselho",text:"O Port falou com Anael.",updatedAt:1800000000}]});
 const output=await pending;
 assert.equal(output.status,200);
 assert.equal(output.payload.total,2);
 assert.equal(output.payload.records[0].topic,"Conselho");
 assert.equal((await call("GET","/api/client/job?id="+job.id,owner)).payload.done,true);
 const saved=await call("POST","/api/client/memory/edit",owner,
   {action:"save",id:1,topic:"Conselho",text:"Novo fato da história."});
 assert.equal(saved.status,200);
 const saveJob=await nextJob(call,client,"owner_memory_edit");
 assert.equal(saveJob.payload.action,"save");
 assert.equal(saveJob.payload.id,1);
 assert.equal(saveJob.payload.topic,"Conselho");
 assert.equal((await call("POST","/api/client/ack",client,{
   id:saveJob.id,success:true,output:"Memória #1 salva."
 })).status,200);
 const removed=await call("POST","/api/client/memory/edit",owner,{action:"delete",id:1});
 assert.equal(removed.status,200);
 const deleteJob=await nextJob(call,client,"owner_memory_edit");
 assert.deepEqual(deleteJob.payload,{action:"delete",id:1});
});
test("missing mod consent never exposes the owner's archive",async()=>{
 const {call}=api(),{owner,client}=await paired(call);
 const pending=call("GET","/api/client/memory/list?offset=40",owner);
 const job=await nextJob(call,client,"owner_memory_list");
 assert.equal(job.payload.offset,40);
 await call("POST","/api/client/ack",client,{id:job.id,success:false,
   error:"Autorize o editor com /nexusclient memory panel on."});
 const result=await pending;
 assert.equal(result.status,403);
 assert.match(result.payload.error,/Autorize/);
});
test("malformed memory edits and lists are rejected; no persistent server database",()=>{
 for(const value of [
   {action:"delete",id:-1},{action:"delete",id:"1"},
   {action:"save",id:0,topic:"",text:"Algum fato"},
   {action:"save",id:0,topic:"OK",text:"X"},
   {action:"save",id:0,topic:"T".repeat(81),text:"Algum fato"},
   {action:"replace",id:3}
 ])assert.throws(()=>checkAction(value));
 assert.deepEqual(checkRows([{id:2,topic:"Fato",text:"Recordação do Port.",updatedAt:44}]),
   [{id:2,topic:"Fato",text:"Recordação do Port.",updatedAt:44}]);
 assert.throws(()=>checkRows([{id:1,topic:"A",text:"Texto longo"},{
   id:1,topic:"Outro",text:"Texto longo"}]));
 assert.throws(()=>checkRows([{id:1,topic:"T",text:"fato"}]));
});
