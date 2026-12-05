"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const root=path.join(__dirname,"../public");
const load=file=>fs.readFileSync(path.join(root,file),"utf8");
const escape=x=>String(x??"").replace(/[&<>"']/g,ch=>({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[ch]));
function page(state){
  const listeners={};
  const context=vm.createContext({
    window:{},
    document:{querySelector:()=>({addEventListener:(name,fn)=>{listeners[name]=fn;}})},
    localStorage:{getItem:()=>null,setItem(){}}
  });
  vm.runInContext(load("reservoirs.js"),context);
  const rp={
    state,escape,date:x=>String(x),save(){},rerender(){},toast(){},
    getAccess:()=>"secret-not-for-html"
  };
  const views=context.window.NexusRPReservoirsUpgrade(rp,{});
  return {html:views.reservatorios(),views,listeners,rp};
}
test("Website loads the reservoirs navigation, styles, script and quick search",()=>{
  const html=load("index.html");
  assert.match(html,/data-page="reservatorios"/);
  assert.match(html,/src="\/reservoirs\.js\?v=4\.0\.8\.1"/);
  assert.match(html,/href="\/reservoirs\.css\?v=4\.0\.7"/);
  assert.match(html,/src="\/voice\.js\?v=4\.0\.8\.1"/);
  assert.doesNotThrow(()=>new vm.Script(load("voice.js")),"Voz do Nexus deve carregar sem erro de sintaxe");
  assert.doesNotThrow(()=>new vm.Script(load("reservoirs.js")),"Reservatórios devem carregar sem erro de sintaxe");
  assert.match(load("app.js"),/NexusRPReservoirsUpgrade/);
  assert.match(load("v4-shell.js"),/route:"reservatorios"/);
});
test("Initial sample has 75 percent, command text and secure Gemini channel flow",()=>{
  const state={config:{connectionMode:"client",chatChannel:"custom",chatCustomCommand:"f chat",
    chatFormatting:"&6&l",chatBodyFormatting:"&f"}};
  const p=page(state);
  assert.equal(state.reservoirs[0].level,75);
  assert.match(p.html,/Adrenalina/);
  assert.match(p.html,/75%/);
  assert.match(p.html,/name="order"/);
  assert.match(p.html,/APLICAR E ANUNCIAR VIA IA/);
  assert.match(p.html,/f chat/);
  assert.match(p.html,/15 pontos percentuais/);
  assert.ok(!p.html.includes("secret-not-for-html"));
  assert.match(load("reservoirs.js"),/await rp\.clientQueue\("\/reservoir\/apply"/);
  assert.match(load("reservoirs.js"),/current\.level=after/);
});
test("Untrusted resource names and AI replies must be escaped, not rendered as HTML",()=>{
  const p=page({
    config:{connectionMode:"client",chatChannel:"local"},
    reservoirs:[{id:"r-abc",name:"<img src=x>",level:75},
      {id:"r-def",name:"Adrenalina",level:30}],
    reservoirHistory:[{name:"Adrenalina",before:75,amount:15,after:60,
      reply:'<script>alert(1)</script>',at:"2026-11-23"}]
  });
  assert.ok(!p.html.includes("<img src=x>"));
  assert.ok(!p.html.includes("<script>alert(1)</script>"));
  assert.match(p.html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.equal(p.rp.state.reservoirs.length,1);
});
