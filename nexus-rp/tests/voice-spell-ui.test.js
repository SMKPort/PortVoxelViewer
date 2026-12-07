"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const path=require("node:path");

const script=fs.readFileSync(path.join(__dirname,"../public/voice.js"),"utf8");
const inventory={ok:true,ready:true,online:true,authorized:true,spells:[
  {id:"irons_spellbooks:divine_smite",slot:2,names:["divine smite","julgamento divino"]},
  {id:"irons_spellbooks:heal",slot:1,names:["heal","cura"]}
]};
function boot(overrides={}){
 const requests=[],log=[],toasts=[],listeners=new Map();
 let stock={...inventory,...overrides};
 const root={addEventListener:(event,fn)=>{
   if(!listeners.has(event))listeners.set(event,[]);
   listeners.get(event).push(fn);
 }};
 const window={addEventListener(){}};
 const document={querySelector:s=>s==="#content"?root:null};
 const localStorage={getItem:()=>null,setItem(){},removeItem(){}};
 const fakeFetch=async url=>{
   assert.equal(url,"/api/client/spells");
   return {ok:true,json:async()=>stock};
 };
 const context=vm.createContext({window,document,localStorage,fetch:fakeFetch,
   AbortSignal,Date,Math,console,setTimeout,clearTimeout});
 vm.runInContext(script,context,{filename:"voice.js"});
 const rp={
   state:{config:{connectionMode:"client",chatChannel:"local"},affinities:[]},
   getAccess:()=>"test-secret",save(){},log:(text,kind)=>log.push({text,kind}),
   escape:s=>String(s),toast:s=>toasts.push(s),
   rerender(){},clientQueue:async(route,data)=>{
     requests.push({route,data});
     if(route==="/spell/cast")
       return {ok:true,response:"Conjuração solicitada via Voz do Nexus."};
     if(route==="/voice")
       return {ok:true,reply:"Acompanhando, Port.",model:"Gemini"};
     throw Error("Unexpected route "+route);
   }
 };
 const views=context.window.NexusRPVoiceUpgrade(rp,{});
 const ask=async phrase=>{
   const input={value:phrase};
   const target={id:"voiceTestForm",querySelector:()=>input};
   for(const fn of listeners.get("submit")||[])
     fn({target,preventDefault(){}});
   for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));
 };
 return {ask,requests,toasts,log,views,stock:set=>{stock=set;}};
}
test("Voz do Nexus passes equipped spells to client QuickCast, never Gemini",async()=>{
 const app=boot();
 assert.match(app.views.voz(),/CONJURAÇÃO DIRETO PELO SITE/);
 assert.match(app.views.voz(),/voicebridge on/);
 await app.ask("Nexus, Divine Smite");
 assert.equal(app.requests.length,1);
 assert.equal(app.requests[0].route,"/spell/cast");
 assert.equal(app.requests[0].data.phrase,"Nexus, Divine Smite");
 await app.ask("Nexus, lance cura");
 assert.equal(app.requests.at(-1).route,"/spell/cast");
});
test("Unknown, unrecognised or ambiguous phrase never sends remote cast",async()=>{
 const app=boot();
 await app.ask("Nexus, como você está?");
 assert.equal(app.requests.at(-1).route,"/voice");
 const before=app.requests.length;
 await app.ask("Nexus, lance uma magia inexistente");
 assert.equal(app.requests.length,before);
 assert.match(app.toasts.at(-1),/não reconhecida ou não equipada/i);
});
test("Explicit mod consent blocks spellcast but not free conversation",async()=>{
 const app=boot({authorized:false});
 await app.ask("Nexus, Divine Smite");
 assert.equal(app.requests.length,0);
 assert.match(app.toasts.at(-1),/voicebridge on/);
 await app.ask("Nexus, conte uma história");
 assert.equal(app.requests.at(-1).route,"/voice");
});
test("Unpaired or old client cannot cast; site doesn't guess spell slots",async()=>{
 const app=boot({ready:false,spells:[]});
 await app.ask("Nexus, lance cura");
 assert.equal(app.requests.length,0);
 assert.match(app.toasts.at(-1),/não reconhecida ou não equipada/i);
});
