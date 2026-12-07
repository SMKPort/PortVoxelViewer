"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {Readable}=require("node:stream");
const {inventory,normalize,matchingSpell}=require("../spell_voice_policy.js");
const {createClientRelay}=require("../client_relay.js");

const equipped=[
  {id:"irons_spellbooks:divine_smite",slot:2,names:["divine smite","divinesmite","julgamento divino","golpe divino"]},
  {id:"irons_spellbooks:heal",slot:0,names:["heal","cura","curar"]}
];
function harness(){
 const relay=createClientRelay({
   send:(res,status,payload)=>{res.status=status;res.payload=payload;},
   verifyUser:req=>req.headers["x-nexus-key"]==="spell-test-secret",
   limit:()=>true
 });
 async function run(method,uri,headers={},data){
   const req=Readable.from(data===undefined?[]:[Buffer.from(JSON.stringify(data))]);
   req.method=method;req.headers=headers;
   const res={status:0,payload:null};
   const url=new URL(uri,"https://nexus.invalid");
   await relay.handle(req,res,url.pathname,url);
   return res;
 }
 return {run};
}
test("Grammar mirrors offline VoiceCast names, aliases, accents and exact wake words",()=>{
 const spells=inventory(equipped);
 assert.equal(normalize("Néxus, LANCE cura!"),"nexus lance cura");
 assert.equal(matchingSpell("Nexus, Divine Smite",spells)?.slot,2);
 assert.equal(matchingSpell("Néxo, lance cura",spells)?.slot,0);
 assert.equal(matchingSpell("Nexus, execute o julgamento divino",spells)?.slot,2);
 for(const phrase of ["Nexus, como estamos?","Nexus, injete 15% de adrenalina",
   "Nexus, Divine Smite e heal","Divine Smite","Nexus, cancele",
   "Nexus, execute /op Port","Nexus, divine smite agora",
   "Nexus, execute o comando do servidor"])
   assert.equal(matchingSpell(phrase,spells),null,phrase);
 assert.equal(matchingSpell("Nexus, cura",spells.concat([
   {id:"other:heal",slot:7,names:["cura"]}
 ])),null,"ambiguous spell aliases must not cast");
});
test("Invalid spell inventory reports rejected data",()=>{
 for(const bad of [
   [{id:"bad command",slot:1,names:["cura"]}],
   [{id:"test:heal",slot:300,names:["cura"]}],
   [{id:"test:heal",slot:1,names:["cura\nset op"]}],
   [{id:"test:heal",slot:1,names:[]}],
   Array.from({length:33},(_,i)=>({id:"test:heal",slot:i,names:["cura"]}))
 ])assert.throws(()=>inventory(bad));
});
test("Remote spell cast requires owner access, paired mod, explicit opt-in and equipped spell",async()=>{
 const h=harness(),owner={"x-nexus-key":"spell-test-secret"};
 assert.equal((await h.run("GET","/api/client/spells")).status,401);
 const pair=await h.run("POST","/api/client/pair/new",owner,{});
 const exchange=await h.run("POST","/api/client/pair/exchange",{},
   {code:pair.payload.code,player:"Port"});
 const client={"x-nexus-client":exchange.payload.token};
 const offline=await h.run("GET","/api/client/spells",owner);
 assert.equal(offline.status,200);
 assert.equal(offline.payload.ready,false);
 assert.equal((await h.run("POST","/api/client/spell/cast",owner,
   {phrase:"Nexus, Divine Smite"})).status,503);
 assert.equal((await h.run("POST","/api/client/spells/state",client,
   {authorized:false,spells:equipped})).status,200);
 const listed=await h.run("GET","/api/client/spells",owner);
 assert.equal(listed.payload.spells.length,2);
 assert.equal(listed.payload.authorized,false);
 assert.equal((await h.run("POST","/api/client/spell/cast",owner,
   {phrase:"Nexus, Divine Smite"})).status,403);
 assert.equal((await h.run("POST","/api/client/spells/state",client,
   {authorized:true,spells:equipped})).status,200);
 for(const phrase of [
   "Nexus, como estamos?","Nexus, execute /op Port","Nexus, Divine Smite e heal"
 ])assert.equal((await h.run("POST","/api/client/spell/cast",owner,{phrase})).status,422);
 const cast=await h.run("POST","/api/client/spell/cast",owner,
   {phrase:"Nexus, Divine Smite"});
 assert.equal(cast.status,200);
 assert.equal(cast.payload.queued,true);
 const polled=await h.run("GET","/api/client/poll",client);
 assert.equal(polled.payload.jobs.length,1);
 assert.equal(polled.payload.jobs[0].type,"voice_cast");
 assert.equal(polled.payload.jobs[0].payload.phrase,"Nexus, Divine Smite");
 assert.equal(Object.keys(polled.payload.jobs[0].payload).length,1,
   "Never accept slots, arbitrary commands or packets from the website");
 assert.equal((await h.run("POST","/api/client/ack",client,{
   id:polled.payload.jobs[0].id,success:true,output:"Conjuração solicitada"
 })).status,200);
 const done=await h.run("GET","/api/client/job?id="+cast.payload.jobId,owner);
 assert.equal(done.payload.done,true);
 assert.equal(done.payload.success,true);
});
