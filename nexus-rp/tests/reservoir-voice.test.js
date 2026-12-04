"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const dir=path.join(__dirname,"../public");
const read=file=>fs.readFileSync(path.join(dir,file),"utf8");
const escape=value=>String(value??"").replace(/[&<>"']/g,c=>({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[c]));
function boot(resources=[{id:"r-adrenalina",name:"Adrenalina",level:75}]){
  const events={},requests=[],spoken=[],logs=[];
  const root={addEventListener(name,fn){
    (events[name]??=[]).push(fn);
  }};
  const location={hash:"#voz"};
  const window={addEventListener(){},location};
  const document={querySelector:key=>key==="#content"?root:null};
  const localStorage={getItem:()=>null,setItem(){},removeItem(){}};
  const ctx=vm.createContext({window,document,location,localStorage,FormData,
    console,Date,Math,Set,Array,Number,setTimeout:()=>0,clearTimeout(){}});
  for(const file of ["voice.js","reservoirs.js"])
    vm.runInContext(read(file),ctx,{filename:file});
  const state={config:{
    connectionMode:"client",chatChannel:"custom",chatCustomCommand:"/f chat",
    chatFormatting:"&6&l",chatBodyFormatting:"&f"
  },reservoirs:resources,reservoirHistory:[]};
  const rp={state,escape,date:String,save(){},rerender(){},
    getAccess:()=>"not-a-real-secret",
    log(msg,kind){logs.push({msg,kind});},toast(){},
    clientQueue:async(route,payload)=>{
      requests.push({route,payload});
      if(route==="/reservoir/apply")
        return {ok:true,reply:"Port, aplicação registrada. Restam "+
          payload.after+"% de "+payload.name+".",model:"Gemini Test"};
      if(route==="/voice")
        return {ok:true,reply:"Respondo normalmente, Port.",model:"Gemini Test"};
      if(route==="/chat"){spoken.push(payload.message);return {ok:true};}
      throw Error("Unexpected route "+route);
    }};
  let views={};
  views=ctx.window.NexusRPVoiceUpgrade(rp,views);
  views=ctx.window.NexusRPReservoirsUpgrade(rp,views);
  const ask=async text=>{
    const input={value:text};
    const target={id:"voiceTestForm",querySelector:()=>input};
    for(const fn of events.submit||[])fn({target,preventDefault(){}});
    for(let i=0;i<8;i++)await new Promise(done=>setImmediate(done));
  };
  return {ask,requests,spoken,logs,views,state,rp};
}

test("Voice tab debits a named RP reservoir and Gemini narrates via custom chat",async()=>{
 const s=boot();
 assert.match(s.views.voz(),/injete 15% de adrenalina/);
 await s.ask("Nexus, me injete 15% de adrenalina");
 assert.equal(s.state.reservoirs[0].level,60);
 assert.equal(s.state.reservoirHistory.length,1);
 assert.equal(s.state.reservoirHistory[0].before,75);
 assert.equal(s.state.reservoirHistory[0].after,60);
 assert.equal(s.requests[0].route,"/reservoir/apply");
 assert.equal(s.requests[0].payload.command,"/f chat");
 assert.equal(s.requests[0].payload.amount,15);
 assert.equal(s.requests.some(r=>r.route==="/voice"),false);
 assert.ok(s.logs.some(l=>l.kind==="RESERVATÓRIO"));
});
test("Voice reports live balance, shortage and empty reservoir in configured channel",async()=>{
 const s=boot();
 await s.ask("Nexus, quanto tenho de adrenalina?");
 assert.match(s.spoken[0],/75%/);
 await s.ask("Nexus, injete 80% de adrenalina.");
 assert.match(s.spoken.at(-1),/não há 80% disponíveis/i);
 assert.equal(s.state.reservoirs[0].level,75);
 assert.equal(s.requests.some(r=>r.route==="/reservoir/apply"),false);
 s.state.reservoirs[0].level=0;
 await s.ask("Nexus, injete 15% de adrenalina.");
 assert.match(s.spoken.at(-1),/Reservatório vazio/i);
 assert.equal(s.state.reservoirs[0].level,0);
 assert.equal(s.state.reservoirHistory.length,0);
 assert.equal(s.requests.at(-1).payload.channel,"custom");
});
test("Unregistered resource is never silently substituted by the only known one",async()=>{
 const s=boot();
 await s.ask("Nexus, injete 15% de serotonina");
 assert.match(s.spoken.at(-1),/serotonina não está cadastrado/i);
 assert.equal(s.state.reservoirs[0].level,75);
 assert.equal(s.requests.some(r=>r.route==="/reservoir/apply"),false);
});
test("Ambiguous targets, missing percentages, negations and questions cannot debit",async()=>{
 const s=boot([{id:"r-adrenalina",name:"Adrenalina",level:75},
   {id:"r-mana",name:"Mana",level:40}]);
 await s.ask("Nexus, me injete 15%");
 assert.match(s.spoken.at(-1),/informe qual reservatório/i);
 await s.ask("Nexus, não injete 15% de adrenalina");
 assert.match(s.spoken.at(-1),/nenhuma aplicação foi executada/i);
 await s.ask("Nexus, poderia injetar 15% de mana?");
 assert.match(s.spoken.at(-1),/nenhuma aplicação foi executada/i);
 await s.ask("Nexus, injete adrenalina");
 assert.match(s.spoken.at(-1),/informe uma porcentagem/i);
 assert.equal(s.state.reservoirs[0].level,75);
 assert.equal(s.state.reservoirs[1].level,40);
});
test("Empty inventory, listed resources and a different conversational topic",async()=>{
 const empty=boot([]);
 await empty.ask("Nexus, injete 15%");
 assert.match(empty.spoken.at(-1),/nenhum reservatório está cadastrado/i);
 const s=boot();
 await s.ask("Nexus, quais reservatórios tenho?");
 assert.match(s.spoken.at(-1),/Adrenalina 75%/);
 await s.ask("Nexus, você tem alguma opinião sobre Minecraft?");
 assert.equal(s.requests.at(-1).route,"/voice");
 assert.equal(s.state.reservoirs[0].level,75);
});
test("Failed client acknowledgement must leave inventory untouched",async()=>{
 const s=boot();
 s.rp.clientQueue=async(route)=>{
   if(route==="/reservoir/apply")throw Error("Minecraft não confirmou a aplicação.");
   return {ok:true};
 };
 await s.ask("Nexus, injete 15% de adrenalina");
 assert.equal(s.state.reservoirs[0].level,75);
 assert.equal(s.state.reservoirHistory.length,0);
});
test("AI receives related inventory context without publishing it for unrelated talk",async()=>{
 const s=boot();
 await s.ask("Nexus, o que você acha do meu reservatório de adrenalina?");
 const request=s.requests.find(x=>x.route==="/voice");
 assert.ok(request);
 assert.equal(request.payload.reservoirs[0].name,"Adrenalina");
 assert.equal(request.payload.reservoirs[0].level,75);
 await s.ask("Nexus, me conte sobre Minecraft");
 assert.equal(s.requests.at(-1).route,"/voice");
 assert.equal(s.requests.at(-1).payload.reservoirs.length,0);
});
