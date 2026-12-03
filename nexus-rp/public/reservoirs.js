"use strict";
(function(){
window.NexusRPReservoirsUpgrade=function(rp,views){
  const S=rp.state,E=rp.escape;
  const idPattern=/^r-[a-z0-9]{3,22}$/;
  const namePattern=/^[\p{L}\p{N}][\p{L}\p{N} ._()/-]{1,39}$/u;
  const cleanName=x=>String(x??"").replace(/\s+/g," ").trim();
  const round=x=>Math.round((x+Number.EPSILON)*10)/10;
  const validValue=(value,nonzero=false)=>{
    const n=Number(value);
    if(value===""||!Number.isFinite(n)||n<0||n>100||
      (nonzero&&n===0)||Math.abs(n*10-Math.round(n*10))>1e-7)
      throw Error("Use um percentual de 0 a 100, com no máximo uma casa decimal.");
    return round(n);
  };
  const display=x=>(Number.isInteger(x)?String(x):x.toFixed(1).replace(".",","))+"%";
  function fixState(){
    if(!Array.isArray(S.reservoirs))S.reservoirs=[{id:"r-adrenalina",name:"Adrenalina",level:75}];
    const seen=new Set();
    S.reservoirs=S.reservoirs.filter(row=>{
      if(!row||!idPattern.test(String(row.id))||seen.has(row.id))return false;
      const name=cleanName(row.name);
      const level=Number(row.level);
      if(!namePattern.test(name)||!Number.isFinite(level)||level<0||level>100)return false;
      row.name=name;row.level=round(level);seen.add(row.id);return true;
    }).slice(0,12);
    if(!Array.isArray(S.reservoirHistory))S.reservoirHistory=[];
    S.reservoirHistory=S.reservoirHistory.filter(x=>x&&typeof x==="object"&&
      typeof x.name==="string"&&typeof x.reply==="string"&&
      typeof x.at==="string").slice(0,30);
  }
  fixState();
  let busy=false,error="",lastReply="",selectedId=S.reservoirs[0]?.id||"";
  const itemById=id=>S.reservoirs.find(r=>r.id===id);
  const folded=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase();
  const reservoirFromOrder=(order,chosen)=>{
    const matches=S.reservoirs.filter(r=>folded(order).includes(folded(r.name)));
    if(matches.length>1)throw Error("A ordem cita mais de um reservatório. Cite apenas um.");
    return matches[0]||itemById(chosen);
  };
  const extractAmount=order=>{
    if(!/(?:injet|aplic|administr|utiliz|consum|liber|dosag|dosar|injec|usar|use)/i.test(folded(order)))
      throw Error("Escreva uma ordem de aplicação, por exemplo: 'Nexus, injete 15%'.");
    const matches=[...order.matchAll(/(\d{1,3}(?:[.,]\d)?)\s*%/g)];
    if(matches.length!==1)throw Error("A ordem precisa de um único percentual, como 15%.");
    return validValue(matches[0][1].replace(",","."),true);
  };
  const channelDescription=()=>{
    const cfg=S.config||{};
    return cfg.chatChannel==="custom"?"/"+String(cfg.chatCustomCommand||"rp").replace(/^\//,""):
      cfg.chatChannel==="global"?"Global (chat normal)":"Local (/l)";
  };
  const safeAction=({name,before,amount,after})=>({
    name,before,amount,after,
    channel:["custom","local","global"].includes(S.config?.chatChannel)?
      S.config.chatChannel:"local",
    command:S.config?.chatCustomCommand||"",
    format:S.config?.chatFormatting??"&6&l",
    bodyFormat:S.config?.chatBodyFormatting??"&f"
  });
  function historyHTML(){
    return S.reservoirHistory.slice(0,12).map(row=>
      '<article class="nexus-reservoir-history"><strong>'+E(row.name)+'</strong>'+
      '<span>'+E(display(row.before))+' → '+E(display(row.after))+
      ' (−'+E(display(row.amount))+')</span>'+
      '<small>'+E(rp.date(row.at))+'</small>'+
      '<p>'+E(row.reply)+'</p></article>').join("")||
      '<p class="hint">Nenhuma aplicação narrativa registrada ainda.</p>';
  }
  function card(item){
    return '<article class="nexus-reservoir-card">'+
      '<div class="nexus-reservoir-title"><strong>'+E(item.name)+'</strong>'+
        '<span class="nexus-reservoir-percent">'+E(display(item.level))+'</span></div>'+
      '<div class="nexus-reservoir-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" '+
        'aria-valuenow="'+E(item.level)+'" aria-label="Reservatório de '+E(item.name)+'">'+
        '<span style="width:'+item.level+'%"></span></div>'+
      '<form data-reservoir-level="'+E(item.id)+'" class="nexus-reservoir-level">'+
        '<label>Valor atual (%) <input name="level" type="number" min="0" max="100" step="0.1" '+
          'value="'+E(item.level)+'" required '+(busy?"disabled":"")+'></label>'+
        '<button class="btn ghost" type="submit" '+(busy?"disabled":"")+'>ATUALIZAR NÍVEL</button>'+
        '<button class="btn alt" type="button" data-reservoir-delete="'+E(item.id)+'" '+
          (busy?"disabled":"")+'>REMOVER</button></form></article>';
  }
  views.reservatorios=function(){
    fixState();
    if(!itemById(selectedId))selectedId=S.reservoirs[0]?.id||"";
    const cfg=S.config||{};
    const options=S.reservoirs.map(r=>'<option value="'+E(r.id)+'" '+
      (selectedId===r.id?"selected":"")+'>'+E(r.name)+' · '+E(display(r.level))+'</option>').join("");
    return '<div class="eyebrow">NEXUS / SUBSISTEMAS DE ROLEPLAY</div>'+
      '<h1 class="heading">Reservatórios Arcanos</h1>'+
      '<p class="subheading">Controle os recursos fictícios da prótese e autorize o Nexus a narrar '+
      'cada aplicação no canal de chat escolhido.</p>'+
      '<div class="notice">SIMULAÇÃO DE MINECRAFT: nenhum equipamento físico é acionado. '+
      'Uma aplicação de 15% reduz um reservatório de 75% para 60% '+
      '(15 pontos percentuais da capacidade total).</div>'+
      '<div class="grid two">'+
      '<section class="card"><div class="card-header"><h2>CONTROLE DOS RESERVATÓRIOS</h2></div>'+
        '<div class="nexus-reservoir-list">'+S.reservoirs.map(card).join("")+
          (!S.reservoirs.length?'<p class="hint">Cadastre um reservatório para começar.</p>':"")+'</div>'+
        '<form id="nexusReservoirAdd" class="nexus-reservoir-add">'+
        '<label>Nome do novo reservatório <input name="name" maxlength="40" required '+
          'placeholder="Ex.: Essência divina" '+(busy?"disabled":"")+'></label>'+
        '<label>Quantidade inicial (%) <input name="level" type="number" min="0" max="100" '+
          'step="0.1" value="100" required '+(busy?"disabled":"")+'></label>'+
        '<button type="submit" class="btn ghost" '+(busy?"disabled":"")+'>+ CADASTRAR</button></form>'+
        '<p class="hint">Até 12 reservatórios. Valores e histórico ficam no armazenamento deste navegador '+
        'e podem ser exportados no backup JSON do site.</p></section>'+
      '<section class="card"><div class="card-header"><h2>ORDEM PARA O NEXUS</h2></div>'+
        '<form id="nexusReservoirOrder" class="nexus-reservoir-order">'+
        '<label>Reservatório <select name="reservoirId" '+(busy?"disabled":"")+'>'
          +options+'</select></label>'+
        '<label>Comando do Port <input name="order" maxlength="180" required '+
          'placeholder="Nexus, me injete 15% de adrenalina" autocomplete="off" '+
          (busy?"disabled":"")+ '></label>'+
        '<div class="nexus-reservoir-preview" id="nexusReservoirPreview">'+
          'Digite a porcentagem que deseja aplicar.</div>'+
        '<button class="btn gold" type="submit" '+(busy?"disabled":"")+'>'
          +(busy?"SOLICITANDO AO NEXUS...":"APLICAR E ANUNCIAR VIA IA")+'</button></form>'+
        '<div class="divider"></div>'+
        '<div class="kv"><span>Canal escolhido</span><strong>'+E(channelDescription())+'</strong></div>'+
        '<p class="hint">A IA cria a fala, mas o cálculo e a autorização permanecem no site. '+
        'O saldo só é atualizado depois que o mod confirma o envio. '+
        'A publicação efetiva depende das permissões do servidor.</p>'+
        (error?'<div class="notice warn" role="alert">'+E(error)+'</div>':'')+
        (lastReply?'<div class="notice"><strong>ÚLTIMA RESPOSTA DO NEXUS</strong>'+
          '<p>'+E(lastReply)+'</p></div>':'')+
        '<div class="divider"></div><h3>HISTÓRICO DE APLICAÇÕES</h3>'+
        '<div class="nexus-reservoir-history-list">'+historyHTML()+'</div></section></div>';
  };
  function rerender(){rp.rerender();}
  async function applyOrder(form){
    if(busy)return;
    const values=new FormData(form);
    const order=String(values.get("order")||"").trim().slice(0,180);
    const selected=String(values.get("reservoirId")||"");
    const reservoir=reservoirFromOrder(order,selected);
    if(!reservoir)throw Error("Selecione um reservatório válido.");
    const amount=extractAmount(order);
    const before=validValue(reservoir.level),after=round(before-amount);
    if(after<0)throw Error("Saldo insuficiente: "+display(before)+
      " disponíveis, solicitação de "+display(amount)+".");
    if(S.config?.connectionMode!=="client")
      throw Error("Selecione o modo Nexus Client nas configurações.");
    if(!rp.getAccess?.())throw Error("Configure a chave HTTPS do Nexus nas configurações.");
    if(!rp.clientQueue)throw Error("Nexus Client indisponível. Recarregue o site.");
    const id=reservoir.id;
    busy=true;error="";rerender();
    try{
      const result=await rp.clientQueue("/reservoir/apply",
        safeAction({name:reservoir.name,before,amount,after}));
      const latest=itemById(id);
      if(!latest||Math.abs(latest.level-before)>1e-7)
        throw Error("O saldo mudou durante a solicitação. Confira o histórico antes de repetir.");
      latest.level=after;
      const reply=String(result.reply||"Aplicação narrativa transmitida.").slice(0,420);
      S.reservoirHistory.unshift({
        at:new Date().toISOString(),name:latest.name,before,amount,after,
        reply,model:String(result.model||"Gemini").slice(0,50)
      });
      S.reservoirHistory=S.reservoirHistory.slice(0,30);
      lastReply=reply;
      rp.log("Aplicação narrativa de "+display(amount)+" em "+latest.name+
        ". Saldo: "+display(after),"RESERVATÓRIO");
      rp.save();
      rp.toast("Saldo atualizado para "+display(after)+". Confira o chat no Minecraft.");
    }catch(e){
      error=String(e.message||e);
      rp.toast("Saldo não alterado: "+error);
    }finally{busy=false;rerender();}
  }
  function preview(form){
    const target=form.querySelector("#nexusReservoirPreview");
    if(!target)return;
    try{
      const d=new FormData(form);
      const order=String(d.get("order")||"");
      const row=reservoirFromOrder(order,String(d.get("reservoirId")||""));
      const amount=extractAmount(order);
      if(!row)throw Error("Selecione um reservatório.");
      const after=round(row.level-amount);
      target.textContent=after<0?"Quantidade maior que o saldo disponível.":
        row.name+": "+display(row.level)+" → "+display(after)+
        " (aplicação de "+display(amount)+")";
    }catch(e){target.textContent="Exemplo: Nexus, me injete 15% de adrenalina.";}
  }
  const root=document.querySelector("#content");
  root.addEventListener("input",e=>{
    const form=e.target.closest?.("#nexusReservoirOrder");
    if(form)preview(form);
  });
  root.addEventListener("change",e=>{
    const form=e.target.closest?.("#nexusReservoirOrder");
    if(form){
      selectedId=String(new FormData(form).get("reservoirId")||"");
      preview(form);
    }
  });
  root.addEventListener("submit",e=>{
    if(e.target.id!=="nexusReservoirOrder"&&e.target.id!=="nexusReservoirAdd"&&
      !e.target.matches?.("[data-reservoir-level]"))return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if(busy)return;
    if(e.target.id==="nexusReservoirOrder"){
      applyOrder(e.target).catch(err=>{error=String(err.message||err);rp.toast(error);rerender();});
      return;
    }
    try{
      const d=new FormData(e.target);
      if(e.target.id==="nexusReservoirAdd"){
        const name=cleanName(d.get("name"));
        if(!namePattern.test(name))throw Error("Nome inválido. Use de 2 a 40 caracteres.");
        if(S.reservoirs.length>=12)throw Error("Limite de 12 reservatórios.");
        if(S.reservoirs.some(r=>folded(r.name)===folded(name)))
          throw Error("Já existe um reservatório com este nome.");
        const id="r-"+Math.random().toString(36).slice(2,12);
        S.reservoirs.push({id,name,level:validValue(d.get("level"))});
        selectedId=id;
        rp.save();rp.rerender();rp.toast("Reservatório cadastrado.");
      }else{
        const item=itemById(e.target.dataset.reservoirLevel);
        if(!item)throw Error("Reservatório não encontrado.");
        item.level=validValue(d.get("level"));
        rp.save();rp.rerender();rp.toast("Saldo de "+item.name+" salvo.");
      }
    }catch(err){error=String(err.message||err);rp.toast(error);rp.rerender();}
  },true);
  root.addEventListener("click",e=>{
    const button=e.target.closest?.("[data-reservoir-delete]");
    if(!button||busy)return;
    e.preventDefault();e.stopImmediatePropagation();
    const row=itemById(button.dataset.reservoirDelete);
    if(!row)return;
    if(!confirm("Remover o reservatório fictício '"+row.name+"'? O histórico será mantido."))
      return;
    S.reservoirs=S.reservoirs.filter(item=>item.id!==row.id);
    if(selectedId===row.id)selectedId=S.reservoirs[0]?.id||"";
    rp.save();rp.rerender();rp.toast("Reservatório removido.");
  },true);
  return views;
};
})();
