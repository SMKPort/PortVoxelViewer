"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const script=fs.readFileSync(path.join(__dirname,"../public/voice.js"),"utf8");
function boot(){
 const requests=[],queries=[],toasts=[],listeners=new Map();
 let rendered=0;
 const root={addEventListener:(event,fn)=>{
   if(!listeners.has(event))listeners.set(event,[]);
   listeners.get(event).push(fn);
 }};
 const window={addEventListener(){}},document={querySelector:s=>s==="#content"?root:null};
 const localStorage={getItem:()=>null,setItem(){},removeItem(){}};
 const fakeFetch=async url=>{
   queries.push(url);
   assert.equal(url,"/api/client/telemetry/context");
   return {ok:true,json:async()=>({ok:true,online:true,ready:true,
     snapshot:{player:{health:18,maxHealth:40},
       magic:{mana:50,maxMana:100},world:{dimension:"minecraft:overworld"}}})};
 };
 const ctx=vm.createContext({window,document,localStorage,fetch:fakeFetch,AbortSignal,
   Date,Math,console,setTimeout,clearTimeout});
 vm.runInContext(script,ctx,{filename:"voice.js"});
 const rp={state:{config:{connectionMode:"client",chatChannel:"local"},affinities:[]},
   getAccess:()=>"test-secret",save(){},log(){},escape:x=>String(x),
   toast:x=>toasts.push(x),rerender(){rendered++;},
   clientQueue:async(route,data)=>{
     requests.push({route,data});
     if(route==="/voice")return{ok:true,reply:"Acompanhando seu estado, Port.",model:"Gemini"};
     throw Error("Only conversational requests should reach the backend");
   }};
 const views=ctx.window.NexusRPVoiceUpgrade(rp,{});
 const ask=async phrase=>{
   const input={value:phrase},target={id:"voiceTestForm",querySelector:()=>input};
   for(const fn of listeners.get("submit")||[])fn({target,preventDefault(){}});
   for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));
 };
 const press=async action=>{
   const target={closest:()=>({dataset:{voice:action}})};
   for(const fn of listeners.get("click")||[])fn({target});
   for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));
 };
 return {ask,press,requests,queries,toasts,views,rendered:()=>rendered};
}
test("Voice tab now explains AI telemetry and no longer offers web spellcasting",async()=>{
 const app=boot(),html=app.views.voz();
 assert.match(html,/VERIFICAR TELEMETRIA/);
 assert.match(html,/IA lê telemetria/);
 assert.match(html,/F8 > Autorizações/);
 assert.doesNotMatch(html,/CONJURAÇÃO DIRETO PELO SITE|VER MAGIAS EQUIPADAS/);
 await app.ask("Nexus, Divine Smite");
 assert.equal(app.requests.at(-1).route,"/voice");
 assert.ok(app.requests.every(x=>x.route!=="/spell/cast"));
 await app.ask("Nexus, me diga minha mana");
 assert.equal(app.requests.at(-1).route,"/voice");
});
test("Owner can inspect read-only telemetry without sending a Gemini request",async()=>{
 const app=boot();
 await app.press("telemetry");
 assert.equal(app.queries.at(-1),"/api/client/telemetry/context");
 assert.equal(app.requests.length,0);
 assert.ok(app.rendered()>0);
 const html=app.views.voz();
 assert.match(html,/TELEMETRIA: DISPONÍVEL/);
 assert.match(html,/Vida 18 \/ 40/);
 assert.match(html,/Mana 50 \/ 100/);
});
