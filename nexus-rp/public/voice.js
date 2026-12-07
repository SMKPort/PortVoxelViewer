"use strict";
(function(){
window.NexusRPVoiceUpgrade=function(rp,views){
  const E=rp.escape,toast=rp.toast;
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  const WAKE=/^(?:(?:ei|ol[aá])\s+)?(?:nexus|n[eé]xo|nexos)(?:\s+a[eé]?terna)?(?=$|[\s,.!?:;])/i;
  const HISTORY_KEY="nexus-rp-voice-history-v3";
  const OPTIONS_KEY="nexus-rp-voice-preferences-v3";
  let settings={continuous:true,remember:false,useMemories:false},history=[];
  try{
    const saved=JSON.parse(localStorage.getItem(OPTIONS_KEY)||"null");
    if(saved&&typeof saved==="object"){
      settings.continuous=saved.continuous!==false;
      settings.remember=saved.remember===true;
       settings.useMemories=saved.useMemories===true;
    }
    if(settings.remember){
      const stored=JSON.parse(localStorage.getItem(HISTORY_KEY)||"[]");
      if(Array.isArray(stored))history=stored.filter(x=>x&&(x.role==="user"||x.role==="model")&&typeof x.text==="string").slice(-24);
    }
  }catch(error){history=[];}
  let active=false,recognition=null,busy=false,waitingUntil=0,conversationUntil=0;
  let lastTranscript="",lastReply="",lastError="",lastInterim="",restartTimer=0;
  let lastMemoryContext="";
  let lastHandled="",lastHandledAt=0,aiInfo=null,pending=[];
  let spellInfo=null,spellFetchAt=0,spellError="";
  const button=(id,label,style)=>'<button type="button" class="btn '+style+'" data-voice="'+id+'">'+label+'</button>';
  function store(){
    try{
      localStorage.setItem(OPTIONS_KEY,JSON.stringify(settings));
      if(settings.remember)localStorage.setItem(HISTORY_KEY,JSON.stringify(history.slice(-24)));
      else localStorage.removeItem(HISTORY_KEY);
    }catch(error){lastError="Não foi possível salvar a conversa neste navegador.";}
  }
  function view(){
    const capable=!!Recognition;
    const status=aiInfo===null?"VERIFICAÇÃO PENDENTE":aiInfo.configured?"IA DISPONÍVEL":"CONFIGURE CHAVE DE IA";
    const config=rp.state.config;
    const channel=config.chatChannel==="custom"?
      "/"+String(config.chatCustomCommand||"rp").replace(/^\//,""):
      config.chatChannel==="global"?"chat global":"/l";
    const prefixStyle=config.chatFormatting??"&6&l";
    const bodyStyle=config.chatBodyFormatting??"&f";
    const recent=history.slice(-10).map(h=>'<div class="voice-history-line '+(h.role==="model"?"nexus":"port")+'"><strong>'+ (h.role==="model"?"NEXUS":"PORT")+'</strong><span>'+E(h.text)+'</span></div>').join("");
    return '<div class="eyebrow">NEXUS ATERNA / CONVERSAÇÃO LIVRE</div>'+
      '<h1 class="heading">Fale com o Nexus</h1>'+
      '<p class="subheading">A IA conversa sobre qualquer assunto e lembra o contexto das falas anteriores. Você fala pelo microfone, e o Nexus responde exclusivamente pelo chat do Minecraft.</p>'+
      '<div class="grid two">'+
      '<section class="card voice-card"><div class="card-header"><h2>MICROFONE E CONTEXTO</h2></div>'+
        '<div class="voice-indicator '+(active?"listening":"")+'" id="voiceIndicator"><span class="voice-dot"></span><div>'+
          '<strong id="voiceState">'+(active?"ESCUTANDO":"MICROFONE DESLIGADO")+'</strong>'+
          '<small id="voiceDetail">'+E(detail())+'</small></div></div>'+
        '<div class="buttons">'+button("start","🎙 ATIVAR MICROFONE","gold")+button("stop","■ DESLIGAR","ghost")+'</div>'+
        '<div class="divider"></div>'+
        '<label class="field inline"><input type="checkbox" data-voice-option="continuous" '+(settings.continuous?"checked":"")+'><span>Conversa contínua (não repetir “Nexus” por até 2 minutos entre falas)</span></label>'+
        '<label class="field inline"><input type="checkbox" data-voice-option="remember" '+(settings.remember?"checked":"")+'><span>Lembrar conversa neste navegador após fechar a página</span></label>'+ 
        '<label class="field inline"><input type="checkbox" data-voice-option="useMemories" '+(settings.useMemories?"checked":"")+'><span>Consultar memórias do Minecraft no Gemini (precisa de /nexusclient memory ai on)</span></label>'+ 
        '<p class="hint">Envia apenas até seis lembranças relevantes por pergunta. Não armazena o arquivo completo de memórias na Render.</p>'+
        '<div class="voice-ai-state" id="voiceAIStatus"><strong>'+status+'</strong><small>'+(aiInfo?.model?E(aiInfo.model):"Gemini via Render")+'</small></div>'+
        '<div class="buttons">'+button("check","VERIFICAR IA","ghost")+button("clear","LIMPAR CONVERSA","ghost")+'</div>'+
        '<div class="divider"></div>'+
        '<h3>CONJURAÇÃO DIRETO PELO SITE</h3>'+
        '<p class="hint">Diga "Nexus, Divine Smite" ou "Nexus, lance cura". '+
        'O site encaminha a ordem ao mod, que verifica a magia equipada e usa o QuickCast do Iron\'s Spells. '+
        'Não precisa ligar o microfone offline VoiceCast nem usar Gemini. '+
        'Autorize cada sessão no jogo com <code>/nexusclient voicebridge on</code>.</p>'+
        '<div class="buttons">'+button("spells","VER MAGIAS EQUIPADAS","ghost")+'</div>'+
        (spellError?'<p class="hint voice-error">'+E(spellError)+'</p>':"")+
        (spellInfo?'<div class="notice"><strong>MOD: '+(spellInfo.online?"ONLINE":"OFFLINE")+
          ' | CONJURAÇÃO: '+(spellInfo.authorized?"AUTORIZADA":"DESATIVADA")+'</strong><p>'+
          (spellInfo.ready?
            (spellInfo.spells.length?spellInfo.spells.slice(0,12).map(s=>E(s.names[0]||s.id)).join(", "):
              "Nenhuma magia equipada identificada.")+
            : "Aguardando Nexus Client atualizado (versão 4.0.0-alpha.7 ou posterior).")+
          '</p></div>':"")+
        (!capable?'<div class="notice">Reconhecimento de voz não disponível neste navegador. Use Chrome ou Edge com microfone habilitado, ou o campo de texto ao lado.</div>':'')+
        '<p class="hint">Ative o microfone e diga “Nexus, injete 15% de adrenalina” ou “Nexus, quanto de adrenalina resta?”. O Nexus consultará os reservatórios cadastrados nesta mesma sessão. Depois converse naturalmente. O navegador precisa permanecer ativo e pode enviar o áudio ao serviço de reconhecimento próprio. Sua transcrição é encaminhada ao Gemini para responder.</p></section>'+
      '<section class="card voice-card"><div class="card-header"><h2>DIÁLOGO</h2></div>'+
        '<div class="voice-transcript"><small>VOCÊ</small><p id="voiceTranscript">'+E(lastInterim||lastTranscript||"Aguardando sua voz...")+'</p></div>'+
        '<div class="voice-transcript"><small>NEXUS ATERNA</small><p id="voiceReply">'+E(lastReply||"Aguardando pergunta...")+'</p></div>'+
        '<p class="hint voice-error" id="voiceError">'+E(lastError)+'</p>'+ 
        '<p class="hint" id="voiceMemoryInfo">'+E(lastMemoryContext)+'</p>'+
        '<form id="voiceTestForm"><label class="field"><span class="field-label">CONVERSAR POR TEXTO (SEM MICROFONE)</span>'+
        '<textarea name="transcript" maxlength="500" rows="2" placeholder="Pode falar de qualquer assunto ou continuar a conversa..." required></textarea></label>'+
        '<div class="buttons"><button class="btn alt" type="submit">ENVIAR PARA O NEXUS</button></div></form>'+
        '<div class="divider"></div><div class="voice-history" id="voiceHistory">'+(recent||'<p class="hint">Sua conversa aparecerá aqui.</p>')+'</div>'+
        '<p class="hint">Pedidos de aplicação, consulta de saldos e avisos de falta de recursos são interpretados pela Voz do Nexus. Os níveis são guardados na aba Reservatórios Arcanos deste navegador.</p>'+
        '<p class="hint">Destino das respostas Gemini: <strong>'+E(channel)+
        '</strong>. Prefixo '+E(prefixStyle)+'[Nexus Aterna] e mensagem &amp;r'+E(bodyStyle)+
        '. Configurável em Configurações. Requer mod pareado e /nexusclient chat on. A IA não executa comandos do Minecraft por voz.</p></section></div>';
  }
  function detail(){
    if(busy)return "Aguardando a resposta da IA...";
    if(waitingUntil>Date.now())return "Nome detectado. Diga sua pergunta.";
    if(conversationUntil>Date.now())return "Conversa ativa. Pode continuar falando.";
    return active?"Aguardando você chamar “Nexus”...":"Diga “Nexus, como estamos?”";
  }
  views.voz=view;
  const nav=document.querySelector("#nav");
  const config=nav?.querySelector('[data-page="config"]');
  if(config&&!nav.querySelector('[data-page="voz"]')){
    const item=document.createElement("button");item.className="nav-button";
    item.dataset.page="voz";item.innerHTML='<span>◉</span> Voz do Nexus';config.before(item);
  }
  function update(){
    const indicator=document.querySelector("#voiceIndicator");
    if(indicator)indicator.classList.toggle("listening",active);
    const state=document.querySelector("#voiceState");
    if(state)state.textContent=active?"ESCUTANDO":"MICROFONE DESLIGADO";
    const text=document.querySelector("#voiceDetail");
    if(text)text.textContent=detail();
    const said=document.querySelector("#voiceTranscript");
    if(said)said.textContent=lastInterim||lastTranscript||"Aguardando sua voz...";
    const reply=document.querySelector("#voiceReply");
    if(reply)reply.textContent=lastReply||"Aguardando pergunta...";
    const context=document.querySelector("#voiceMemoryInfo");
    if(context)context.textContent=lastMemoryContext;
    const error=document.querySelector("#voiceError");
    if(error)error.textContent=lastError;
    const ai=document.querySelector("#voiceAIStatus");
    if(ai)ai.querySelector("strong").textContent=aiInfo===null?"VERIFICAÇÃO PENDENTE":aiInfo.configured?"IA DISPONÍVEL":"CONFIGURE CHAVE DE IA";
    const h=document.querySelector("#voiceHistory");
    if(h){
      h.replaceChildren();
      if(!history.length){const p=document.createElement("p");p.className="hint";p.textContent="Sua conversa aparecerá aqui.";h.appendChild(p);}
      for(const turn of history.slice(-10)){
        const line=document.createElement("div");line.className="voice-history-line "+(turn.role==="model"?"nexus":"port");
        const name=document.createElement("strong");name.textContent=turn.role==="model"?"NEXUS":"PORT";
        const message=document.createElement("span");message.textContent=turn.text;
        line.append(name,message);h.appendChild(line);
      }
      h.scrollTop=h.scrollHeight;
    }
    const start=document.querySelector('[data-voice="start"]');if(start)start.disabled=active||!Recognition;
    const stop=document.querySelector('[data-voice="stop"]');if(stop)stop.disabled=!active;
  }
  async function checkAI(){
    const access=rp.getAccess?.()||"";
    if(!access){lastError="Configure NEXUS_RP_ACCESS_KEY em Configurações antes de continuar.";update();return;}
    try{
      const resp=await fetch("/api/client/ai/status",{headers:{"X-Nexus-Key":access,"Accept":"application/json"},signal:AbortSignal.timeout(12000)});
      const data=await resp.json();
      if(!resp.ok)throw Error(data.error||"Erro ao verificar IA.");
      aiInfo=data;
      if(!data.configured)lastError="Falta NEXUS_GEMINI_API_KEY nas variáveis privadas da Render. Sem ela, as conversas livres ficam indisponíveis.";
      else lastError="";
    }catch(error){lastError=String(error.message||error);}
    update();
  }
  const spellNormalize=text=>String(text||"").normalize("NFD")
    .replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ")
    .trim().replace(/\s+/g," ");
  async function inspectSpells(force=false){
    if(!force&&spellInfo&&Date.now()-spellFetchAt<3000)return spellInfo;
    const key=rp.getAccess?.();
    if(!key)throw Error("Configure a chave HTTPS do Nexus antes de conjurar.");
    const response=await fetch("/api/client/spells",{
      headers:{"X-Nexus-Key":key,"Accept":"application/json"},
      cache:"no-store",signal:AbortSignal.timeout(11000)
    });
    const data=await response.json();
    if(!response.ok)throw Error(data.error||"Não foi possível consultar as magias.");
    spellInfo=data;spellFetchAt=Date.now();
    return spellInfo;
  }
  async function handleSpellTurn(turn){
    const original=String(turn.raw||"").trim();
    const clean=spellNormalize(original);
    if(!/^(nexus|nexo|nexos)\s+/.test(clean))return null;
    const explicit=/^(nexus|nexo|nexos)\s+(?:execute|executa|cast|casta|castar|conjure|conjura|conjurar|lancar|lance)\s+/.test(clean);
    // Normal conversation must keep working if the spell inventory API is down.
    // Only explicit cast instructions need an inventory response to proceed.
    let data;
    try{data=await inspectSpells();}
    catch(error){if(explicit)throw error;return null;}
    const verbs=["","execute ","execute o ","execute a ","executa ","executa o ",
      "cast ","casta ","castar ","conjure ","conjura ","conjurar ","lancar ","lance "];
    const wakes=["nexus","nexo","nexos"];
    let found=null,conflicted=false;
    for(const item of data.spells||[]){
      for(const name of item.names||[]){
        const alias=spellNormalize(name);
        if(wakes.some(w=>verbs.some(v=>clean===w+" "+v+alias))){
          if(found&&(found.id!==item.id||found.slot!==item.slot))conflicted=true;
          found=item;break;
        }
      }
    }
    if(!found&&!explicit)return null;
    if(conflicted)throw Error("Magia ambígua. Equipe apenas uma magia com esse nome.");
    if(!found)throw Error("Magia não reconhecida ou não equipada. Confira a lista de magias no painel.");
    if(!data.ready)throw Error("Atualize o Nexus Client para a versão com suporte à conjuração pelo site.");
    if(!data.authorized)throw Error("Conjuração bloqueada no mod. Use /nexusclient voicebridge on.");
    const result=await rp.clientQueue("/spell/cast",{phrase:original});
    const reply=String(result.response||"Pedido de conjuração enviado ao Minecraft.");
    lastReply=reply;lastMemoryContext="Magia validada no cliente. Mana e cooldown: autoridade do servidor.";
    history.push({role:"user",text:turn.question.slice(0,500)},
      {role:"model",text:reply.slice(0,450)});
    history=history.slice(-24);store();
    rp.log("Voz do Nexus solicitou a conjuração de "+found.id+".","VOZ");
    return {handled:true,reply,spell:found.id};
  }
  async function sendTurn(turn){
    if(rp.state.config.connectionMode!=="client")throw Error("Ative o modo NEXUS CLIENT nas Configurações.");
    if(!rp.clientQueue)throw Error("Módulo Nexus Client indisponível.");
    const config=rp.state.config;
    const channel=["local","global","custom"].includes(config.chatChannel)?
      config.chatChannel:"local";
    // Reservoir commands are resolved against the owner's saved RP inventory.
    // Do not ask Gemini to calculate balances or guess which resource exists.
    const resource=typeof rp.reservoirVoiceTurn==="function"
      ?await rp.reservoirVoiceTurn(turn.question):null;
    if(resource?.handled){
      lastReply=resource.reply;
      lastMemoryContext=resource.context||"Reservatório consultado no painel do Port.";
      history.push({role:"user",text:turn.question.slice(0,500)},
        {role:"model",text:lastReply.slice(0,450)});
      history=history.slice(-24);
      store();
      rp.log("Voz do Nexus: consulta aos reservatórios realizada.","VOZ");
      return resource;
    }
    // Spellcasting uses the same equipped-spell grammar as the offline VoiceCast,
    // but no Vosk or Gemini. Unknown conversation continues to the normal IA.
    const spell=await handleSpellTurn(turn);
    if(spell?.handled)return spell;
    const affinities=rp.state.config.shareAffinitiesAI===true&&
      typeof window.NexusRPAffinitySelect==="function"?
      window.NexusRPAffinitySelect(turn.question,rp.state.affinities||[],6):[];
    const result=await rp.clientQueue("/voice",{
      transcript:turn.raw,followUp:turn.followUp,
      history:history.slice(-16),memoryLookup:settings.useMemories===true,
      affinities,
      reservoirs:typeof rp.reservoirContext==="function"?
        rp.reservoirContext(turn.question):[],
      channel,command:config.chatCustomCommand||"",
      format:config.chatFormatting??"&6&l",
      bodyFormat:config.chatBodyFormatting??"&f"
    });
    lastReply=result.reply||"Resposta encaminhada ao Minecraft.";
    lastMemoryContext="Memórias consultadas: "+Number(result.memoryUsed||0)+
      " | Afinidades consultadas: "+Number(result.affinityUsed||0)+".";
    history.push({role:"user",text:turn.question.slice(0,500)},{role:"model",text:lastReply.slice(0,450)});
    history=history.slice(-24);
    store();
    rp.log("Conversa livre do Nexus encaminhada ao Minecraft.","VOZ");
    return result;
  }
  async function drain(){
    if(busy)return;
    busy=true;update();
    while(pending.length){
      const turn=pending.shift();
      lastTranscript=turn.question;lastInterim="";lastError="";update();
      try{await sendTurn(turn);}
      catch(error){lastError=String(error?.message||error);toast("Nexus: "+lastError);}
      if(settings.continuous)conversationUntil=Date.now()+120000;
      update();
    }
    busy=false;update();
  }
  function add(raw,question,followUp){
    if(pending.length>=3){toast("Conversa ocupada. Aguarde uma resposta.");return;}
    pending.push({raw,question,followUp});
    conversationUntil=settings.continuous?Date.now()+120000:0;
    drain();
  }
  function consume(raw,typed=false){
    const phrase=String(raw||"").trim();
    if(!phrase)return;
    const now=Date.now();
    if(!typed&&phrase===lastHandled&&now-lastHandledAt<6500)return;
    lastHandled=phrase;lastHandledAt=now;
    if(typed){
      const cleaned=phrase.replace(WAKE,"").replace(/^[\s,.!?:;]+/,"").trim()||phrase;
      add(phrase,cleaned,true);
      return;
    }
    const match=phrase.match(WAKE);
    if(match){
      const question=phrase.slice(match[0].length).replace(/^[\s,.!?:;]+/,"").trim();
      if(!question){waitingUntil=now+10000;conversationUntil=0;lastTranscript=phrase;lastReply="Estou ouvindo. Continue.";update();return;}
      waitingUntil=0;add(phrase,question,false);return;
    }
    if(waitingUntil>now||settings.continuous&&conversationUntil>now){
      waitingUntil=0;add(phrase,phrase,true);
    }
  }
  function stop(){
    active=false;waitingUntil=0;conversationUntil=0;lastInterim="";pending=[];
    clearTimeout(restartTimer);
    try{recognition?.stop();}catch(error){}
    update();
  }
  function start(){
    if(!Recognition){lastError="Reconhecimento de fala indisponível neste navegador.";update();return;}
    if(active)return;
    if(!rp.getAccess?.()){lastError="Informe o código HTTPS em Configurações.";update();return;}
    active=true;lastError="";waitingUntil=0;
    const rec=recognition=new Recognition();
    rec.lang="pt-BR";rec.continuous=true;rec.interimResults=true;rec.maxAlternatives=1;
    rec.onresult=event=>{
      for(let i=event.resultIndex;i<event.results.length;i++){
        const r=event.results[i],heard=r?.[0]?.transcript||"";
        if(r.isFinal){lastInterim="";consume(heard);}
        else lastInterim=heard;
      }
      update();
    };
    rec.onerror=event=>{
      const error=String(event.error||"desconhecido");
      if(["not-allowed","service-not-allowed","audio-capture","network","language-not-supported"].includes(error)){active=false;clearTimeout(restartTimer);}
      if(error!=="no-speech")lastError="Erro no microfone ("+error+"). Verifique as permissões e sua conexão.";
      update();
    };
    rec.onend=()=>{
      if(!active){update();return;}
      clearTimeout(restartTimer);
      restartTimer=setTimeout(()=>{
        if(active)try{rec.start();}
        catch(error){active=false;lastError="O navegador interrompeu o microfone. Ative novamente.";update();}
      },700);
    };
    try{rec.start();}
    catch(error){active=false;lastError="Não foi possível ligar o microfone: "+error.message;}
    checkAI();update();
  }
  document.querySelector("#content")?.addEventListener("click",event=>{
    const el=event.target.closest("[data-voice]");
    if(!el)return;
    const action=el.dataset.voice;
    if(action==="start")start();
    if(action==="stop")stop();
    if(action==="check")checkAI();
    if(action==="spells")inspectSpells(true).then(()=>{spellError="";rp.rerender();})
      .catch(err=>{spellError=String(err.message||err);rp.rerender();});
    if(action==="clear"){
      history=[];pending=[];lastReply="";lastTranscript="";
      conversationUntil=0;waitingUntil=0;store();update();toast("Histórico de diálogo apagado deste navegador.");
    }
  });
  document.querySelector("#content")?.addEventListener("change",event=>{
    const key=event.target?.dataset?.voiceOption;
    if(!["continuous","remember","useMemories"].includes(key))return;
    settings[key]=event.target.checked===true;
    if(!settings.continuous)conversationUntil=0;
    store();update();
  });
  document.querySelector("#content")?.addEventListener("submit",event=>{
    if(event.target.id!=="voiceTestForm")return;
    event.preventDefault();
    const input=event.target.querySelector('[name="transcript"]');
    const text=input?.value||"";
    if(input)input.value="";
    consume(text,true);
  });
  window.addEventListener("beforeunload",stop);
  return views;
};
})();