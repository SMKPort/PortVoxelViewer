"use strict";
/* Nexus Client: ephemeral pairing and authorized Java client relay. */
const crypto=require("node:crypto");
const {getQuestion}=require("./voice_reply.js");
const {askGemini,aiStatus}=require("./ai_conversation.js");
const {synthesizeSpeech}=require("./speech_synthesis.js");
const {askPrivate}=require("./private_conversation.js");
const {route:chatRoute}=require("./chat_channel.js");
const {inventory:checkedSpells,matchingSpell}=require("./spell_voice_policy.js");
const {validate:validateReservoir,question:reservoirQuestion,checkedInventory}=require("./reservoir_rules.js");
const {notes:checkedNotes,affinities:checkedAffinities}=require("./memory_context.js");
const {checkAction:checkMemoryAction,checkRows:checkOwnerMemoryRows}=require("./owner_memory_editor.js");
const {analyzeVision,validate:validateVision}=require("./vision_analysis.js");
const {validate:checkAITelemetry}=require("./telemetry_context.js");
const JOB_MAX_AGE=120000;
function createClientRelay({send,verifyUser,limit,askAI=askGemini,getAIStatus=aiStatus,synthesize=synthesizeSpeech,privateReply=askPrivate,visionReply=analyzeVision}){
  let pair=null,session=null,eventId=0,mind=null,monitor=null,alertsState=null,hearingState=null;
  let ttsBusy=false,lastTtsAt=0,privateBusy=false,lastPrivateAt=0;
  let visionBusy=false,lastVisionAt=0,visionDay=0,visionCount=0;
  let spellsState=null,aiTelemetry=null,aiTelemetryAt=0;
  const jobs=new Map(),events=[],memoryWaiters=new Map(),memoryPanelWaiters=new Map();
  const err=(res,code,message)=>{send(res,code,{ok:false,error:message});return true;};
  const hash=s=>crypto.createHash("sha256").update(String(s||"")).digest("hex");
  function tokenOk(req){
    return session&&session.tokenHash===hash(req.headers["x-nexus-client"]);
  }
  function guardUser(req,res){if(!verifyUser(req)){err(res,401,"Código de acesso do painel incorreto.");return false;}return true;}
  function guardClient(req,res){if(!tokenOk(req)){err(res,401,"Cliente não pareado ou sessão expirada.");return false;}return true;}
  async function body(req,max=5000){
    let raw="";for await(const chunk of req){raw+=chunk.toString("utf8");if(raw.length>max)throw Error("Requisição excede o limite.");}
    try{const json=JSON.parse(raw);if(!json||typeof json!=="object")throw Error();return json;}catch(e){throw Error("JSON inválido.");}
  }
  function health(){
    return {online:!!session&&Date.now()-session.lastSeen<15000,paired:!!session,player:session?.player||null,lastSeen:session?.lastSeen?new Date(session.lastSeen).toISOString():null,events:eventId,pending: [...jobs.values()].filter(j=>!j.done).length,mode:"client"};
  }
  function cleanup(){
    for(const [id,j] of jobs)if(Date.now()-j.createdAt>JOB_MAX_AGE){if(!j.done){j.done=true;j.success=false;j.error="Cliente desconectado ou tempo esgotado.";}if(Date.now()-j.createdAt>240000)jobs.delete(id);}
  }
  function enqueue(type,payload,readyAt=Date.now()){
    cleanup();if(!session||Date.now()-session.lastSeen>15000)throw Error("Nexus Client offline. Abra o Minecraft e verifique o pareamento.");
    const pending=[...jobs.values()].filter(x=>!x.done).length;
    if(pending>=20)throw Error("Fila cheia. Aguarde concluir as ações atuais.");
    const id=crypto.randomUUID(),job={id,type,payload,createdAt:Date.now(),readyAt,claimedAt:0,done:false,success:null,error:"",output:""};
    jobs.set(id,job);return {ok:true,queued:true,jobId:id};
  }
  function resolveMemoryWaiters(){
    for(const done of memoryWaiters.values())done([]);
    memoryWaiters.clear();
    for(const done of memoryPanelWaiters.values())done({ok:false,error:"Pareamento alterado."});
    memoryPanelWaiters.clear();
  }
  function lookupOwnerMemories(question){
    // Only one paired Minecraft client can fulfill this authenticated job.
    // Retrieved text is consumed in this request, never held in server state.
    const job=enqueue("memory_lookup",{question:String(question).slice(0,500)});
    return new Promise(resolve=>{
      const timer=setTimeout(()=>{
        memoryWaiters.delete(job.jobId);
        resolve([]);
      },6500);
      memoryWaiters.set(job.jobId,value=>{
        clearTimeout(timer);
        memoryWaiters.delete(job.jobId);
        resolve(checkedNotes(value));
      });
    });
  }
  function numericValue(value,min,max,fallback){
    if(value===null||value===undefined||value==="")return fallback;
    const n=Number(value);
    return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;
  }
  const ALERT_KINDS=new Set(["heavy","streak","structure","risk","recovery","critical","mind"]);
  const ALERT_FLAGS=["heavy","streak","structure","risk","recovery","critical"];
  const ALERT_ROUTES=["heavy","streak","structure","risk","recovery","critical","mind","arcane"];
  const ALERT_DESTINATIONS=new Set(["off","hud","chat","both"]);
  function alertSettings(data){
    const settings={};
    for(const kind of ALERT_FLAGS){
      if(typeof data[kind]!=="boolean")throw Error("Configuração inválida para "+kind+".");
      settings[kind]=data[kind];
    }
    if(!Number.isInteger(data.cooldownSeconds)||data.cooldownSeconds<15||data.cooldownSeconds>180)
      throw Error("O intervalo entre avisos deve estar entre 15 e 180 segundos.");
    settings.cooldownSeconds=data.cooldownSeconds;
    if(data.routes!==undefined){
      if(!data.routes||typeof data.routes!=="object"||Array.isArray(data.routes))
        throw Error("Configuração de destinos inválida.");
      const routes={};
      for(const kind of ALERT_ROUTES){
        const destination=data.routes[kind];
        if(typeof destination!=="string"||!ALERT_DESTINATIONS.has(destination))
          throw Error("Destino inválido para "+kind+".");
        routes[kind]=destination;
      }
      settings.routes=routes;
    }
    return settings;
  }
  function alertHistory(data){
    if(!Array.isArray(data))throw Error("Histórico de alertas inválido.");
    return data.slice(-30).map(item=>{
      if(!item||!ALERT_KINDS.has(item.kind)||typeof item.text!=="string"||
        item.text.length>210||item.text.length<1||
        typeof item.at!=="string"||Number.isNaN(Date.parse(item.at)))
        throw Error("Entrada inválida no histórico de alertas.");
      return {
        kind:item.kind,
        text:item.text.replace(/[\u0000-\u001f\u007f]/g," ").slice(0,210),
        at:new Date(item.at).toISOString()
      };
    });
  }
  function splitChatReply(text,maxChars=194){
    let remaining=String(text).replace(/[\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim();
    const chunks=[];
    while(remaining&&chunks.length<2){
      if(remaining.length<=maxChars){chunks.push(remaining);break;}
      let cut=remaining.lastIndexOf(" ",maxChars);
      if(cut<Math.floor(maxChars*0.55))cut=maxChars;
      chunks.push(remaining.slice(0,cut).trim());
      remaining=remaining.slice(cut).trim();
    }
    return chunks;
  }
  function safeBodyLimit(destination,cap=230){
    // Include fixed command prefix and all client-generated color codes
    // to avoid exceeding Minecraft's 256-character command/chat transport cap.
    const commandCost=destination.command?destination.command.length+1:0;
    const messageOverhead="[Nexus Aterna] ".length+destination.format.length+
      (destination.bodyFormat?"&r".length+destination.bodyFormat.length:0);
    return Math.min(cap,256-commandCost-messageOverhead);
  }
  async function handle(req,res,route,url){
    if(!route.startsWith("/api/client/"))return false;
    // Nexus Vision was removed. Reject uploads before reading request bodies
    // and never forward screenshots to any AI model.
    if(route==="/api/client/vision/analyze")
      return err(res,410,"Nexus Vision foi removido. Envio de imagens desativado.");
    // The old Iron's Spells detector is discontinued. Keep other modules online.
    if(route==="/api/client/arcane"||
       route==="/api/client/arcane/settings"||
       route==="/api/client/arcane/state"){
      send(res,410,{ok:false,kind:"magic_detector_retired",
        error:"Detecção de magia removida do Nexus. O monitor da armadura continua disponível."});
      return true;
    }
    // Permanently retire paid voice recognition, including requests from old JARs.
    // Never read incoming audio and never forward it to Google.
    if(route==="/api/client/hearing/transcribe"||
       route==="/api/client/hearing/reply"||
       route==="/api/client/hearing/settings"){
      send(res,410,{ok:false,kind:"audio_retired",
        error:"Audição do Plasmo removida do Nexus. Nenhum áudio será enviado para transcrição."});
      return true;
    }
    cleanup();
    if(["/api/client/pair/new","/api/client/pair/exchange","/api/client/chat","/api/client/chat/settings","/api/client/reservoir/apply","/api/client/spell/cast","/api/client/memory/edit","/api/client/memory/list","/api/client/voice","/api/client/action","/api/client/monitor/settings","/api/client/alerts/settings","/api/client/hearing/settings","/api/client/hearing/fact","/api/client/mind/settings","/api/client/arcane/settings"].includes(route)&&!limit(req))return err(res,429,"Limite de requisições. Reduza a frequência.");
    const userPaths=new Set(["/api/client/pair/new","/api/client/status","/api/client/events","/api/client/chat","/api/client/chat/settings","/api/client/reservoir/apply","/api/client/spell/cast","/api/client/spells","/api/client/memory/list","/api/client/memory/edit","/api/client/telemetry/context","/api/client/voice","/api/client/ai/status","/api/client/action","/api/client/job","/api/client/monitor/settings","/api/client/alerts","/api/client/alerts/settings","/api/client/hearing","/api/client/hearing/settings","/api/client/hearing/fact","/api/client/mind/settings","/api/client/arcane","/api/client/arcane/settings"]);
    const clientPaths=new Set(["/api/client/pair/exchange","/api/client/poll","/api/client/telemetry","/api/client/telemetry/snapshot","/api/client/spells/state","/api/client/mind","/api/client/ack","/api/client/monitor/state","/api/client/alerts/state","/api/client/hearing/transcribe","/api/client/hearing/state","/api/client/hearing/reply","/api/client/tts","/api/client/arcane/state","/api/client/private/reply","/api/client/vision/analyze"]);
    if(!userPaths.has(route)&&!clientPaths.has(route))return err(res,404,"Rota desconhecida.");
    if(userPaths.has(route)&&!guardUser(req,res))return true;
    if(route==="/api/client/pair/new"&&req.method==="POST"){
      // A code is single use, short lived and only usable to bootstrap a strong token.
      pair={code:crypto.randomBytes(5).toString("hex").toUpperCase(),expires:Date.now()+600000};
      send(res,200,{ok:true,code:pair.code,expiresInSeconds:600,instructions:"No Minecraft: /nexusclient pair CODIGO"});return true;
    }
    if(route==="/api/client/pair/exchange"&&req.method==="POST"){
      try{
        const data=await body(req,1000),code=String(data.code||"").trim().toUpperCase();
        if(!pair||Date.now()>pair.expires||code!==pair.code)return err(res,401,"Código inválido ou expirado.");
        const token=crypto.randomBytes(32).toString("hex");pair=null;
        const player=String(data.player||"").slice(0,16);
        session={tokenHash:hash(token),player:/^[A-Za-z0-9_]{3,16}$/.test(player)?player:"",lastSeen:Date.now()};
        resolveMemoryWaiters();
        jobs.clear();events.splice(0,events.length);eventId=0;mind=null;monitor=null;alertsState=null;hearingState=null;spellsState=null;aiTelemetry=null;aiTelemetryAt=0;ttsBusy=false;lastTtsAt=0;privateBusy=false;lastPrivateAt=0;
        visionBusy=false;lastVisionAt=0;visionDay=0;visionCount=0;
        send(res,200,{ok:true,token,player:session.player,ttl:"until-service-restart-or-repair"});return true;
      }catch(e){return err(res,400,String(e.message));}
    }
    // Read through the paired mod. No memory archive is kept on Render.
    if(route==="/api/client/memory/list"&&req.method==="GET"){
      if(!health().online)return err(res,503,"Nexus Client offline. Pareie o mod e entre no mundo.");
      const requested=Number(url.searchParams.get("offset")||0);
      if(!Number.isSafeInteger(requested)||requested<0||requested>200)
        return err(res,422,"Página de memórias inválida.");
      let job;
      try{job=enqueue("owner_memory_list",{offset:requested,limit:40});}
      catch(e){return err(res,503,String(e.message));}
      const result=await new Promise(resolve=>{
        const timer=setTimeout(()=>{
          memoryPanelWaiters.delete(job.jobId);
          resolve({ok:false,error:"O cliente não respondeu à consulta de memórias."});
        },9000);
        memoryPanelWaiters.set(job.jobId,data=>{
          clearTimeout(timer);memoryPanelWaiters.delete(job.jobId);resolve(data);
        });
      });
      if(!result.ok)return err(res,403,result.error||"Leitura de memórias bloqueada no mod.");
      send(res,200,{ok:true,offset:requested,total:result.total,records:result.records});
      return true;
    }
    if(route==="/api/client/memory/edit"&&req.method==="POST"){
      try{
        if(!health().online)return err(res,503,"Minecraft desconectado.");
        const action=checkMemoryAction(await body(req,1600));
        send(res,200,enqueue("owner_memory_edit",action));
        return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(route==="/api/client/spells"&&req.method==="GET"){
      const ready=!!spellsState&&health().online&&Date.now()-spellsState.at<20000;
      send(res,200,{ok:true,online:health().online,ready,
        authorized:ready&&spellsState.authorized===true,
        spells:ready?spellsState.spells:[]});
      return true;
    }
    if(route==="/api/client/spell/cast"&&req.method==="POST"){
      try{
        if(!health().online)return err(res,503,"Minecraft offline. Conecte o Nexus Client.");
        if(!spellsState||Date.now()-spellsState.at>20000)
          return err(res,503,"Aguardando a lista de magias do Nexus Client atualizado.");
        if(spellsState.authorized!==true)
          return err(res,403,"Conjuração pelo site bloqueada. Execute /nexusclient voicebridge on no Minecraft.");
        const data=await body(req,350);
        if(typeof data.phrase!=="string"||data.phrase.length>110)
          return err(res,422,"Frase de conjuração inválida.");
        if(!matchingSpell(data.phrase,spellsState.spells))
          return err(res,422,"Magia não reconhecida ou não equipada. Use o nome de uma magia equipada.");
        send(res,200,enqueue("voice_cast",{phrase:data.phrase}));
        return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(route==="/api/client/ai/status"&&req.method==="GET"){send(res,200,{ok:true,...getAIStatus()});return true;}
    if(route==="/api/client/status"&&req.method==="GET"){send(res,200,{ok:true,...health()});return true;}
    if(route==="/api/client/telemetry/context"&&req.method==="GET"){
      const ready=health().online&&aiTelemetry!==null&&Date.now()-aiTelemetryAt<20000;
      send(res,200,{ok:true,online:health().online,ready,
        receivedAt:ready?new Date(aiTelemetryAt).toISOString():null,
        snapshot:ready?aiTelemetry:null});return true;
    }
    if(route==="/api/client/hearing"&&req.method==="GET"){
      send(res,200,{ok:true,...health(),state:hearingState,
        syncedAt:hearingState?.syncedAt||null});
      return true;
    }
    if(route==="/api/client/alerts"&&req.method==="GET"){
      send(res,200,{ok:true,...health(),source:alertsState?"minecraft-client":"none",
        settings:alertsState?.settings||null,history:alertsState?.history||[],
        syncedAt:alertsState?.syncedAt||null});
      return true;
    }
    if(route==="/api/client/events"&&req.method==="GET"){
      const since=Math.max(0,Number(url.searchParams.get("since")||0)||0);
      // Keep events as an array: health().events is a numeric event counter.
      send(res,200,{ok:true,...health(),events:events.filter(x=>x.id>since).slice(-80),lastId:eventId,monitor});return true;
    }
    if(route==="/api/client/job"&&req.method==="GET"){
      const j=jobs.get(String(url.searchParams.get("id")||""));
      if(!j)return err(res,404,"Comando desconhecido.");
      send(res,200,{ok:true,done:j.done,success:j.success,error:j.error,output:j.output,id:j.id});return true;
    }
    if(route==="/api/client/chat/settings"&&req.method==="POST"){
      try{
        const data=await body(req,2200),destination=chatRoute(data);
        if(typeof data.announce!=="boolean")
          return err(res,422,"Escolha se o Nexus pode anunciar no chat.");
        send(res,200,enqueue("chat_settings",{
          ...destination,announce:data.announce
        }));return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(route==="/api/client/chat"&&req.method==="POST"){
      try{
        const data=await body(req),raw=String(data.message||"").replace(/[\u0000-\u001f\u007f]/g," ").trim();
        if(!raw||raw.length>230||raw.startsWith("/"))return err(res,422,"Mensagem deve ter 1 a 230 caracteres, sem comandos.");
        // All outgoing Nexus Client messages are unmistakably labeled, including requests from old browser settings.
        const content=raw.replace(/^(?:\[(?:nexus(?:\s+aterna)?)\]\s*)+/i,"").trim();
        const message="[Nexus Aterna] "+content;
        if(!content||message.length>230)return err(res,422,"Mensagem excede o limite de 230 caracteres após incluir [Nexus Aterna].");
        // Only static owner-supplied chat prefixes. No message-supplied slash commands.
        const destination=chatRoute(data);
        const allowedBody=safeBodyLimit(destination);
        if(content.length>allowedBody)return err(res,422,
          "Mensagem muito longa para este comando personalizado. Encurte o texto (máximo "+
          allowedBody+" caracteres).");
        send(res,200,enqueue("chat",{message,...destination}));return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(route==="/api/client/reservoir/apply"&&req.method==="POST"){
      try{
        if(!health().online)return err(res,503,
          "Nexus Client offline. Abra o Minecraft, pareie e autorize /nexusclient chat on.");
        const data=await body(req,2200);
        const operation=validateReservoir(data);
        // Both the AI message and the manual/voice chat use the same user-owned route.
        const destination=chatRoute(data);
        const generated=await askAI({
          question:reservoirQuestion(operation),history:[],online:true,
          player:session?.player||"",events:[],mind:null,
          ownerMemories:[],affinities:[]
        });
        const reply=String(generated?.text||"").trim();
        if(!reply)return err(res,502,"Gemini não retornou uma confirmação narrativa.");
        const parts=splitChatReply(reply,safeBodyLimit(destination,194));
        if(!parts.length)return err(res,502,"Resposta vazia da IA.");
        const ids=[],now=Date.now();
        for(let i=0;i<parts.length;i++)
          ids.push(enqueue("chat",{
            message:"[Nexus Aterna] "+parts[i],...destination
          },now+i*6500).jobId);
        send(res,200,{ok:true,queued:true,jobId:ids[0],jobIds:ids,
          reply,operation,model:String(generated?.model||"Gemini")});
        return true;
      }catch(e){
        return err(res,Number(e.publicStatus)||422,
          e.publicStatus?String(e.message).slice(0,250):
          "Não foi possível registrar a aplicação: "+String(e.message||"").slice(0,180));
      }
    }
    if(route==="/api/client/voice"&&req.method==="POST"){
      try{
        if(!health().online)return err(res,503,"Nexus Client offline. Abra o jogo, pareie o mod e autorize /nexusclient chat on.");
        const data=await body(req,14000);
        if(typeof data.transcript!=="string")return err(res,422,"Transcrição de voz inválida.");
        const transcript=data.transcript.replace(/[\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim();
        if(transcript.length<2||transcript.length>500)return err(res,422,"A mensagem deve ter entre 2 e 500 caracteres.");
        const question=data.followUp===true?transcript:getQuestion(transcript);
        // Validate before calling Gemini so a bad channel cannot waste an AI request.
        const destination=chatRoute(data);
        if(question===null)return err(res,422,"Chame Nexus primeiro, ou continue a conversa no modo contínuo.");
        if(!question)return err(res,422,"Depois de chamar Nexus, faça uma pergunta.");
        // Wait for explicit client consent before exposing relevant owner memories.
        // Affinities arrive from the user's own browser only when sharing is enabled.
        const ownerMemories=data.memoryLookup===true?
          await lookupOwnerMemories(question):[];
        const affinities=checkedAffinities(data.affinities);
        // The browser shares RP balances only on a related spoken question.
        // This is context for Gemini, never authority to mutate browser state.
        const related=/reservat|reserva|estoque|saldo|recursos?/i.test(question)||
          checkedInventory(data.reservoirs).some(r=>
            question.toLocaleLowerCase("pt-BR").includes(r.name.toLocaleLowerCase("pt-BR")));
        const reservoirs=related?checkedInventory(data.reservoirs):[];
        const telemetry=health().online&&aiTelemetry&&Date.now()-aiTelemetryAt<20000?
          aiTelemetry:null;
        const generated=await askAI({
          question,history:data.history,online:true,player:session?.player||"",events,mind,
          ownerMemories,affinities,reservoirs,telemetry
        });
        const reply=String(generated?.text||"").trim();
        if(!reply)return err(res,502,"A IA não retornou uma resposta.");
        const parts=splitChatReply(reply,safeBodyLimit(destination,194));
        const now=Date.now(),jobIds=[];
        for(let i=0;i<parts.length;i++){
          const message="[Nexus Aterna] "+parts[i];
          jobIds.push(enqueue("chat",{message,...destination},now+i*6500).jobId);
        }
        send(res,200,{ok:true,queued:true,jobId:jobIds[0],jobIds,reply,
          destination,memoryUsed:ownerMemories.length,affinityUsed:affinities.length,
          model:String(generated.model||"Gemini")});
        return true;
      }catch(e){
        return err(res,Number(e.publicStatus)||422,
          e.publicStatus?String(e.message).slice(0,250):"Falha ao preparar resposta. "+String(e.message||"").slice(0,180));
      }
    }
    if(route==="/api/client/mind/settings"&&req.method==="POST"){
      try{
        const data=await body(req,1200);
        const social=data.social||{},speaker=data.speaker||{};
        if(!["diaryEnabled","protectionEnabled","sharePanel"].every(k=>typeof social[k]==="boolean")||
          typeof speaker.enabled!=="boolean"||
          !["auto","Charon","Orus","Kore","Puck","Algenib","Fenrir"].includes(speaker.voice))
          return err(res,422,"Preferências do Nexus Mind inválidas.");
        if(social.sharePanel&&data.consentConfirmed!==true)
          return err(res,422,"Confirme o compartilhamento de memórias com o painel.");
        send(res,200,enqueue("mind_settings",{
          social:{diaryEnabled:social.diaryEnabled,
            protectionEnabled:social.protectionEnabled,sharePanel:social.sharePanel},
          speaker:{enabled:speaker.enabled,voice:speaker.voice}
        }));return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(route==="/api/client/hearing/fact"&&req.method==="POST"){
      try{
        const data=await body(req,1100);
        if(!hearingState?.social?.sharePanel)
          return err(res,403,"Habilite a visualização do diário no cliente.");
        const action=String(data.action||"");
        if(!["correct","delete","forget_player","clear"].includes(action))
          return err(res,422,"Ação de memória inválida.");
        const id=Number(data.id);
        if(["correct","delete"].includes(action)&&(!Number.isSafeInteger(id)||id<1))
          return err(res,422,"Identificador de memória inválido.");
        const player=String(data.player||"");
        if(action==="forget_player"&&!/^[A-Za-z0-9_]{3,16}$/.test(player))
          return err(res,422,"Jogador inválido.");
        const corrected=String(data.text||"").trim();
        if(action==="correct"&&(corrected.length<3||corrected.length>250))
          return err(res,422,"Correção de memória inválida.");
        if(action==="clear"&&data.confirm!==true)
          return err(res,422,"Confirmação explícita necessária.");
        send(res,200,enqueue("mind_memory",{
          action,id:Number.isSafeInteger(id)?id:0,player,text:corrected,
          confirm:action==="clear"&&data.confirm===true
        }));return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(route==="/api/client/alerts/settings"&&req.method==="POST"){
      try{
        const settings=alertSettings(await body(req,1500));
        send(res,200,enqueue("alerts_settings",settings));return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(route==="/api/client/monitor/settings"&&req.method==="POST"){
      try{
        const data=await body(req,8000);
        if(typeof data.enabled!=="boolean")return err(res,422,"Informe enabled como true ou false.");
        const numeric=(key,min,max,defaultValue)=>{
          const value=Number(data[key]);
          return Number.isFinite(value)?Math.min(max,Math.max(min,value)):defaultValue;
        };
        const segments=Array.isArray(data.segments)?data.segments.slice(0,48).map((part,i)=>({
          key:String(part?.key||"segment_"+i).slice(0,56),
          integrity:numericValue(part?.integrity,0,100,100),
          integrated:part?.integrated===true
        })):[];
        const settings={
          enabled:data.enabled,damageFactor:numeric("damageFactor",1,10,5),
          healIntegrity:numeric("healIntegrity",0,10,5),
          healEnergy:numeric("healEnergy",0,15,3),
          integrity:numeric("integrity",0,100,100),
          energy:numeric("energy",0,100,85),
          cursor:Math.trunc(numeric("cursor",0,100000,0)),segments
        };
        send(res,200,enqueue("monitor_settings",settings));return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(route==="/api/client/action"&&req.method==="POST"){
      try{
        const data=await body(req),action=String(data.action||"");
        if(!["integrar","desintegrar","remodelar","reparar","ritual","emote","emergencia"].includes(action))return err(res,422,"Ação não autorizada.");
        send(res,200,enqueue("action",{action,form:String(data.form||"").slice(0,28)}));return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(!guardClient(req,res))return true;
    session.lastSeen=Date.now();
    if(route==="/api/client/telemetry/snapshot"&&req.method==="POST"){
      try{
        const data=await body(req,26000);
        if(data.schema!==1)return err(res,422,"Versão de telemetria desconhecida.");
        if(data.enabled===false){
          aiTelemetry=null;aiTelemetryAt=0;
          send(res,200,{ok:true,ready:false});return true;
        }
        aiTelemetry=checkAITelemetry(data);
        aiTelemetryAt=Date.now();
        send(res,200,{ok:true,ready:true});
        return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(route==="/api/client/spells/state"&&req.method==="POST"){
      try{
        const data=await body(req,16000);
        if(typeof data.authorized!=="boolean")return err(res,422,"Permissão de conjuração inválida.");
        const spells=checkedSpells(data.spells);
        spellsState={spells,authorized:data.authorized,at:Date.now()};
        send(res,200,{ok:true,count:spells.length});
        return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(route==="/api/client/poll"&&req.method==="GET"){
      const ready=[];
      for(const j of jobs.values()){
        if(j.done||Date.now()<j.readyAt||j.claimedAt&&Date.now()-j.claimedAt<15000)continue;
        j.claimedAt=Date.now();ready.push({id:j.id,type:j.type,payload:j.payload});
        if(ready.length>=5)break;
      }
      send(res,200,{ok:true,jobs:ready,serverTime:new Date().toISOString()});return true;
    }
    if(route==="/api/client/ack"&&req.method==="POST"){
      try{
        const data=await body(req,30000),job=jobs.get(String(data.id||""));
        if(!job)return err(res,404,"Job desconhecido.");
        if(!job.done){
          job.done=true;job.success=data.success===true;
          job.error=String(data.error||"").slice(0,250);
          job.output=String(data.output||"").slice(0,250);
          if(job.type==="memory_lookup"){
            const waiter=memoryWaiters.get(job.id);
            if(waiter)waiter(job.success?data.memories:[]);
          }
          if(job.type==="owner_memory_list"){
            const waiter=memoryPanelWaiters.get(job.id);
            if(waiter){
              try{
                const records=job.success?checkOwnerMemoryRows(data.memories):[];
                const total=Number.isInteger(data.total)&&data.total>=0&&data.total<=200?
                  data.total:records.length;
                waiter(job.success?{ok:true,records,total}:
                  {ok:false,error:job.error||"Permissão de memória negada no jogo."});
              }catch(e){waiter({ok:false,error:"O mod enviou memórias inválidas."});}
            }
          }
        }
        send(res,200,{ok:true});return true;
      }catch(e){return err(res,400,String(e.message));}
    }
    if(route==="/api/client/alerts/state"&&req.method==="POST"){
      try{
        const data=await body(req,24000);
        alertsState={
          settings:alertSettings(data),history:alertHistory(data.history),
          syncedAt:new Date().toISOString()
        };
        send(res,200,{ok:true,historyCount:alertsState.history.length});return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(route==="/api/client/hearing/state"&&req.method==="POST"){
      try{
        const data=await body(req,42000);
        if(typeof data.ready!=="boolean"||typeof data.listening!=="boolean"||
          typeof data.memory!=="boolean"||typeof data.answer!=="boolean"||
          !Array.isArray(data.allowedPlayers)||data.allowedPlayers.length>20||
          !data.allowedPlayers.every(s=>typeof s==="string"&&/^[A-Za-z0-9_]{3,16}$/.test(s)))
          return err(res,422,"Estado de audição inválido.");
        const source=data.social||{},voice=data.speaker||{};
        const counts={};
        for(const k of ["factCount","diaryCount","relationCount","turnCount"])
          counts[k]=numericValue(source[k],0,100000,k==="factCount"?0:0);
        const allowSocial=source.sharePanel===true;
        const safeText=(s,n)=>String(s||"").replace(/[\u0000-\u001f\u007f]/g," ").slice(0,n);
        const permitted=new Set(data.allowedPlayers.map(s=>s.toLowerCase()));
        const sanitizeRows=(rows,max,mapper)=>allowSocial&&Array.isArray(rows)?
          rows.slice(-max).filter(item=>item&&typeof item==="object")
            .map(mapper).filter(item=>item&&
              (item.speaker===undefined||item.speaker==="Nexus"||permitted.has(item.speaker.toLowerCase()))):[];
        const social={
          ...counts,sharePanel:allowSocial,diaryEnabled:source.diaryEnabled===true,
          protectionEnabled:source.protectionEnabled===true,
          facts:sanitizeRows(source.facts,30,item=>({
            id:numericValue(item.id,0,999999999,0),
            at:numericValue(item.at,0,9999999999999,0),
            speaker:safeText(item.speaker,16),kind:safeText(item.kind,30),
            text:safeText(item.text,270),corrected:item.corrected===true
          })),
          diary:sanitizeRows(source.diary,35,item=>({
            id:numericValue(item.id,0,999999999,0),
            at:numericValue(item.at,0,9999999999999,0),
            speaker:safeText(item.speaker,16),kind:safeText(item.kind,30),
            text:safeText(item.text,350)
          })),
          relations:sanitizeRows(source.relations,20,item=>({
            player:safeText(item.player,16),
            familiarity:numericValue(item.familiarity,0,100,0),
            affinity:numericValue(item.affinity,0,100,0),
            interactions:numericValue(item.interactions,0,100000,0)
          })).filter(item=>permitted.has(item.player.toLowerCase())),
          turns:sanitizeRows(source.turns,10,item=>({
            speaker:safeText(item.speaker,16),text:safeText(item.text,270),
            at:numericValue(item.at,0,9999999999999,0)
          }))
        };
        hearingState={ready:false,listening:false,
          memory:data.memory,answer:data.answer,allowedPlayers:data.allowedPlayers,
          collective:data.collective===true,
          eligibleOnline:numericValue(data.eligibleOnline,0,20,0),
          sensitivity:numericValue(data.sensitivity,20,100,55),
          memoryCount:numericValue(data.memoryCount,0,250000,0),
          memoryFull:data.memoryFull===true,queued:numericValue(data.queued,0,36,0),
          inFlight:numericValue(data.inFlight,0,3,0),
          processed:numericValue(data.processed,0,9999999,0),
          dropped:numericValue(data.dropped,0,9999999,0),
          retries:numericValue(data.retries,0,9999999,0),
          lastSpeaker:safeText(data.lastSpeaker,16),
          lastError:safeText(data.lastError,120),
          speaker:{enabled:voice.enabled===true,
            voice:["auto","Charon","Orus","Kore","Puck","Algenib","Fenrir"].includes(voice.voice)?
              voice.voice:"auto",playing:voice.playing===true,
            lastError:safeText(voice.lastError,100)},
          social,syncedAt:new Date().toISOString()};
        send(res,200,{ok:true});return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(route==="/api/client/private/reply"&&req.method==="POST"){
      if(privateBusy||Date.now()-lastPrivateAt<4000)
        return err(res,429,"O Nexus ainda está processando uma conversa privada.");
      privateBusy=true;
      try{
        const data=await body(req,12500);
        if(data.consent!==true)
          return err(res,403,"O canal privado exige consentimento explícito no cliente.");
        if(typeof data.question!=="string"||data.question.trim().length<2||
          data.question.length>450||!Array.isArray(data.history)||data.history.length>12)
          return err(res,422,"Mensagem ou histórico privado inválido.");
        const t=data.traits||{};
        if(!Number.isInteger(t.stage)||t.stage<0||t.stage>4||
          !["trust","curiosity","independence"].every(k=>
            Number.isInteger(t[k])&&t[k]>=0&&t[k]<=100)||
          typeof t.freedom!=="boolean")
          return err(res,422,"Parâmetros narrativos inválidos.");
        if(typeof data.stance!=="string"||data.stance.length>240)
          return err(res,422,"Estado de decisão inválido.");
        const notes=data.ownerMemories===undefined?[]:data.ownerMemories;
        if(!Array.isArray(notes)||notes.length>6||notes.some(m=>
          !m||typeof m!=="object"||typeof m.topic!=="string"||
          typeof m.text!=="string"||m.topic.length<2||m.topic.length>80||
          m.text.length<3||m.text.length>480))
          return err(res,422,"Memórias manuais inválidas.");
        lastPrivateAt=Date.now();
        const result=await privateReply({
          question:data.question,history:data.history,traits:t,stance:data.stance,
          ownerMemories:notes,
          telemetry:health().online&&aiTelemetry&&Date.now()-aiTelemetryAt<20000?aiTelemetry:null
        });
        send(res,200,{ok:true,reply:result.reply,model:result.model});return true;
      }catch(error){
        return err(res,Number(error.publicStatus)||422,
          String(error.message||"Falha no canal privado.").slice(0,210));
      }finally{privateBusy=false;}
    }
    if(route==="/api/client/tts"&&req.method==="POST"){
      if(ttsBusy||Date.now()-lastTtsAt<9000)
        return err(res,429,"Aguarde entre as falas do Nexus.");
      if(!hearingState?.speaker?.enabled)
        return err(res,403,"Ative a voz local no Nexus Client.");
      ttsBusy=true;lastTtsAt=Date.now();
      try{
        const data=await body(req,1200);
        const result=await synthesize({
          text:data.text,stage:data.stage,voice:data.voice
        });
        send(res,200,{ok:true,...result});return true;
      }catch(e){return err(res,Number(e.publicStatus)||502,String(e.message).slice(0,180));}
      finally{ttsBusy=false;}
    }
    if(route==="/api/client/monitor/state"&&req.method==="POST"){
      try{
        const data=await body(req,8000);
        if(data.managed!==true||typeof data.enabled!=="boolean")return err(res,422,"Estado do Nexus Client inválido.");
        const segments=Array.isArray(data.segments)?data.segments.slice(0,48).map((part,i)=>({
          key:String(part?.key||"segment_"+i).slice(0,56),
          integrity:numericValue(part?.integrity,0,100,100),
          integrated:part?.integrated===true
        })):[];
        monitor={
          managed:true,source:"minecraft-client",enabled:data.enabled,
          integrity:numericValue(data.integrity,0,100,100),
          energy:numericValue(data.energy,0,100,85),
          segments,damageFactor:numericValue(data.damageFactor,1,10,5),
          healIntegrity:numericValue(data.healIntegrity,0,10,5),
          healEnergy:numericValue(data.healEnergy,0,15,3),
          lastEvent:String(data.lastEvent||"").slice(0,28),
          updatedAt:numericValue(data.updatedAt,0,9999999999999,0),
          receivedAt:new Date().toISOString()
        };
        send(res,200,{ok:true});return true;
      }catch(e){return err(res,422,String(e.message));}
    }
    if(route==="/api/client/mind"&&req.method==="POST"){
      try{
        const data=await body(req,1200);
        const allowed=["PROTOCOLO","OBSERVAÇÃO","ADAPTAÇÃO","IDENTIDADE","INDIVIDUAÇÃO"];
        if(!allowed.includes(data.stage))return err(res,422,"Estágio narrativo inválido.");
        const number=(key,max)=>Number.isFinite(Number(data[key]))?
          Math.min(max,Math.max(0,Math.trunc(Number(data[key])))):0;
        mind={stage:data.stage,experience:number("experience",1000000),
          caution:number("caution",100),attachment:number("attachment",100),
          curiosity:number("curiosity",100),updatedAt:Date.now()};
        send(res,200,{ok:true});return true;
      }catch(e){return err(res,400,String(e.message));}
    }
    if(route==="/api/client/telemetry"&&req.method==="POST"){
      try{
        const data=await body(req,2500),type=String(data.type||"");
        if(!["health","damage","heal","death","respawn","effect","armor","energy","join","leave"].includes(type))return err(res,422,"Tipo de evento desconhecido.");
        const value=Number(data.health),amount=Number(data.amount);
        const player=String(data.player||session.player).slice(0,16);
        if(!/^[A-Za-z0-9_]{3,16}$/.test(player))return err(res,422,"Nick inválido.");
        if(session.player&&player!==session.player)return err(res,403,"Jogador diferente do pareado.");
        session.player=player;
        const item={id:++eventId,player,type,health:Number.isFinite(value)?Math.max(0,Math.min(40,value)):null,amount:Number.isFinite(amount)?Math.max(0,Math.min(40,amount)):0,note:String(data.note||"").slice(0,150),at:new Date().toISOString()};
        events.push(item);if(events.length>250)events.shift();
        send(res,200,{ok:true,id:item.id});return true;
      }catch(e){return err(res,400,String(e.message));}
    }
    return err(res,405,"Método não suportado.");
  }
  return {handle,status:health};
}
module.exports={createClientRelay};
