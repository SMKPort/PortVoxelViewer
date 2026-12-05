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
  const nameBoundary=/[\p{L}\p{N}]/u;
  function mentionsName(text,name){
    const phrase=folded(text),query=folded(name);
    if(!query)return false;
    let pos=phrase.indexOf(query);
    while(pos>=0){
      const before=pos===0?"":phrase[pos-1];
      const after=phrase[pos+query.length]||"";
      if((!before||!nameBoundary.test(before))&&(!after||!nameBoundary.test(after)))
        return true;
      pos=phrase.indexOf(query,pos+1);
    }
    return false;
  }


  // Voice commands change only fictional resource balances. AI narrates, never calculates.
  function voiceIntent(question){
    const phrase=folded(question).replace(/[?!;:]+/g," ").replace(/\s+/g," ").trim();
    const apply=/\b(?:injet\w*|aplic\w*|administr\w*|consum\w*|gast\w*|liber\w*|usar|use|utiliz\w*|dosar|dose|dosagem)\b/u.test(phrase);
    const refill=/\b(?:recarreg\w*|reabastec\w*|abastec\w*|adicion\w*|preench\w*|repor|reponha)\b/u.test(phrase);
    const hasReservoirWord=/\b(?:reservatori\w*|reservas?|recursos?|estoques?|suprimentos?)\b/u.test(phrase);
    const listing=/\b(?:quais|quantos|lista|liste|listar|mostra|mostre|mostrar|todos|disponiveis)\b/u.test(phrase)&&hasReservoirWord;
    const signal=/\b(?:quanto|quanta|quantidade|saldo|nivel|porcentagem|percentual|resta|restante|disponivel|acabou|esgotou|vazio|vazia|tenho|tem|possuo|status|situacao|verifique|verificar)\b/u.test(phrase)||
      /\b(?:como estao|o que ha)\b/u.test(phrase);
    const matches=S.reservoirs.filter(r=>mentionsName(phrase,r.name));
    const namedStatus=/\b(?:quanto|quanta|saldo|nivel|porcentagem|percentual|resta)\b.{0,35}\b(?:de|da|do)\s+[\p{L}]/u.test(phrase);
    const query=signal&&(hasReservoirWord||matches.length>0||namedStatus);
    if(!apply&&!refill&&!listing&&!query)return null;
    if(listing&&!apply&&!refill)return {kind:"list"};
    if(matches.length>1)return {kind:"ambiguous"};
    const cleaned=String(question).normalize("NFD").replace(/[\u0300-\u036f]/g,"")
      .toLowerCase().replace(/[?!;:]+/g," ").replace(/\s+/g," ").trim();
    const percentageName=cleaned.match(/(?:\d{1,3}(?:[.,]\d)?\s*(?:%|por cento))\s+(?:de|da|do)\s+(?:(?:meu|minha|o|a|um|uma)\s+)?(?:reservatorio\s+(?:de|da|do)\s+)?([\p{L}\p{N}][\p{L}\p{N} ._()/-]{0,60})/u);
    const reservoirName=cleaned.match(/\breservatorio\s+(?:de|da|do)\s+([\p{L}\p{N}][\p{L}\p{N} ._()/-]{0,60})/u);
    const afterDe=cleaned.match(/\b(?:quanto|quanta|saldo|nivel|porcentagem|percentual|resta|tenho)\b.{0,40}?\b(?:de|da|do)\s+([\p{L}\p{N}][\p{L}\p{N} ._()/-]{0,60})/u);
    const afterTem=cleaned.match(/\b(?:tem|tenho)\s+(?:algum\s+|um\s+|uma\s+)?(?:reservatorio\s+(?:de|da|do)\s+)?([\p{L}][\p{L}\p{N} ._()/-]{0,60})/u);
    const requested=(percentageName?.[1]||reservoirName?.[1]||afterDe?.[1]||afterTem?.[1]||"")
      .replace(/\s+(?:agora|por favor|para mim|pra mim|disponivel|disponiveis|restante|atualmente|hoje|ainda|nesse momento|no momento|que sobrou|estou usando|tenho|resta|sobrou|ficou)\b.*$/u,"")
      .trim();
    if(percentageName?.[1]&&matches.length===1&&
        !folded(percentageName[1].trim()).startsWith(folded(matches[0].name)))
      return {kind:"missing",name:percentageName[1].trim().split(" ")[0].slice(0,40)};
    if(matches.length===0&&requested){
      if(/^(?:algum|alguns|meus?|reservatorios?|disponiveis?)$/u.test(requested))
        return {kind:"list"};
      return {kind:"missing",name:requested.slice(0,40)};
    }
    let row=matches[0];
    if(!row&&S.reservoirs.length===1&&!requested)row=S.reservoirs[0];
    if(!apply&&!refill)return row?{kind:"status",id:row.id}:{kind:"list"};
    if(/\b(?:nao|nunca|sem|cancele|cancelar|evite|pare|se eu|caso eu|e se|poderia|deveria|pode|posso|consegue|e possivel|da para)\b/u.test(phrase))
      return {kind:"no-action"};
    const amounts=[...phrase.matchAll(/(^|[^\d.,])(\d{1,3}(?:[.,]\d)?)\s*(?:%|por cento)/gu)];
    if(amounts.length!==1)return {kind:"need-amount"};
    const amount=Number(amounts[0][2].replace(",","."));
    if(!Number.isFinite(amount)||amount<=0||amount>100||
       Math.abs(amount*10-Math.round(amount*10))>1e-7)
      return {kind:"invalid-amount"};
    if(!row)return {kind:"need-name"};
    return {kind:refill?"refill":"apply",id:row.id,amount:round(amount)};
  }
  rp.reservoirContext=question=>{
    fixState();
    const phrase=folded(question);
    if(!/\breservatori\w*\b|\breservas?\b|\bestoques?\b/u.test(phrase)&&
       !S.reservoirs.some(r=>mentionsName(phrase,r.name)))return [];
    return S.reservoirs.slice(0,12).map(r=>({name:r.name,level:r.level}));
  };
  const reservoirFromOrder=(order,chosen)=>{
    const matches=S.reservoirs.filter(r=>folded(order).includes(folded(r.name)));
    if(matches.length>1)throw Error("A ordem cita mais de um reservatório. Cite apenas um.");
    return matches[0]||itemById(chosen);
  };
  const extractAmount=order=>{
    if(!/(?:injet|aplic|administr|utiliz|consum|liber|dosag|dosar|injec|usar|use)/i.test(folded(order)))
      throw Error("Escreva uma ordem de aplicação, por exemplo: 'Nexus, injete 15%'.");
    const matches=[...order.matchAll(/(^|[^\d.,])(\d{1,3}(?:[.,]\d)?)\s*%/g)];
    if(matches.length!==1)throw Error("A ordem precisa de um único percentual, como 15%.");
    return validValue(matches[0][2].replace(",","."),true);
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
      '<p class="subheading">Cadastre e ajuste os recursos fictícios da prótese. '+
      'Para pedir uma aplicação, fale normalmente na aba Voz do Nexus. '+
      'Ele consultará os saldos e responderá no chat que você configurou.</p>'+
      '<div class="notice">SIMULAÇÃO DE MINECRAFT: nenhum equipamento físico é acionado. '+
      'Uma aplicação de 15% reduz um reservatório de 75% para 60% '+
      '(15 pontos percentuais da capacidade total).</div>'+
      '<div class="buttons" style="margin:16px 0">'+
        '<button type="button" class="btn gold" data-action="go-voz">🎙 ABRIR VOZ DO NEXUS</button>'+
      '</div>'+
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
      '<section class="card"><div class="card-header"><h2>OPÇÃO MANUAL (SEM MICROFONE)</h2></div>'+
        '<p class="hint">Para conversar por voz ou texto, utilize preferencialmente a aba Voz do Nexus. '+
        'Este formulário continua disponível como alternativa direta.</p>'+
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

  async function commitApplication(item,amount){
    const before=validValue(item.level),after=round(before-amount);
    if(after<0)throw Error("Saldo insuficiente: "+item.name+" tem "+display(before)+
      ", mas você pediu "+display(amount)+".");
    if(S.config?.connectionMode!=="client")
      throw Error("Selecione Nexus Client nas Configurações.");
    if(!rp.getAccess?.())throw Error("Configure a chave HTTPS do Nexus nas Configurações.");
    if(!rp.clientQueue)throw Error("Nexus Client indisponível. Atualize o site.");
    // The AI only narrates an already validated command. Update is after all
    // Minecraft client ACKs. Avoid mutation if another tab changed the balance.
    const result=await rp.clientQueue("/reservoir/apply",
      safeAction({name:item.name,before,amount,after}));
    const current=itemById(item.id);
    if(!current||Math.abs(current.level-before)>1e-7)
      throw Error("Saldo mudou durante a operação. Confira antes de repetir.");
    current.level=after;
    const reply=String(result.reply||"Aplicação narrativa encaminhada.").slice(0,420);
    S.reservoirHistory.unshift({
      at:new Date().toISOString(),name:current.name,before,amount,after,reply,
      model:String(result.model||"Gemini").slice(0,50)
    });
    S.reservoirHistory=S.reservoirHistory.slice(0,30);
    lastReply=reply;
    rp.log("Aplicados "+display(amount)+" de "+current.name+
      ". Saldo: "+display(after),"RESERVATÓRIO");
    rp.save();
    return {handled:true,reply,kind:"application",name:current.name,before,amount,after};
  }
  async function applyOrder(form){
    if(busy)return;
    const values=new FormData(form);
    const order=String(values.get("order")||"").trim().slice(0,180);
    const selected=String(values.get("reservoirId")||"");
    const reservoir=reservoirFromOrder(order,selected);
    if(!reservoir)throw Error("Selecione um reservatório válido.");
    // An explicitly named unknown must never fall back to the dropdown choice.
    const voice=voiceIntent(order);
    if(voice?.kind==="missing")throw Error("Reservatório não cadastrado: "+voice.name+".");
    if(voice?.kind==="ambiguous")throw Error("Cite apenas um reservatório.");
    const amount=extractAmount(order);
    busy=true;error="";
    if(location.hash==="#reservatorios")rerender();
    try{
      const done=await commitApplication(reservoir,amount);
      rp.toast("Saldo atualizado para "+display(done.after)+". Confira o chat.");
    }catch(e){error=String(e.message||e);rp.toast("Saldo não alterado: "+error);}
    finally{busy=false;if(location.hash==="#reservatorios")rerender();}
  }

  rp.reservoirVoiceTurn=async question=>{
    fixState();
    const intent=voiceIntent(String(question||""));
    if(!intent)return null; // Ordinary spoken conversations remain unchanged.
    if(busy)throw Error("Uma aplicação já está em andamento. Tente novamente.");
    busy=true;error="";
    try{
      let reply="",result={handled:true,kind:intent.kind};
      const row=itemById(intent.id);
      if(intent.kind==="apply"&&row&&intent.amount>row.level){
        // Shortage is a Nexus response in the selected Minecraft channel,
        // never an invisible UI-only error or a negative inventory write.
        reply="Port, não há "+display(intent.amount)+" disponíveis em "+
          row.name+". Saldo atual: "+display(row.level)+
          (row.level===0?". Reservatório vazio.":". Aplicação não realizada.");
        result={handled:true,kind:"insufficient",reply};
      }else if(intent.kind==="apply"){
        if(!row)throw Error("Reservatório não encontrado.");
        result=await commitApplication(row,intent.amount);
        reply=result.reply;
      }else{
        switch(intent.kind){
          case "list":{
            reply=S.reservoirs.length?
              "Port, reservatórios cadastrados: "+
              S.reservoirs.slice(0,5).map(r=>r.name+" "+display(r.level)).join(", ")+
              (S.reservoirs.length>5?", e outros "+(S.reservoirs.length-5)+".":"."):
              "Port, nenhum reservatório está cadastrado. Abra Reservatórios Arcanos para adicionar.";
            break;
          }
          case "status":
            reply="Port, o reservatório de "+row.name+" está com "+
              display(row.level)+(row.level===0?". Está vazio.":" disponíveis.");
            break;
          case "missing":
            reply="Port, o reservatório "+intent.name+
              " não está cadastrado. Adicione-o na aba Reservatórios Arcanos.";
            break;
          case "ambiguous":
          case "need-name":
            reply=S.reservoirs.length?
              "Port, informe qual reservatório devo usar. Diga o nome junto da porcentagem.":
              "Port, nenhum reservatório está cadastrado. Cadastre um na aba Reservatórios Arcanos.";
            break;
          case "need-amount":
          case "invalid-amount":
            reply="Port, informe uma porcentagem válida, por exemplo: "+
              "'Nexus, injete 15% de adrenalina'. Nenhum recurso foi usado.";
            break;
          case "no-action":
            reply="Port, nenhuma aplicação foi executada. "+
              "Se quiser consumir um recurso, dê a ordem diretamente.";
            break;
          case "refill":
            reply="Port, para reabastecer o reservatório, edite o nível "+
              "na aba Reservatórios Arcanos. Nada foi alterado.";
            break;
          default:
            return null;
        }
      }
      if(result.kind!=="application"){
        if(S.config?.connectionMode!=="client"||!rp.getAccess?.()||!rp.clientQueue)
          throw Error("Conecte o Nexus Client e configure o acesso HTTPS para responder no chat.");
        reply=reply.slice(0,175);
        await rp.clientQueue("/chat",{message:reply,
          channel:["custom","local","global"].includes(S.config?.chatChannel)?
            S.config.chatChannel:"local",
          command:S.config?.chatCustomCommand||"",
          format:S.config?.chatFormatting??"&6&l",
          bodyFormat:S.config?.chatBodyFormatting??"&f"});
      }
      lastReply=reply;
      return {...result,handled:true,reply,
        context:"Reservatórios do Nexus: consulta local validada. "+
        "Nenhum dado de saldo foi estimado pelo Gemini."};
    }catch(err){
      error=String(err?.message||err);
      throw err;
    }finally{
      busy=false;
      if(location.hash==="#reservatorios")rerender();
    }
  };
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
