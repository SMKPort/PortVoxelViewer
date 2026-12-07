"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {Readable}=require("node:stream");
const {createClientRelay}=require("../client_relay.js");

function server(){
 let sent=0;
 const relay=createClientRelay({
   send:(res,status,payload)=>{res.status=status;res.payload=payload;},
   verifyUser:req=>req.headers["x-nexus-key"]==="owner-access",
   limit:()=>true,
   visionReply:async()=>{sent++;throw Error("Retired vision endpoint MUST NOT call Gemini");}
 });
 const call=async(headers,body)=>{
   const req=Readable.from([Buffer.from(JSON.stringify(body))]);
   req.headers=headers;req.method="POST";
   const res={};
   const u=new URL("https://nexus.invalid/api/client/vision/analyze");
   await relay.handle(req,res,u.pathname,u);
   return res;
 };
 return {call,invocations:()=>sent};
}
test("Nexus Vision removed: server never reads or forwards screenshots",async()=>{
 const app=server(),image="/9j/"+("A".repeat(200));
 for(const headers of [{},{"x-nexus-key":"owner-access"},{"x-nexus-client":"old-token"}]){
   const result=await app.call(headers,{consent:true,image,question:"Analise"});
   assert.equal(result.status,410);
   assert.match(result.payload.error,/removido/i);
 }
 assert.equal(app.invocations(),0);
});
